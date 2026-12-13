import { Router } from 'express';
import { Master, Record as CrimeRecord, SavedQuery } from '../models/index.js';
import {
  AuthRequest,
  buildScopeFilter,
  canRead,
  canUnmaskPII,
  canWrite,
  logAccessDenied,
  requireAuth,
} from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { blindIndex, decryptRecordPII, encryptRecordPII } from '../services/crypto.js';
import { allModules, soundex, validateAsync } from '../services/validation.js';

const router = Router();
router.use(requireAuth);

export interface QueryCondition {
  field: string;
  operator: '=' | '!=' | '>' | '<' | '>=' | '<=' | 'contains' | 'starts_with' | 'between';
  value: string;
  value2?: string;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildConditionClause(cond: QueryCondition): Record<string, any> | null {
  const fieldKey = cond.field.startsWith('data.') ? cond.field : `data.${cond.field}`;
  const val = String(cond.value ?? '').trim();
  if (!cond.field || (!val && cond.operator !== '!=')) return null;
  const numVal = Number(val);
  const maybeNum = !Number.isNaN(numVal) && val !== '' ? numVal : val;

  switch (cond.operator) {
    case '=':
      return { [fieldKey]: maybeNum };
    case '!=':
      return { [fieldKey]: { $ne: maybeNum } };
    case '>':
      return { [fieldKey]: { $gt: maybeNum } };
    case '<':
      return { [fieldKey]: { $lt: maybeNum } };
    case '>=':
      return { [fieldKey]: { $gte: maybeNum } };
    case '<=':
      return { [fieldKey]: { $lte: maybeNum } };
    case 'contains':
      return { [fieldKey]: new RegExp(escapeRegex(val), 'i') };
    case 'starts_with':
      return { [fieldKey]: new RegExp(`^${escapeRegex(val)}`, 'i') };
    case 'between': {
      const val2 = String(cond.value2 ?? '').trim();
      const num2 = Number(val2);
      const upper = !Number.isNaN(num2) && val2 !== '' ? num2 : val2;
      return { [fieldKey]: { $gte: maybeNum, $lte: upper } };
    }
    default:
      return null;
  }
}

export function buildRecordFilter(user: any, module: string, query: any) {
  const base: any = {
    module,
    deletedAt: { $exists: false },
    ...buildScopeFilter(user),
  };
  const andClauses: any[] = [];

  if (query.search) {
    const q = String(query.search).trim();
    const re = new RegExp(escapeRegex(q), 'i');
    const qHash = blindIndex(q);
    andClauses.push({
      $or: [
        { _id: re },
        { 'data.FIR_Number': re },
        { 'data.Name': re },
        { 'data.Name_with_Aliases': re },
        { 'data.Father_Husband_Name': re },
        { 'data.Mobile_Number': re },
        { 'data.Aadhaar_Number': re },
        { 'data._Aadhaar_Number_hash': qHash },
        { 'data._PAN_Number_hash': qHash },
        { 'data.FIR_Contents': re },
        { 'data.Place_of_Occurrence_Address': re },
        { 'data.History_Sheet_No': re },
        { 'data.ChargeSheet_No': re },
        { 'data.Court_Case_Number': re },
        { 'data.Property_Description': re },
        { 'data.Subject': re },
        { 'data.IO_Name': re },
        { 'data.Case_ID': re },
      ],
    });
  }

  if (query.status) andClauses.push({ 'data.Case_Status': query.status });
  if (query.registerType) andClauses.push({ 'data.Register_Type': query.registerType });
  if (query.ps) andClauses.push({ 'data.Police_Station': query.ps });
  if (query.district) andClauses.push({ 'data.District': query.district });
  if (query.year) andClauses.push({ 'data.FIR_Year': Number(query.year) });
  if (query.section) {
    const secRe = new RegExp(escapeRegex(String(query.section).trim()), 'i');
    andClauses.push({
      $or: [
        { 'data.Acts_Sections.Section_Code': secRe },
        { 'data.Acts_Sections.Act_Code': secRe },
        { 'data.Acts_Sections': secRe },
      ],
    });
  }
  if (query.from || query.to) {
    const dateField =
      module === 'fir-case-registration'
        ? 'data.Date_of_FIR'
        : module === 'arrest-custody'
        ? 'data.Arrest_Date'
        : module === 'charge-sheet-final-report'
        ? 'data.ChargeSheet_Date'
        : module === 'court-disposal-appeal'
        ? 'data.Judgment_Date'
        : 'createdAt';
    const range: any = {};
    if (query.from) range.$gte = dateField === 'createdAt' ? new Date(String(query.from)) : String(query.from);
    if (query.to) range.$lte = dateField === 'createdAt' ? new Date(String(query.to)) : String(query.to);
    andClauses.push({ [dateField]: range });
  }

  if (query.conditions) {
    try {
      const parsed: QueryCondition[] =
        typeof query.conditions === 'string' ? JSON.parse(query.conditions) : query.conditions;
      const clauses = (Array.isArray(parsed) ? parsed : [])
        .map(buildConditionClause)
        .filter(Boolean) as Record<string, any>[];
      if (clauses.length) {
        if (String(query.logic || 'AND').toUpperCase() === 'OR') {
          andClauses.push({ $or: clauses });
        } else {
          andClauses.push(...clauses);
        }
      }
    } catch {
      // ignore malformed filter JSON
    }
  }

  if (andClauses.length) base.$and = andClauses;
  return base;
}

function maskValue(v: string): string {
  if (v.length <= 4) return '••••';
  return '•'.repeat(Math.min(10, Math.max(2, v.length - 4))) + v.slice(-4);
}

function presentRecordForUser(record: any, user: any) {
  const plain = decryptRecordPII(record);
  if (canUnmaskPII(user) || !plain?.data) return plain;
  const data = { ...plain.data };
  for (const key of ['Aadhaar_Number', 'PAN_Number', 'Mobile_Number']) {
    if (data[key]) data[key] = maskValue(String(data[key]));
  }
  if (plain.module === 'victim-management' && data.Is_POCSO_Victim && data.Name) {
    data.Name = '[PROTECTED-POCSO]';
  }
  return { ...plain, data };
}

const VALID_CASE_TRANSITIONS: Record<string, string[]> = {
  Registered: ['Registered', 'Under Investigation', 'ChargeSheeted', 'Transferred', 'Closed'],
  'Under Investigation': ['Under Investigation', 'ChargeSheeted', 'Court', 'Closed', 'Transferred'],
  ChargeSheeted: ['ChargeSheeted', 'Court', 'Closed', 'Under Investigation'],
  Court: ['Court', 'Closed', 'Reopened'],
  Closed: ['Closed', 'Reopened'],
  Transferred: ['Transferred', 'Under Investigation', 'Closed'],
  Reopened: ['Reopened', 'Under Investigation', 'ChargeSheeted', 'Court', 'Closed'],
};

router.get('/search/global', async (req: AuthRequest, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const phonetic = req.query.phonetic === 'true';
    if (!q) return res.json({ items: [] });

    const re = new RegExp(escapeRegex(q), 'i');
    const qHash = blindIndex(q);
    const filter: any = {
      deletedAt: { $exists: false },
      ...buildScopeFilter(req.user),
      $or: [
        { _id: re },
        { 'data.FIR_Number': re },
        { 'data.Name': re },
        { 'data.Name_with_Aliases': re },
        { 'data.Mobile_Number': re },
        { 'data.Aadhaar_Number': re },
        { 'data._Aadhaar_Number_hash': qHash },
        { 'data._PAN_Number_hash': qHash },
        { 'data.FIR_Contents': re },
        { 'data.Property_Description': re },
        { 'data.History_Sheet_No': re },
        { 'data.ChargeSheet_No': re },
        { 'data.Court_Case_Number': re },
        { 'data.Subject': re },
      ],
    };

    let items = await CrimeRecord.find(filter).sort({ updatedAt: -1 }).limit(40).lean();

    if (phonetic && items.length < 20) {
      const targetSdx = soundex(q);
      if (targetSdx) {
        const candidates = await CrimeRecord.find({
          deletedAt: { $exists: false },
          ...buildScopeFilter(req.user),
          $or: [
            { 'data.Name': { $exists: true, $ne: '' } },
            { 'data.Name_with_Aliases': { $exists: true, $ne: '' } },
            { 'data.IO_Name': { $exists: true, $ne: '' } },
          ],
        })
          .limit(300)
          .lean();
        const existingIds = new Set(items.map((x: any) => String(x._id)));
        for (const c of candidates) {
          if (existingIds.has(String(c._id))) continue;
          const names = [c.data?.Name, c.data?.Name_with_Aliases, c.data?.IO_Name].filter(Boolean);
          const matched = names.some((n) =>
            String(n)
              .split(/\s+/)
              .some((tok) => soundex(tok) === targetSdx)
          );
          if (matched) items.push(c);
          if (items.length >= 40) break;
        }
      }
    }

    const titles = new Map(allModules().map((m) => [m.slug, m.title]));
    res.json({
      items: items
        .filter((i) => canRead(req.user, i))
        .map((i: any) => ({
          ...presentRecordForUser(i, req.user),
          moduleTitle: titles.get(i.module) || i.module,
        })),
    });
  } catch (e) {
    next(e);
  }
});

