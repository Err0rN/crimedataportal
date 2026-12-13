import { Router } from 'express';
import ExcelJS from 'exceljs';
import { AuditLog, Record as CrimeRecord } from '../models/index.js';
import {
  AuthRequest,
  buildScopeFilter,
  canRead,
  logAccessDenied,
  requireAuth,
} from '../middleware/auth.js';
import { audit, computeAuditHash } from '../services/audit.js';

const router = Router();
router.use(requireAuth);

router.get('/dashboard/summary', async (req: AuthRequest, res, next) => {
  try {
    const scope = buildScopeFilter(req.user);
    const drillFilter: Record<string, any> = {};
    if (req.query.district) drillFilter['jurisdiction.district'] = String(req.query.district);
    if (req.query.ps) drillFilter['jurisdiction.ps'] = String(req.query.ps);

    const all = await CrimeRecord.find({
      module: 'fir-case-registration',
      deletedAt: { $exists: false },
      ...scope,
      ...drillFilter,
    }).lean();
    const cases = all.filter((r) => canRead(req.user, r));

    const allInScopeCases = await CrimeRecord.find({
      module: 'fir-case-registration',
      deletedAt: { $exists: false },
      ...scope,
    })
      .select('jurisdiction data.District data.Police_Station')
      .lean();
    const availableDistricts = Array.from(
      new Set(
        allInScopeCases
          .filter((r) => canRead(req.user, r))
          .map((r: any) => r.data?.District || r.jurisdiction?.district)
          .filter(Boolean)
      )
    ).sort();
    const availableStations = Array.from(
      new Set(
        allInScopeCases
          .filter((r) => canRead(req.user, r))
          .filter(
            (r: any) =>
              !req.query.district ||
              (r.data?.District || r.jurisdiction?.district) === String(req.query.district)
          )
          .map((r: any) => r.data?.Police_Station || r.jurisdiction?.ps)
          .filter(Boolean)
      )
    ).sort();

    const now = new Date();
    const year = now.getFullYear();
    const status: Record<string, number> = {};
    const crimeHeads: Record<string, number> = {};
    const months = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(year, now.getMonth() - 11 + i, 1);
      return {
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        month: d.toLocaleDateString('en', { month: 'short' }),
        count: 0,
      };
    });
    const pss: Record<string, number> = {};

    for (const c of cases) {
      const d: any = c.data || {};
      const s = d.Case_Status || 'Registered';
      status[s] = (status[s] || 0) + 1;

      const date = new Date(d.Date_of_FIR || c.createdAt);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const m = months.find((x) => x.key === key);
      if (m) m.count++;

      const ps = d.Police_Station || c.jurisdiction?.ps || 'Unassigned';
      pss[ps] = (pss[ps] || 0) + 1;

      const acts = Array.isArray(d.Acts_Sections) ? d.Acts_Sections : [];
      if (acts.length) {
        for (const a of acts) {
          const head = a.Section_Description || `${a.Act_Code || ''} ${a.Section_Code || ''}`.trim() || 'Other';
          crimeHeads[head] = (crimeHeads[head] || 0) + 1;
        }
      } else {
        crimeHeads['Unspecified'] = (crimeHeads['Unspecified'] || 0) + 1;
      }
    }

    const thisYear = cases.filter(
      (c: any) => new Date(c.data?.Date_of_FIR || c.createdAt).getFullYear() === year
    ).length;
    const lastYear = cases.filter(
      (c: any) => new Date(c.data?.Date_of_FIR || c.createdAt).getFullYear() === year - 1
    ).length;

    const related = await CrimeRecord.find({
      module: {
        $in: [
          'arrest-custody',
          'property-muddemal-management',
          'court-disposal-appeal',
        ],
      },
      deletedAt: { $exists: false },
      ...scope,
      ...drillFilter,
    }).lean();
    const visible = related.filter((r) => canRead(req.user, r));

    const arrests = visible.filter((r) => r.module === 'arrest-custody').length;
    const disposals = visible.filter((r) => r.module === 'court-disposal-appeal');
    const convicted = disposals.filter((r: any) => r.data?.Final_Result === 'Convicted').length;
    const acquitted = disposals.filter((r: any) => r.data?.Final_Result === 'Acquitted').length;

    const props = visible.filter((r) => r.module === 'property-muddemal-management');
    let stolenValue = 0;
    let recoveredValue = 0;
    let recoveredCount = 0;
    for (const p of props as any[]) {
      const val = Number(p.data?.Estimated_Value) || 0;
      if (p.data?.Property_Status === 'Stolen') stolenValue += val;
      if (['Recovered', 'Seized'].includes(p.data?.Property_Status)) {
        recoveredValue += val;
        recoveredCount++;
      }
    }
    const recoveryRate =
      stolenValue + recoveredValue > 0
        ? Math.round((recoveredValue / (stolenValue + recoveredValue)) * 100)
        : props.length
        ? Math.round((recoveredCount / props.length) * 100)
        : 0;

    const pending = cases
      .filter(
        (c: any) =>
          !['ChargeSheeted', 'Court', 'Closed', 'Transferred'].includes(c.data?.Case_Status || '') &&
          Date.now() - new Date(c.data?.Date_of_FIR || c.createdAt).getTime() > 60 * 86400000
      )
      .slice(0, 10);

    res.json({
      totalCases: cases.length,
      thisYear,
      lastYear,
      status: Object.entries(status).map(([name, value]) => ({ name, value })),
      crimeHeads: Object.entries(crimeHeads)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      monthly: months.map(({ month, count }) => ({ month, count })),
      policeStations: Object.entries(pss).map(([name, cases]) => ({ name, cases })),
      arrests,
      convicted,
      acquitted,
      disposalsTotal: disposals.length,
      propertySummary: {
        totalCount: props.length,
        recoveredCount,
        stolenValue,
        recoveredValue,
        recoveryRate,
      },
      pending,
      drilldown: {
        districts: availableDistricts,
        policeStations: availableStations,
      },
    });
  } catch (e) {
    next(e);
  }
});

