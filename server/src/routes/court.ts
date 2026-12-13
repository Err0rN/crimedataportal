import { Router } from 'express';
import crypto from 'node:crypto';
import { CourtHearing, CourtProcess, ProsecutionSanction } from '../models/court.js';
import { requireAuth, canWrite, AuthRequest } from '../middleware/auth.js';
import { audit } from '../services/audit.js';

const router = Router();
router.use(requireAuth);

const requireWrite =
  (action: 'create' | 'update' | 'delete' = 'update') =>
  (req: AuthRequest, res: any, next: any) => {
    if (!canWrite(req.user, action, 'court')) {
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

function courtScope(user: any): Record<string, any> {
  if (!user || ['SUPER_ADMIN', 'STATE_OFFICER', 'AUDITOR'].includes(user.role)) return {};
  if (user.jurisdiction?.ps) return { psId: user.jurisdiction.ps };
  if (user.jurisdiction?.district) return { district: user.jurisdiction.district };
  return {};
}

// --- A2.1 Summons / Warrant Tracking ---
router.post('/process/receive', requireWrite('create'), async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    if (body.processType === 'Warrant' && !body.issuedAgainst) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'issuedAgainst is mandatory for Warrant' },
      });
    }
    const processId = body.processId || `PRC-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await CourtProcess.create({
      ...body,
      processId,
      psId: body.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: body.district || req.user.jurisdiction?.district || 'DIST-01',
      status: body.status || 'Received',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'COURT_PROCESS_RECEIVE',
      module: 'court-process',
      recordId: doc.processId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.post('/process/assign', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const { id, issuedTo } = req.body || {};
    const doc = await CourtProcess.findByIdAndUpdate(
      id,
      { issuedTo, status: 'Assigned' },
      { new: true }
    );
    if (!doc) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Process not found' } });
    }
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'COURT_PROCESS_ASSIGN',
      module: 'court-process',
      recordId: doc.processId,
      ipAddress: req.ip,
      details: { issuedTo },
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/process/:id/status', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    const doc = await CourtProcess.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Process not found' } });
    }
    if (body.servedDate && doc.receivedDate && body.servedDate < doc.receivedDate) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_DATE', message: 'servedDate must be >= receivedDate' },
      });
    }
    doc.status = body.status || doc.status;
    if (body.servedDate) doc.servedDate = body.servedDate;
    if (body.servingOfficer) doc.servingOfficer = body.servingOfficer;
    if (body.unservedReason !== undefined) doc.unservedReason = body.unservedReason;
    if (body.remarks !== undefined) doc.remarks = body.remarks;
    await doc.save();

    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'COURT_PROCESS_STATUS',
      module: 'court-process',
      recordId: doc.processId,
      ipAddress: req.ip,
      details: { status: doc.status },
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/process/pending', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter: Record<string, any> = { ...courtScope(req.user) };
    if (req.query.status) {
      filter.status = String(req.query.status);
    } else if (req.query.all !== 'true') {
      filter.status = { $in: ['Received', 'Assigned', 'Pending'] };
    }
    const [items, total] = await Promise.all([
      CourtProcess.find(filter).sort(sort).skip(skip).limit(limit),
      CourtProcess.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

// --- A2.2 Court Hearing Tracking ---
router.post('/hearing/create', requireWrite('create'), async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    const hearingId = body.hearingId || `HRG-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await CourtHearing.create({
      ...body,
      hearingId,
      psId: body.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: body.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'COURT_HEARING_CREATE',
      module: 'court-hearing',
      recordId: doc.hearingId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/hearing/by-case/:caseId', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = { ...courtScope(req.user), caseId: req.params.caseId };
    const [items, total] = await Promise.all([
      CourtHearing.find(filter).sort(sort).skip(skip).limit(limit),
      CourtHearing.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.get('/hearing/upcoming', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = { ...courtScope(req.user) };
    const [items, total] = await Promise.all([
      CourtHearing.find(filter).sort(sort).skip(skip).limit(limit),
      CourtHearing.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

// --- A2.3 Prosecution Sanction Tracking ---
router.post('/sanction/apply', requireWrite('create'), async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    const sanctionId = body.sanctionId || `SNC-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await ProsecutionSanction.create({
      ...body,
      sanctionId,
      psId: body.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: body.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'COURT_SANCTION_APPLY',
      module: 'court-sanction',
      recordId: doc.sanctionId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/sanction/by-case/:caseId', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = req.params.caseId === 'all' ? courtScope(req.user) : { ...courtScope(req.user), caseId: req.params.caseId };
    const [items, total] = await Promise.all([
      ProsecutionSanction.find(filter).sort(sort).skip(skip).limit(limit),
      ProsecutionSanction.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/sanction/:id/status', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await ProsecutionSanction.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!doc) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Sanction not found' } });
    }
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'COURT_SANCTION_STATUS',
      module: 'court-sanction',
      recordId: doc.sanctionId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

export default router;