router.get('/records/:module', async (req: AuthRequest, res, next) => {
  try {
    const module = String(req.params.module);
    const filter = buildRecordFilter(req.user, module, req.query);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 25));

    const [items, total] = await Promise.all([
      CrimeRecord.find(filter)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      CrimeRecord.countDocuments(filter),
    ]);

    let finalItems = items.filter((i) => canRead(req.user, i));
    if (req.query.phonetic === 'true' && req.query.search && finalItems.length < limit) {
      const targetSdx = soundex(String(req.query.search));
      if (targetSdx) {
        const extraPool = await CrimeRecord.find({
          module,
          deletedAt: { $exists: false },
          ...buildScopeFilter(req.user),
        })
          .limit(200)
          .lean();
        const seen = new Set(finalItems.map((x: any) => String(x._id)));
        for (const c of extraPool) {
          if (seen.has(String(c._id)) || !canRead(req.user, c)) continue;
          const names = [c.data?.Name, c.data?.Name_with_Aliases, c.data?.IO_Name].filter(Boolean);
          if (names.some((n) => String(n).split(/\s+/).some((t) => soundex(t) === targetSdx))) {
            finalItems.push(c);
          }
        }
      }
    }

    res.json({
      items: finalItems.map((item) => presentRecordForUser(item, req.user)),
      total,
      page,
      limit,
    });
  } catch (e) {
    next(e);
  }
});