router.get('/reports/:reportType', async (req: AuthRequest, res, next) => {
  try {
    const scope = buildScopeFilter(req.user);
    const type = req.params.reportType;
    const all = await CrimeRecord.find({ deletedAt: { $exists: false }, ...scope }).lean();
    const docs = all.filter((r) => canRead(req.user, r));

    let rows: Record<string, any>[] = [];
    let title = 'Standard Report';

    if (type === 'monthly-crime') {
      title = 'Monthly Crime Report';
      const groups: Record<string, any> = {};
      for (const d of docs.filter((x) => x.module === 'fir-case-registration') as any[]) {
        const ps = d.data?.Police_Station || 'Unknown';
        const month = String(d.data?.Date_of_FIR || '').slice(0, 7) || 'Unknown';
        const acts = Array.isArray(d.data?.Acts_Sections) ? d.data.Acts_Sections : [];
        const head = acts[0]?.Section_Description || acts[0]?.Section_Code || 'General';
        const key = `${month}|${ps}|${head}`;
        if (!groups[key]) groups[key] = { Month: month, Police_Station: ps, Crime_Head: head, FIR_Count: 0 };
        groups[key].FIR_Count++;
      }
      rows = Object.values(groups);
    } else if (type === 'case-status') {
      title = 'Case Status Report';
      rows = docs
        .filter((x) => x.module === 'fir-case-registration')
        .map((c: any) => ({
          Case_ID: c._id,
          FIR_Number: c.data?.FIR_Number || '',
          Police_Station: c.data?.Police_Station || '',
          Date_of_FIR: c.data?.Date_of_FIR || '',
          Case_Category: c.data?.Case_Category || '',
          IO_Name: c.data?.IO_Name || '',
          Case_Status: c.data?.Case_Status || '',
        }));
    } else if (type === 'accused-wise') {
      title = 'Accused-wise Report';
      rows = docs
        .filter((x) => x.module === 'accused-suspect-management')
        .map((a: any) => ({
          Accused_ID: a._id,
          Case_ID: a.data?.Case_ID || '',
          Name: a.data?.Name || '',
          Accused_Type: a.data?.Accused_Type || '',
          Status_of_Accused: a.data?.Status_of_Accused || '',
          Is_Dangerous: a.data?.Is_Dangerous ? 'Yes' : 'No',
          Is_Recidivist: a.data?.Is_Recidivist ? 'Yes' : 'No',
        }));
    } else if (type === 'property') {
      title = 'Property & Muddemal Report';
      rows = docs
        .filter((x) => x.module === 'property-muddemal-management')
        .map((p: any) => ({
          Property_ID: p._id,
          Case_ID: p.data?.Case_ID || '',
          Property_Type: p.data?.Property_Type || '',
          Property_Status: p.data?.Property_Status || '',
          Estimated_Value: p.data?.Estimated_Value || 0,
          Muddemal_No: p.data?.Muddemal_No || '',
          Disposal_Status: p.data?.Disposal_Status || '',
        }));
    } else if (type === 'court-disposal') {
      title = 'Court Disposal Report';
      rows = docs
        .filter((x) => x.module === 'court-disposal-appeal')
        .map((d: any) => ({
          Disposal_ID: d._id,
          Case_ID: d.data?.Case_ID || '',
          Court_Case_Number: d.data?.Court_Case_Number || '',
          Judgment_Date: d.data?.Judgment_Date || '',
          Final_Result: d.data?.Final_Result || '',
          Sentence_Type: d.data?.Sentence_Type || '',
          Fine_Amount: d.data?.Fine_Amount || 0,
          Case_Duration_Days: d.data?.Case_Duration_Days ?? '',
          Appeal_Filed: d.data?.Appeal_Filed ? 'Yes' : 'No',
        }));
    } else if (type === 'io-performance') {
      title = 'IO Performance Report';
      const byIo: Record<string, any> = {};
      for (const c of docs.filter((x) => x.module === 'fir-case-registration') as any[]) {
        const io = c.data?.IO_Name || 'Unassigned';
        if (!byIo[io]) {
          byIo[io] = {
            IO_Name: io,
            Police_Station: c.data?.Police_Station || '',
            Total_Cases: 0,
            Under_Investigation: 0,
            ChargeSheeted: 0,
            Closed_Or_Court: 0,
          };
        }
        byIo[io].Total_Cases++;
        const st = c.data?.Case_Status;
        if (st === 'ChargeSheeted') byIo[io].ChargeSheeted++;
        else if (['Court', 'Closed'].includes(st)) byIo[io].Closed_Or_Court++;
        else byIo[io].Under_Investigation++;
      }
      rows = Object.values(byIo);
    } else if (type === 'criminal-history') {
      title = 'Criminal History Report';
      rows = docs
        .filter((x) => x.module === 'criminal-history-dossier-history-sheet')
        .map((h: any) => ({
          History_Sheet_No: h.data?.History_Sheet_No || '',
          Police_Station: h.data?.Police_Station || '',
          Name_with_Aliases: h.data?.Name_with_Aliases || '',
          KD_Suspect_Flag: h.data?.KD_Suspect_Flag || '',
          Opening_Date: h.data?.Date_of_Opening_History_Sheet || '',
          Sphere_of_Operation: h.data?.Sphere_of_Operation || '',
        }));
    } else {
      return res.status(404).json({ error: 'Unknown report type' });
    }

    if (req.query.format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Casebook Demo Portal';
      const s = wb.addWorksheet('Report');
      if (rows.length) {
        s.columns = Object.keys(rows[0]).map((k) => ({ header: k, key: k, width: 22 }));
        s.addRows(rows);
        s.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        s.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B50' } };
      } else {
        s.addRow(['No matching records for this report']);
      }
      const meta = wb.addWorksheet('Metadata');
      meta.addRows([
        ['Report Title', title],
        ['Generated At', new Date().toISOString()],
        ['Generated By', `${req.user.username} (${req.user.role})`],
        ['Row Count', rows.length],
      ]);
      const buf = await wb.xlsx.writeBuffer();
      await audit({
        userId: req.user._id,
        username: req.user.username,
        role: req.user.role,
        action: 'EXPORT',
        module: `report:${type}`,
        details: { count: rows.length },
        ipAddress: req.ip,
      });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${type}-report.xlsx"`);
      return res.send(Buffer.from(buf));
    }

    res.json({ title, type, rows });
  } catch (e) {
    next(e);
  }
});

