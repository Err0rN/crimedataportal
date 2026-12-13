import { Router } from 'express';
import crypto from 'node:crypto';
import {
  Grievance,
  MissingPerson,
  StationRegister,
  UnidentifiedBody,
} from '../models/operations.js';
import { requireAuth, canWrite, AuthRequest } from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { encryptField } from '../services/crypto.js';

const router = Router();
router.use(requireAuth);

const requireWrite =
  (action: 'create' | 'update' | 'delete' = 'update', mod = 'operations') =>
  (req: AuthRequest, res: any, next: any) => {
    if (!canWrite(req.user, action, mod)) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Write access denied' },
      });
    }
    next();
  };

function parsePagination(query: any) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
  const skip = (page - 1) * limit;
  const sortRaw = String(query.sort || 'createdAt:desc');
  const [sortField, sortDir] = sortRaw.split(':');
  const sort: Record<string, 1 | -1> = { [sortField || 'createdAt']: sortDir === 'asc' ? 1 : -1 };
  return { page, limit, skip, sort };
}

function opScope(user: any): Record<string, any> {
  if (!user || ['SUPER_ADMIN', 'STATE_OFFICER', 'AUDITOR'].includes(user.role)) return {};
  if (user.jurisdiction?.ps) return { psId: user.jurisdiction.ps };
  if (user.jurisdiction?.district) return { district: user.jurisdiction.district };
  return {};
}

// --- A4.1 Missing Person ---
router.post('/missing/create', requireWrite('create', 'missing'), async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    const today = new Date().toISOString().slice(0, 10);
    if (body.lastSeenDate && body.lastSeenDate > today) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_DATE', message: 'lastSeenDate cannot be in the future' } });
    }
    const missingId = `MP-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await MissingPerson.create({
      ...body,
      missingId,
      aadhaar: body.aadhaar ? encryptField(String(body.aadhaar)) : undefined,
      psId: body.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: body.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'MISSING_PERSON_CREATE',
      module: 'missing-person',
      recordId: doc.missingId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/missing/search', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter: Record<string, any> = { ...opScope(req.user) };
    if (req.query.name) filter.personName = new RegExp(String(req.query.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (req.query.sex) filter.sex = String(req.query.sex);
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.age) filter.age = Number(req.query.age);
    const [items, total] = await Promise.all([
      MissingPerson.find(filter).sort(sort).skip(skip).limit(limit),
      MissingPerson.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/missing/:id/status', requireWrite('update', 'missing'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await MissingPerson.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Missing person not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'MISSING_PERSON_STATUS',
      module: 'missing-person',
      recordId: doc.missingId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/missing/by-ps/:psId', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = { ...opScope(req.user), psId: req.params.psId };
    const [items, total] = await Promise.all([
      MissingPerson.find(filter).sort(sort).skip(skip).limit(limit),
      MissingPerson.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

// --- A4.2 Unidentified Dead Body ---
router.post('/udb/create', requireWrite('create', 'udb'), async (req: AuthRequest, res, next) => {
  try {
    const bodyId = `UDB-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await UnidentifiedBody.create({
      ...req.body,
      bodyId,
      psId: req.body?.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: req.body?.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'UDB_CREATE',
      module: 'udb',
      recordId: doc.bodyId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/udb/search', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter: Record<string, any> = { ...opScope(req.user) };
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.sex) filter.sex = String(req.query.sex);
    const [items, total] = await Promise.all([
      UnidentifiedBody.find(filter).sort(sort).skip(skip).limit(limit),
      UnidentifiedBody.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/udb/:id/identify', requireWrite('update', 'udb'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await UnidentifiedBody.findByIdAndUpdate(
      req.params.id,
      { ...req.body, status: req.body?.status || 'Identified', identifiedBy: req.user.username },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'UDB not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'UDB_IDENTIFY',
      module: 'udb',
      recordId: doc.bodyId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

// --- A5 Station Registers ---
router.post('/registers/:type/entry', requireWrite('create', 'registers'), async (req: AuthRequest, res, next) => {
  try {
    const registerId = `REG-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await StationRegister.create({
      ...req.body,
      registerId,
      registerType: req.params.type,
      psId: req.body?.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: req.body?.district || req.user.jurisdiction?.district || 'DIST-01',
      createdBy: req.user.username,
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'REGISTER_ENTRY_CREATE',
      module: 'station-registers',
      recordId: doc.registerId,
      ipAddress: req.ip,
      details: { registerType: doc.registerType },
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/registers/:type', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter: Record<string, any> = { ...opScope(req.user), registerType: req.params.type };
    if (req.query.psId) filter.psId = String(req.query.psId);
    if (req.query.from || req.query.to) {
      filter.entryDate = {};
      if (req.query.from) filter.entryDate.$gte = String(req.query.from);
      if (req.query.to) filter.entryDate.$lte = String(req.query.to);
    }
    const [items, total] = await Promise.all([
      StationRegister.find(filter).sort(sort).skip(skip).limit(limit),
      StationRegister.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.get('/registers/:type/:entryId', async (req: AuthRequest, res, next) => {
  try {
    const doc = await StationRegister.findOne({ registerType: req.params.type, registerId: req.params.entryId });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Register entry not found' } });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

// --- A6 Grievance Redressal ---
router.post('/grievance/submit', async (req: AuthRequest, res, next) => {
  try {
    const grievanceId = `GRV-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const ticketNumber = `TKT-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const doc = await Grievance.create({
      ...req.body,
      grievanceId,
      ticketNumber,
      psId: req.body?.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: req.body?.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'GRIEVANCE_SUBMIT',
      module: 'grievance',
      recordId: doc.grievanceId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/grievance/track/:ticketNumber', async (req: AuthRequest, res, next) => {
  try {
    if (req.params.ticketNumber === 'all') {
      const { page, limit, skip, sort } = parsePagination(req.query);
      const filter = opScope(req.user);
      const [items, total] = await Promise.all([
        Grievance.find(filter).sort(sort).skip(skip).limit(limit),
        Grievance.countDocuments(filter),
      ]);
      return res.json({ success: true, data: { items, total, page, limit } });
    }
    const doc = await Grievance.findOne({ ticketNumber: req.params.ticketNumber });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Grievance not found' } });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/grievance/:id/assign', requireWrite('update', 'grievance'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await Grievance.findByIdAndUpdate(
      req.params.id,
      { assignedTo: req.body?.assignedTo, status: 'In Progress' },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Grievance not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'GRIEVANCE_ASSIGN',
      module: 'grievance',
      recordId: doc.grievanceId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/grievance/:id/resolve', requireWrite('update', 'grievance'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await Grievance.findByIdAndUpdate(
      req.params.id,
      { resolution: req.body?.resolution, status: 'Resolved', resolvedAt: new Date() },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Grievance not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'GRIEVANCE_RESOLVE',
      module: 'grievance',
      recordId: doc.grievanceId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

export default router;
