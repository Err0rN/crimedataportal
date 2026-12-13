import { Router } from 'express';
import multer from 'multer';
import xlsx from 'xlsx';
import ExcelJS from 'exceljs';
import { randomUUID } from 'node:crypto';
import { ImportBatch, Master, Record as CrimeRecord } from '../models/index.js';
import {
  AuthRequest,
  canRead,
  canUnmaskPII,
  canWrite,
  logAccessDenied,
  requireAuth,
} from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { decryptRecordPII, encryptRecordPII } from '../services/crypto.js';
import { definitions, MasterCache, slug, validateAsync } from '../services/validation.js';
import { buildRecordFilter } from './records.js';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: (Number(process.env.UPLOAD_MAX_MB) || 10) * 1024 * 1024 },
});

const MAX_ROWS_PER_SHEET = Number(process.env.IMPORT_MAX_ROWS) || 50_000;

const HEADER_ALIASES: Record<string, string> = {
  fir_no: 'FIR_Number',
  fir_number: 'FIR_Number',
  district_code: 'District',
  ps_code: 'Police_Station',
  ps: 'Police_Station',
  fir_date: 'Date_of_FIR',
  date_of_fir: 'Date_of_FIR',
  fir_time: 'Time_of_FIR',
  occurrence_date: 'Occurrence_Date_From',
  place_of_occurrence: 'Place_of_Occurrence_Address',
  complainant_name: 'Name',
  complainant_mobile: 'Mobile_Number',
  property_value: 'Total_Property_Value',
};

function normalizeDateString(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return s;
}

function expandMergedCells(ws: xlsx.WorkSheet) {
  const merges = ws['!merges'] || [];
  for (const m of merges) {
    const topLeft = ws[xlsx.utils.encode_cell({ r: m.s.r, c: m.s.c })];
    if (!topLeft) continue;
    for (let r = m.s.r; r <= m.e.r; r++) {
      for (let c = m.s.c; c <= m.e.c; c++) {
        const addr = xlsx.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { ...topLeft };
      }
    }
  }
}

function coerceFieldValue(fieldDef: any, val: any): any {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (val === undefined || val === null || val === '') return '';
  if (fieldDef?.type === 'date' && typeof val === 'string') {
    return normalizeDateString(val);
  }
  if (fieldDef?.type === 'boolean') {
    if (typeof val === 'boolean') return val;
    const s = String(val).trim().toLowerCase();
    return ['true', 'yes', '1', 'y'].includes(s);
  }
  if (fieldDef?.type === 'number') {
    const n = Number(val);
    return Number.isNaN(n) ? val : n;
  }
  return typeof val === 'string' ? val.trim() : String(val);
}

router.get('/import/template/:module', async (req: AuthRequest, res, next) => {
  try {
    const module = String(req.params.module);
    const defs = definitions(module);
    if (!defs.length) return res.status(404).json({ error: 'Unknown module' });

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Casebook Standalone Criminal Data Portal';
    const sheet = wb.addWorksheet(module.slice(0, 31));
    const exportDefs = defs.filter((d: any) => !d.auto || d.key === 'Case_ID');
    const columns = exportDefs.map((d: any) => ({
      header: d.key,
      key: d.key,
      width: Math.max(18, d.key.length + 4),
    }));
    if (module === 'fir-case-registration') {
      columns.push({ header: 'Act_Code', key: 'Act_Code', width: 16 });
      columns.push({ header: 'Section_Code', key: 'Section_Code', width: 16 });
    }
    sheet.columns = columns;
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B50' } };

    const guide = wb.addWorksheet('Field Guide');
    guide.columns = [
      { header: 'Column Key', key: 'key', width: 28 },
      { header: 'Label', key: 'label', width: 30 },
      { header: 'Type', key: 'type', width: 16 },
      { header: 'Mandatory', key: 'required', width: 12 },
      { header: 'Validation / Notes', key: 'rule', width: 52 },
    ];
    guide.addRows(
      exportDefs.map((d: any) => ({
        key: d.key,
        label: d.label,
        type: d.type,
        required: d.required || d.key === 'Case_ID' ? 'Yes' : 'No',
        rule: d.rule || '',
      }))
    );
    guide.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    guide.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F6F68' } };

    const buf = await wb.xlsx.writeBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${module}-template.xlsx"`);
    res.send(Buffer.from(buf));
  } catch (e) {
    next(e);
  }
});