router.get('/records/:module/:id', async (req: AuthRequest, res, next) => {
  try {
    const item = await CrimeRecord.findOne({
      _id: String(req.params.id),
      module: String(req.params.module),
      deletedAt: { $exists: false },
    }).lean();
    if (!item) return res.status(404).json({ error: 'Record not found' });
    if (!canRead(req.user, item)) {
      await logAccessDenied(req, String(req.params.module), 'Record outside user jurisdiction');
      return res.status(403).json({ error: 'Record outside your assigned jurisdiction' });
    }
    res.json({ item: presentRecordForUser(item, req.user) });
  } catch (e) {
    next(e);
  }
});

async function resolveJurisdiction(req: AuthRequest, data: Record<string, any>, requestedJurisdiction: any) {
  const j: Record<string, any> = {
    ...(req.user.jurisdiction || {}),
    ...(requestedJurisdiction || {}),
  };
  delete j.assignedCases;

  if (data.District) j.district = data.District;
  if (data.Police_Station) j.ps = data.Police_Station;

  if (data.Case_ID) {
    const parentCase = await CrimeRecord.findOne({
      _id: String(data.Case_ID),
      module: 'fir-case-registration',
      deletedAt: { $exists: false },
    }).lean<any>();
    if (parentCase?.jurisdiction) {
      Object.assign(j, parentCase.jurisdiction);
    }
  }

  for (const k of ['state', 'range', 'district', 'subdivision', 'ps']) {
    if (req.user.jurisdiction?.[k]) j[k] = req.user.jurisdiction[k];
  }
  return j;
}

async function enrichRecordData(module: string, data: Record<string, any>, username: string, isCreate: boolean) {
  const next = { ...data };
  const nowIso = new Date().toISOString();

  if (module === 'fir-case-registration') {
    if (isCreate) {
      next.Created_By = next.Created_By || username;
      next.Created_At = next.Created_At || nowIso;
    }
    next.Last_Updated_By = username;
    next.Last_Updated_At = nowIso;
  }

  if (module === 'court-disposal-appeal' && next.Case_ID && next.Judgment_Date) {
    const parentCase = await CrimeRecord.findOne({
      _id: String(next.Case_ID),
      module: 'fir-case-registration',
      deletedAt: { $exists: false },
    }).lean<any>();
    if (parentCase?.data?.Date_of_FIR) {
      const start = new Date(parentCase.data.Date_of_FIR).getTime();
      const end = new Date(next.Judgment_Date).getTime();
      if (!Number.isNaN(start) && !Number.isNaN(end)) {
        next.Case_Duration_Days = Math.max(0, Math.round((end - start) / 86_400_000));
      }
    }
  }

  return next;
}