router.get('/audit', async (req: AuthRequest, res, next) => {
  try {
    const role = req.user.role;
    if (!['SUPER_ADMIN', 'AUDITOR'].includes(role)) {
      await logAccessDenied(req, 'audit', 'Audit log access restricted');
      return res.status(403).json({ error: 'Audit log access is restricted' });
    }
    const q: any = {};
    if (req.query.action) q.action = req.query.action;
    if (req.query.userId) q.userId = req.query.userId;
    if (req.query.from || req.query.to) {
      q.timestamp = {
        $gte: req.query.from ? new Date(String(req.query.from)) : new Date(0),
        $lte: req.query.to ? new Date(String(req.query.to)) : new Date(),
      };
    }
    const items = await AuditLog.find(q).sort({ timestamp: -1 }).limit(500).lean();
    res.json({ items });
  } catch (e) {
    next(e);
  }
});

router.get('/audit/export', async (req: AuthRequest, res, next) => {
  try {
    if (!['SUPER_ADMIN', 'AUDITOR'].includes(req.user.role)) {
      await logAccessDenied(req, 'audit', 'Audit export restricted');
      return res.status(403).json({ error: 'Audit log export is restricted' });
    }
    const q: any = {};
    if (req.query.action) q.action = req.query.action;
    const items = await AuditLog.find(q).sort({ timestamp: -1 }).limit(1000).lean();
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Audit Trail');
    sheet.columns = [
      { header: 'Timestamp', key: 'timestamp', width: 24 },
      { header: 'Username', key: 'username', width: 18 },
      { header: 'Role', key: 'role', width: 16 },
      { header: 'Action', key: 'action', width: 18 },
      { header: 'Module', key: 'module', width: 24 },
      { header: 'Record ID', key: 'recordId', width: 28 },
      { header: 'IP Address', key: 'ipAddress', width: 16 },
      { header: 'Hash', key: 'hash', width: 28 },
      { header: 'Previous Hash', key: 'previousHash', width: 28 },
    ];
    sheet.addRows(
      items.map((x: any) => ({
        timestamp: new Date(x.timestamp).toISOString(),
        username: x.username || 'system',
        role: x.role || '—',
        action: x.action,
        module: x.module || '—',
        recordId: x.recordId || '—',
        ipAddress: x.ipAddress || '—',
        hash: x.hash,
        previousHash: x.previousHash,
      }))
    );
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B50' } };
    const buf = await wb.xlsx.writeBuffer();
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'EXPORT',
      module: 'audit',
      details: { count: items.length },
      ipAddress: req.ip,
    });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="audit-trail-export.xlsx"');
    res.send(Buffer.from(buf));
  } catch (e) {
    next(e);
  }
});

router.post('/audit/verify', async (req: AuthRequest, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      await logAccessDenied(req, 'audit', 'Super Admin required to verify audit chain');
      return res.status(403).json({ error: 'Super Admin role required' });
    }
    const rows = await AuditLog.find().sort({ timestamp: 1, _id: 1 }).lean();
    let prev = 'GENESIS';
    let valid = true;
    let failedAt = '';
    for (const row of rows as any[]) {
      const hash = computeAuditHash({
        userId: row.userId,
        username: row.username,
        role: row.role,
        action: row.action,
        module: row.module,
        recordId: row.recordId,
        details: row.details,
        ipAddress: row.ipAddress,
        previousHash: prev,
        timestamp: row.timestamp,
      });
      if (row.previousHash !== prev || row.hash !== hash) {
        valid = false;
        failedAt = String(row._id);
        break;
      }
      prev = row.hash;
    }
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'AUDIT_VERIFY',
      module: 'audit',
      details: { valid, checked: rows.length, failedAt },
      ipAddress: req.ip,
    });
    res.json({ valid, checked: rows.length, failedAt: failedAt || null });
  } catch (e) {
    next(e);
  }
});

export default router;