router.post('/import/upload', upload.single('file'), async (req: AuthRequest, res, next) => {
  try {
    if (!canWrite(req.user, 'create')) {
      await logAccessDenied(req, 'import', 'Role cannot upload import workbooks');
      return res.status(403).json({ error: 'Your role cannot import records' });
    }
    if (!req.file) return res.status(400).json({ error: 'Choose an Excel or CSV file' });
    const ext = req.file.originalname.toLowerCase().split('.').pop();
    if (!['xlsx', 'xls', 'csv'].includes(ext || '')) {
      return res.status(400).json({
        error: 'ERR_FILE_FORMAT: Supported formats are .xlsx, .xls, and .csv',
      });
    }

    const wb = xlsx.read(req.file.buffer, { type: 'buffer', cellDates: true });
    const sheets = wb.SheetNames.map((name) => {
      const ws = wb.Sheets[name];
      expandMergedCells(ws);
      const rows = xlsx.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
      if (rows.length > MAX_ROWS_PER_SHEET) {
        throw Object.assign(
          new Error(`Sheet "${name}" exceeds max ${MAX_ROWS_PER_SHEET} rows`),
          { status: 400 }
        );
      }
      const headers = Object.keys(rows[0] || {});
      return { name, headers, rows, sample: rows.slice(0, 3) };
    });

    const batchId = randomUUID();
    const stagedSheets = sheets.map(({ name, headers, rows }) => ({ name, headers, rows }));
    await ImportBatch.create({
      batchId,
      filename: req.file.originalname,
      owner: req.user._id,
      status: 'uploaded',
      rawSheets: stagedSheets,
      rows: stagedSheets,
    });

    res.status(201).json({
      batchId,
      filename: req.file.originalname,
      sheets: sheets.map((s) => ({
        name: s.name,
        headers: s.headers,
        rowCount: s.rows.length,
        sample: s.sample,
      })),
    });
  } catch (e) {
    next(e);
  }
});