router.post('/records/:module', async (req: AuthRequest, res, next) => {
  try {
    const module = String(req.params.module);
    const rawData = req.body.data || {};
    if (!canWrite(req.user, 'create', module, rawData)) {
      await logAccessDenied(req, module, 'Role cannot create records in this module');
      return res.status(403).json({ error: 'Your role cannot create records here' });
    }

    const data = await enrichRecordData(module, rawData, req.user.username, true);
    const problems = await validateAsync(module, data, {
      checkMaster: true,
      checkCaseRef: true,
      checkDuplicateFir: true,
    });
    if (problems.length) return res.status(422).json({ errors: problems });

    const j = await resolveJurisdiction(req, data, req.body.jurisdiction);
    const storedData = encryptRecordPII(data);
    const item = await CrimeRecord.create({
      module,
      data: storedData,
      jurisdiction: j,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    if (module === 'fir-case-registration') {
      item.data = { ...item.data, Case_ID: String(item._id) };
      item.markModified('data');
      await item.save();
    }

    const plainItem = decryptRecordPII(item.toObject());
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'CREATE',
      module,
      recordId: String(item._id),
      details: { after: plainItem },
      ipAddress: req.ip,
    });
    res.status(201).json({ item: plainItem });
  } catch (e) {
    next(e);
  }
});

router.put('/records/:module/:id', async (req: AuthRequest, res, next) => {
  try {
    const module = String(req.params.module);
    const old = await CrimeRecord.findOne({
      _id: String(req.params.id),
      module,
      deletedAt: { $exists: false },
    });
    if (!old) return res.status(404).json({ error: 'Record not found' });
    if (!canRead(req.user, old)) {
      await logAccessDenied(req, module, 'Record outside user jurisdiction');
      return res.status(403).json({ error: 'Record outside your jurisdiction' });
    }
    if (!canWrite(req.user, 'update', module)) {
      await logAccessDenied(req, module, 'Role cannot update records');
      return res.status(403).json({ error: 'Your role cannot update records' });
    }

    const existingData = decryptRecordPII(old.toObject()).data || {};
    const incoming = { ...(req.body.data || {}) };
    // Preserve unmasked PII if a masked placeholder came back unchanged from a lower-tier role
    for (const key of ['Aadhaar_Number', 'PAN_Number', 'Mobile_Number']) {
      if (typeof incoming[key] === 'string' && incoming[key].includes('•') && existingData[key]) {
        incoming[key] = existingData[key];
      }
    }
    const merged = { ...existingData, ...incoming };
    if (
      module === 'fir-case-registration' &&
      existingData.Case_Status &&
      merged.Case_Status &&
      req.user.role !== 'SUPER_ADMIN'
    ) {
      const allowed = VALID_CASE_TRANSITIONS[existingData.Case_Status] || [];
      if (allowed.length && !allowed.includes(merged.Case_Status)) {
        return res.status(422).json({
          errors: [
            {
              field: 'Case_Status',
              code: 'ERR_DATE_LOGIC',
              message: `Invalid status transition from "${existingData.Case_Status}" to "${merged.Case_Status}"`,
            },
          ],
        });
      }
    }
    const data = await enrichRecordData(module, merged, req.user.username, false);

    const problems = await validateAsync(module, data, {
      recordId: String(old._id),
      checkMaster: true,
      checkCaseRef: true,
      checkDuplicateFir: true,
    });
    if (problems.length) return res.status(422).json({ errors: problems });

    const before = decryptRecordPII(old.toObject());
    old.data = encryptRecordPII(data);
    old.jurisdiction = await resolveJurisdiction(req, data, req.body.jurisdiction || old.jurisdiction);
    old.updatedBy = req.user._id;
    old.markModified('data');
    await old.save();

    const after = decryptRecordPII(old.toObject());
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'UPDATE',
      module,
      recordId: String(old._id),
      details: { before, after },
      ipAddress: req.ip,
    });
    res.json({ item: after });
  } catch (e) {
    next(e);
  }
});

router.post('/records/:module/:id/verify', async (req: AuthRequest, res, next) => {
  try {
    const module = String(req.params.module);
    const item = await CrimeRecord.findOne({
      _id: String(req.params.id),
      module,
      deletedAt: { $exists: false },
    });
    if (!item) return res.status(404).json({ error: 'Record not found' });
    if (!canRead(req.user, item)) {
      await logAccessDenied(req, module, 'Verify outside user jurisdiction');
      return res.status(403).json({ error: 'Record outside your jurisdiction' });
    }
    if (!canWrite(req.user, 'verify', module)) {
      await logAccessDenied(req, module, 'Role cannot verify records');
      return res.status(403).json({ error: 'Only SHO, District SP, or Super Admin can verify records' });
    }

    const before = item.toObject();
    item.verifiedAt = new Date();
    item.verifiedBy = req.user._id;
    item.updatedBy = req.user._id;
    await item.save();

    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'VERIFY',
      module,
      recordId: String(item._id),
      details: { before, after: item.toObject() },
      ipAddress: req.ip,
    });
    res.json({ item });
  } catch (e) {
    next(e);
  }
});