router.post('/import/validate', async (req: AuthRequest, res, next) => {
  try {
    const batch = await ImportBatch.findOne({
      batchId: req.body.batchId,
      owner: req.user._id,
    });
    if (!batch) return res.status(404).json({ error: 'Import batch not found' });

    const mappings: Record<string, string> = req.body.mapping || {};
    const columnMapping: Record<string, Record<string, string>> = req.body.columnMapping || {};
    const rawSheets = (batch as any).rawSheets?.length
      ? (batch as any).rawSheets
      : (batch.rows as any[]).every((x: any) => Array.isArray(x.rows))
      ? batch.rows
      : [];

    if (!rawSheets.length) {
      return res.status(400).json({ error: 'No staged worksheet rows available to validate' });
    }

    const errors: any[] = [];
    const prepared: any[] = [];
    const duplicates: any[] = [];
    const batchCaseIds = new Set<string>();
    const seenBatchFirs = new Set<string>();

    // Collect any Case_IDs defined in this workbook (e.g. multi-sheet FIR + Accused)
    for (const sheet of rawSheets as any[]) {
      const mod = slug(mappings[sheet.name] || '');
      if (mod === 'fir-case-registration') {
        for (const r of sheet.rows) {
          if (r.Case_ID) batchCaseIds.add(String(r.Case_ID).trim());
        }
      }
    }

    const userJurisdiction = req.user.jurisdiction || {};

    const [activeMasters, existingFirDocs] = await Promise.all([
      Master.find({
        type: { $in: ['district', 'police-station', 'act', 'section'] },
        isActive: true,
      })
        .select('type code name parentCode')
        .lean(),
      CrimeRecord.find({
        module: 'fir-case-registration',
        deletedAt: { $exists: false },
      })
        .select('data.FIR_Number data.Police_Station data.FIR_Year')
        .lean(),
    ]);

    const distSet = new Set<string>();
    const distCodes = new Map<string, string>();
    const psMap = new Map<string, string>();
    const actSet = new Set<string>();
    const secSet = new Set<string>();
    for (const m of activeMasters as any[]) {
      if (m.type === 'district') {
        distSet.add(m.code);
        if (m.name) distSet.add(m.name);
        distCodes.set(m.code, m.code);
        if (m.name) distCodes.set(m.name, m.code);
      } else if (m.type === 'police-station') {
        psMap.set(m.code, m.parentCode || '');
        if (m.name) psMap.set(m.name, m.parentCode || '');
      } else if (m.type === 'act') {
        actSet.add(m.code);
        if (m.name) actSet.add(m.name);
      } else if (m.type === 'section') {
        secSet.add(`${m.parentCode || ''}|${m.code}`);
      }
    }

    const masterCache: MasterCache = {
      districts: distSet,
      districtCodes: distCodes,
      policeStations: psMap,
      acts: actSet,
      sections: secSet,
      existingFirs: new Set(
        existingFirDocs.map(
          (d: any) =>
            `${String(d.data?.FIR_Number || '').trim()}|${String(d.data?.Police_Station || '').trim()}|${Number(d.data?.FIR_Year)}`
        )
      ),
    };

    for (const sheet of rawSheets as any[]) {
      const module = slug(mappings[sheet.name] || '');
      if (!module || !definitions(module).length) {
        errors.push({
          sheet: sheet.name,
          row: 0,
          field: 'sheet',
          code: 'ERR_HEADER_MISMATCH',
          message: 'Choose a valid module for this worksheet',
        });
        continue;
      }

      const defs = definitions(module);
      const defByKey = new Map(defs.map((d: any) => [d.key.toLowerCase(), d]));
      const sheetColMap = columnMapping[sheet.name] || {};

      for (let i = 0; i < sheet.rows.length; i++) {
        const raw = sheet.rows[i];
        const data: Record<string, any> = {};

        for (const [excelHeader, value] of Object.entries(raw)) {
          const cleanH = String(excelHeader).replace(/^\uFEFF/, '').trim().replace(/\s+/g, '_').toLowerCase();
          const mappedKey =
            sheetColMap[excelHeader] ||
            defByKey.get(cleanH)?.key ||
            HEADER_ALIASES[cleanH] ||
            String(excelHeader).trim().replace(/\s+/g, '_');
          if (!mappedKey || mappedKey === '__skip__') continue;
          const def = defByKey.get(mappedKey.toLowerCase());
          data[mappedKey] = coerceFieldValue(def, value);
        }

        // Convert Act_Code + Section_Code flat import columns into Acts_Sections array
        if (
          module === 'fir-case-registration' &&
          !data.Acts_Sections &&
          (data.Act_Code || data.Section_Code)
        ) {
          data.Acts_Sections = [
            {
              Act_Code: String(data.Act_Code || '').trim(),
              Section_Code: String(data.Section_Code || '').trim(),
            },
          ];
          delete data.Act_Code;
          delete data.Section_Code;
        }

        const rowErrors = await validateAsync(module, data, {
          checkMaster: true,
          checkCaseRef: true,
          checkDuplicateFir: true,
          batchCaseIds,
          masterCache,
        });

        // Jurisdiction enforcement for PS / District scoped roles
        if (
          userJurisdiction.ps &&
          data.Police_Station &&
          String(data.Police_Station).trim() !== userJurisdiction.ps
        ) {
          rowErrors.push({
            field: 'Police_Station',
            code: 'ERR_INVALID_PS',
            message: `Police Station "${data.Police_Station}" is outside your assigned PS (${userJurisdiction.ps})`,
          });
        }
        if (
          userJurisdiction.district &&
          data.District &&
          String(data.District).trim() !== userJurisdiction.district
        ) {
          rowErrors.push({
            field: 'District',
            code: 'ERR_INVALID_PS',
            message: `District "${data.District}" is outside your assigned District (${userJurisdiction.district})`,
          });
        }

        // Intra-batch duplicate FIR detection
        if (
          module === 'fir-case-registration' &&
          data.FIR_Number &&
          data.Police_Station &&
          data.FIR_Year
        ) {
          const firKey = `${data.FIR_Number}|${data.Police_Station}|${data.FIR_Year}`;
          if (seenBatchFirs.has(firKey)) {
            rowErrors.push({
              field: 'FIR_Number',
              code: 'ERR_DUPLICATE_FIR',
              message: 'Duplicate FIR number within the same uploaded workbook',
            });
          } else {
            seenBatchFirs.add(firKey);
          }
        }

        const dupIssue = rowErrors.find((e) => e.code === 'ERR_DUPLICATE_FIR');
        if (dupIssue) {
          duplicates.push({
            sheet: sheet.name,
            row: i + 2,
            firNumber: data.FIR_Number,
            policeStation: data.Police_Station,
            firYear: data.FIR_Year,
          });
        }

        const rowKey = `${sheet.name}:${i + 2}`;
        prepared.push({
          rowKey,
          sheet: sheet.name,
          module,
          data,
          sourceRow: i + 2,
          valid: rowErrors.length === 0,
          isDuplicate: Boolean(dupIssue),
          errors: rowErrors,
        });

        for (const issue of rowErrors) {
          errors.push({ sheet: sheet.name, row: i + 2, ...issue });
        }
      }
    }

    batch.status = 'validated';
    batch.mapping = mappings;
    batch.columnMapping = columnMapping;
    batch.errors = errors;
    batch.summary = {
      rowCount: prepared.length,
      validCount: prepared.filter((r) => r.valid).length,
      errorCount: errors.length,
      duplicateCount: duplicates.length,
    };
    (batch as any).rows = prepared;
    await batch.save();

    res.json({
      batchId: batch.batchId,
      rows: prepared,
      errors,
      duplicates,
      summary: batch.summary,
    });
  } catch (e) {
    next(e);
  }
});

router.get('/import/error-report/:batchId', async (req: AuthRequest, res, next) => {
  try {
    const batchId = String(req.params.batchId);
    const batch = await ImportBatch.findOne({
      batchId,
      owner: req.user._id,
    }).lean();
    if (!batch) return res.status(404).json({ error: 'Import batch not found' });

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Casebook Demo Portal';
    const sheet = wb.addWorksheet('Validation Errors');
    sheet.columns = [
      { header: 'Worksheet', key: 'sheet', width: 24 },
      { header: 'Row Number', key: 'row', width: 14 },
      { header: 'Field', key: 'field', width: 26 },
      { header: 'Error Code', key: 'code', width: 22 },
      { header: 'Error Description', key: 'message', width: 52 },
    ];
    sheet.addRows((batch as any).errors || []);
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF9E2A2B' } };

    const buf = await wb.xlsx.writeBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="import-errors-${batchId.slice(0, 8)}.xlsx"`
    );
    res.send(Buffer.from(buf));
  } catch (e) {
    next(e);
  }
});

router.post('/import/commit', async (req: AuthRequest, res, next) => {
  try {
    if (!canWrite(req.user, 'create')) {
      await logAccessDenied(req, 'import', 'Role cannot commit imports');
      return res.status(403).json({ error: 'Your role cannot import records' });
    }
    const batch = await ImportBatch.findOne({
      batchId: req.body.batchId,
      owner: req.user._id,
      status: 'validated',
    });
    if (!batch) return res.status(404).json({ error: 'Validated import batch not found' });

    const approveDuplicates = new Set<string>(req.body.approveDuplicates || []);
    const rowsToCommit = (batch.rows as any[]).filter((r) => {
      if (r.valid) return true;
      if (r.isDuplicate && approveDuplicates.has(r.rowKey)) {
        const nonDupErrors = (r.errors || []).filter((e: any) => e.code !== 'ERR_DUPLICATE_FIR');
        return nonDupErrors.length === 0;
      }
      return false;
    });

    const psMasters = await Master.find({ type: 'police-station', isActive: true }).lean();
    const psMap = new Map(psMasters.map((m: any) => [m.code, m]));

    let committed = 0;
    let updated = 0;
    const committedIds: string[] = [];

    for (const r of rowsToCommit) {
      const j: Record<string, any> = { ...(req.user.jurisdiction || {}) };
      delete j.assignedCases;
      if (r.data?.District) j.district = r.data.District;
      if (r.data?.Police_Station) {
        j.ps = r.data.Police_Station;
        const psInfo = psMap.get(r.data.Police_Station);
        if (psInfo?.parentCode && !j.district) j.district = psInfo.parentCode;
      }
      // Enforce user jurisdiction boundaries
      for (const k of ['state', 'range', 'district', 'subdivision', 'ps']) {
        if (req.user.jurisdiction?.[k]) j[k] = req.user.jurisdiction[k];
      }

      if (r.isDuplicate && approveDuplicates.has(r.rowKey) && r.module === 'fir-case-registration') {
        const existing = await CrimeRecord.findOne({
          module: r.module,
          'data.FIR_Number': String(r.data.FIR_Number),
          'data.Police_Station': String(r.data.Police_Station),
          'data.FIR_Year': Number(r.data.FIR_Year),
          deletedAt: { $exists: false },
        });
        if (existing) {
          existing.data = encryptRecordPII({ ...decryptRecordPII(existing.toObject()).data, ...r.data });
          existing.updatedBy = req.user._id;
          existing.markModified('data');
          await existing.save();
          updated++;
          continue;
        }
      }

      const docData = encryptRecordPII({ ...r.data });
      const customId =
        r.module === 'fir-case-registration' && docData.Case_ID
          ? String(docData.Case_ID).trim()
          : undefined;

      const doc = await CrimeRecord.create({
        ...(customId ? { _id: customId } : {}),
        module: r.module,
        data: docData,
        jurisdiction: j,
        createdBy: req.user._id,
        updatedBy: req.user._id,
      });
      if (r.module === 'fir-case-registration') {
        doc.data = { ...doc.data, Case_ID: String(doc._id) };
        doc.markModified('data');
        await doc.save();
      }
      committedIds.push(String(doc._id));
      committed++;
    }

    batch.status = 'committed';
    (batch as any).committedRecordIds = committedIds;
    await batch.save();

    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'IMPORT',
      module: 'workbook',
      recordId: batch.batchId,
      details: {
        filename: batch.filename,
        rowsProcessed: (batch.rows as any[]).length,
        successCount: committed,
        updatedCount: updated,
        skippedCount: (batch.rows as any[]).length - committed - updated,
      },
      ipAddress: req.ip,
    });

    res.json({
      batchId: batch.batchId,
      committed,
      updated,
      skipped: (batch.rows as any[]).length - committed - updated,
    });
  } catch (e) {
    next(e);
  }
});

router.post('/import/rollback/:batchId', async (req: AuthRequest, res, next) => {
  try {
    if (!canWrite(req.user, 'delete')) {
      await logAccessDenied(req, 'import', 'Role cannot rollback import batches');
      return res.status(403).json({ error: 'Only SHO or Super Admin can rollback import batches' });
    }
    const batchId = String(req.params.batchId);
    const batch = await ImportBatch.findOne({ batchId });
    if (!batch) return res.status(404).json({ error: 'Import batch not found' });
    if (batch.status !== 'committed') {
      return res.status(400).json({ error: 'Only committed batches can be rolled back' });
    }
    if (req.user.role !== 'SUPER_ADMIN' && String(batch.owner) !== String(req.user._id)) {
      await logAccessDenied(req, 'import', 'Cannot rollback another user import batch');
      return res.status(403).json({ error: 'You can only rollback your own import batches' });
    }

    const ids: string[] = (batch as any).committedRecordIds || [];
    let rolledBack = 0;
    if (ids.length) {
      const resUpdate = await CrimeRecord.updateMany(
        { _id: { $in: ids }, deletedAt: { $exists: false } },
        {
          $set: {
            deletedAt: new Date(),
            deleteReason: `Import batch rollback (${batchId})`,
            updatedBy: req.user._id,
          },
        }
      );
      rolledBack = resUpdate.modifiedCount || 0;
    }

    batch.status = 'rolled_back';
    await batch.save();

    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'IMPORT_ROLLBACK',
      module: 'workbook',
      recordId: batchId,
      details: { filename: batch.filename, rolledBack },
      ipAddress: req.ip,
    });

    res.json({ batchId, rolledBack });
  } catch (e) {
    next(e);
  }
});

router.get('/import/history', async (req: AuthRequest, res) => {
  const filter = req.user.role === 'SUPER_ADMIN' ? {} : { owner: req.user._id };
  const items = await ImportBatch.find(filter)
    .select('-rows -rawSheets')
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ items });
});

const PRESETS: Record<string, Record<string, string[]>> = {
  court: {
    'fir-case-registration': [
      'Record_ID',
      'FIR_Number',
      'Police_Station',
      'District',
      'FIR_Year',
      'Date_of_FIR',
      'Acts_Sections',
      'IO_Name',
      'Date_Time_Despatched_to_Court',
      'Case_Status',
    ],
    'court-disposal-appeal': [
      'Record_ID',
      'Case_ID',
      'Court_Case_Number',
      'CNR_Number',
      'Judgment_Date',
      'Final_Result',
      'Sentence_Type',
      'Fine_Amount',
      'Appeal_Filed',
      'Appeal_Result',
    ],
  },
  ncrb: {
    'fir-case-registration': [
      'Record_ID',
      'FIR_Number',
      'Case_Category',
      'District',
      'Police_Station',
      'FIR_Year',
      'Date_of_FIR',
      'Occurrence_Date_From',
      'Acts_Sections',
      'Total_Property_Value',
      'Case_Status',
    ],
  },
};

router.get('/export/:module', async (req: AuthRequest, res, next) => {
  try {
    const module = String(req.params.module);
    if (req.user.role === 'DATA_ENTRY') {
      await logAccessDenied(req, module, 'Data Entry Operator role cannot export data');
      return res.status(403).json({ error: 'Data Entry Operators are not permitted to export records' });
    }

    const filter = buildRecordFilter(req.user, module, req.query);
    const docs = await CrimeRecord.find(filter).sort({ createdAt: -1 }).lean();
    const authorized = docs.filter((d) => canRead(req.user, d));

    const preset = String(req.query.preset || '');
    const selectedRaw = String(req.query.columns || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const selected = selectedRaw.length
      ? selectedRaw
      : PRESETS[preset]?.[module] || [];

    const allowUnmasked = canUnmaskPII(req.user);

    const rows = authorized.map((rawDoc: any) => {
      const d = decryptRecordPII(rawDoc);
      const data = { ...(d.data || {}) };
      if (!allowUnmasked) {
        for (const key of Object.keys(data)) {
          if (/aadhaar|mobile|contact|address|pan|voter|passport/i.test(key) && data[key]) {
            data[key] = mask(String(data[key]));
          }
        }
        if (module === 'victim-management' && data.Is_POCSO_Victim && data.Name) {
          data.Name = '[PROTECTED-POCSO]';
        }
      }
      for (const key of Object.keys(data)) {
        if (Array.isArray(data[key]) || (typeof data[key] === 'object' && data[key] !== null)) {
          data[key] = JSON.stringify(data[key]);
        }
      }
      const flat: Record<string, any> = { Record_ID: String(d._id), ...data };
      if (selected.length) {
        const picked: Record<string, any> = {};
        for (const col of selected) picked[col] = flat[col] ?? '';
        return picked;
      }
      return flat;
    });

    const format = String(req.query.format || 'xlsx').toLowerCase();
    const timestamp = new Date().toISOString();

    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'EXPORT',
      module,
      details: {
        format,
        preset: preset || 'full',
        filters: req.query,
        count: rows.length,
        masked: !allowUnmasked,
      },
      ipAddress: req.ip,
    });

    if (format === 'csv') {
      const ws = xlsx.utils.json_to_sheet(rows);
      const csv = '\uFEFF' + xlsx.utils.sheet_to_csv(ws);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${module}-export.csv"`
      );
      return res.send(csv);
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Casebook Standalone Criminal Data Portal';
    wb.created = new Date();
    const sheet = wb.addWorksheet('Data');
    if (rows.length) {
      sheet.columns = Object.keys(rows[0]).map((key) => ({
        header: key,
        key,
        width: Math.min(40, Math.max(15, key.length + 3)),
      }));
      sheet.addRows(rows);
      sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B50' } };
    } else {
      sheet.addRow(['No records matched the selected filter criteria.']);
    }
    sheet.headerFooter.oddFooter = `&L${req.user.username} (${req.user.role})&R${timestamp}`;

    const meta = wb.addWorksheet('Metadata');
    meta.addRows([
      ['Export date', timestamp],
      ['User', req.user.username],
      ['Role', req.user.role],
      ['Module', module],
      ['Preset', preset || 'custom'],
      ['Filter criteria', JSON.stringify(req.query)],
      ['Record count', rows.length],
      ['PII masking applied', allowUnmasked ? 'No (Authorized role)' : 'Yes'],
      ['Watermark', `${req.user.username} · ${req.user.role} · ${timestamp}`],
    ]);
    meta.getColumn(1).width = 24;
    meta.getColumn(2).width = 72;

    const buf = await wb.xlsx.writeBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${module}-export.xlsx"`
    );
    res.send(Buffer.from(buf));
  } catch (e) {
    next(e);
  }
});

function mask(v: string) {
  if (v.length <= 4) return '••••';
  return '•'.repeat(Math.min(10, Math.max(2, v.length - 4))) + v.slice(-4);
}

export default router;