router.delete('/records/:module/:id', async (req: AuthRequest, res, next) => {
  try {
    const module = String(req.params.module);
    const item = await CrimeRecord.findOne({
      _id: String(req.params.id),
      module,
      deletedAt: { $exists: false },
    });
    if (!item) return res.status(404).json({ error: 'Record not found' });
    if (!canRead(req.user, item)) {
      await logAccessDenied(req, module, 'Delete outside user jurisdiction');
      return res.status(403).json({ error: 'Record outside your jurisdiction' });
    }
    if (!canWrite(req.user, 'delete', module)) {
      await logAccessDenied(req, module, 'Role cannot delete records');
      return res.status(403).json({ error: 'Your role cannot delete records' });
    }

    const before = item.toObject();
    item.deletedAt = new Date();
    item.deleteReason = req.body?.reason || 'Soft deleted';
    item.updatedBy = req.user._id;
    await item.save();

    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'DELETE',
      module,
      recordId: String(item._id),
      details: { before, reason: item.deleteReason },
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get('/cases/:caseId/:childModule', async (req: AuthRequest, res, next) => {
  try {
    const filter: any = {
      module: req.params.childModule,
      'data.Case_ID': req.params.caseId,
      deletedAt: { $exists: false },
      ...buildScopeFilter(req.user),
    };
    const items = await CrimeRecord.find(filter).sort({ createdAt: 1 }).lean();
    const visible = items
      .filter((i) => canRead(req.user, i))
      .map((item) => presentRecordForUser(item, req.user));
    res.json({ items: visible, total: visible.length });
  } catch (e) {
    next(e);
  }
});

router.get('/masters/:type', async (req, res, next) => {
  try {
    const filter: any = { type: req.params.type, isActive: true };
    if (req.query.parentCode) filter.parentCode = String(req.query.parentCode);
    const items = await Master.find(filter).sort({ name: 1 }).lean();
    res.json({ items });
  } catch (e) {
    next(e);
  }
});

router.post('/masters/:type', async (req: AuthRequest, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      await logAccessDenied(req, 'masters', 'Super Admin role required');
      return res.status(403).json({ error: 'Super Admin role required' });
    }
    const type = String(req.params.type);
    const item = await Master.create({ type, ...req.body });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'MASTER_CREATE',
      module: type,
      recordId: String(item._id),
      details: { after: item.toObject() },
      ipAddress: req.ip,
    });
    res.status(201).json({ item });
  } catch (e) {
    next(e);
  }
});

router.put('/masters/:type/:id', async (req: AuthRequest, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      await logAccessDenied(req, 'masters', 'Super Admin role required');
      return res.status(403).json({ error: 'Super Admin role required' });
    }
    const type = String(req.params.type);
    const existing = await Master.findOne({ _id: String(req.params.id), type }).lean();
    if (!existing) return res.status(404).json({ error: 'Master value not found' });
    const item = await Master.findOneAndUpdate(
      { _id: String(req.params.id), type },
      req.body,
      { new: true, runValidators: true }
    );
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'MASTER_UPDATE',
      module: type,
      recordId: String(item?._id),
      details: { before: existing, after: item?.toObject() },
      ipAddress: req.ip,
    });
    res.json({ item });
  } catch (e) {
    next(e);
  }
});

router.delete('/masters/:type/:id', async (req: AuthRequest, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      await logAccessDenied(req, 'masters', 'Super Admin role required');
      return res.status(403).json({ error: 'Super Admin role required' });
    }
    const type = String(req.params.type);
    const item = await Master.findOneAndUpdate(
      { _id: String(req.params.id), type },
      { isActive: false },
      { new: true }
    );
    if (!item) return res.status(404).json({ error: 'Master value not found' });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'MASTER_DELETE',
      module: type,
      recordId: String(item._id),
      details: { before: item.toObject() },
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get('/saved-searches', async (req: AuthRequest, res) => {
  const filter: any = { userId: req.user._id };
  if (req.query.module) filter.module = req.query.module;
  res.json({ items: await SavedQuery.find(filter).sort({ createdAt: -1 }) });
});

router.post('/saved-searches', async (req: AuthRequest, res) => {
  const item = await SavedQuery.create({
    userId: req.user._id,
    name: req.body.name,
    module: req.body.module,
    filters: req.body.filters,
  });
  res.status(201).json({ item });
});

router.delete('/saved-searches/:id', async (req: AuthRequest, res) => {
  await SavedQuery.deleteOne({ _id: req.params.id, userId: req.user._id });
  res.json({ ok: true });
});

export default router;
