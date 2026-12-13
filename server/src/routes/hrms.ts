import { Router } from 'express';
import crypto from 'node:crypto';
import {
  ACR,
  DutyRoster,
  LeaveBalance,
  LeaveRequest,
  Promotion,
  TransferOrder,
} from '../models/hrms.js';
import { requireAuth, canWrite, AuthRequest } from '../middleware/auth.js';
import { audit } from '../services/audit.js';

const router = Router();
router.use(requireAuth);

const requireWrite = (action: 'create' | 'update' | 'delete' = 'create') =>
  (req: AuthRequest, res: any, next: any) => {
    if (!canWrite(req.user, action, 'hrms')) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Write access denied' } });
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

function hrmsScope(user: any): Record<string, any> {
  if (!user || ['SUPER_ADMIN', 'STATE_OFFICER', 'AUDITOR'].includes(user.role)) return {};
  if (user.jurisdiction?.ps) return { psId: user.jurisdiction.ps };
  if (user.jurisdiction?.district) return { district: user.jurisdiction.district };
  return {};
}

// --- A1.1 Duty Allocation ---
router.post('/duty/assign', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    const rosterId = body.rosterId || `RST-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await DutyRoster.create({
      ...body,
      rosterId,
      psId: body.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: body.district || req.user.jurisdiction?.district || 'DIST-01',
      assignedBy: req.user.username,
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_DUTY_ASSIGN',
      module: 'hrms-duty',
      recordId: doc.rosterId,
      ipAddress: req.ip,
      details: { personnelId: doc.personnelId, shift: doc.shift, date: doc.date },
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/duty/roster', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter: Record<string, any> = { ...hrmsScope(req.user) };
    if (req.query.psId) filter.psId = String(req.query.psId);
    if (req.query.from || req.query.to) {
      filter.date = {};
      if (req.query.from) filter.date.$gte = String(req.query.from);
      if (req.query.to) filter.date.$lte = String(req.query.to);
    }
    const [items, total] = await Promise.all([
      DutyRoster.find(filter).sort(sort).skip(skip).limit(limit),
      DutyRoster.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.get('/duty/my-duties', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = { personnelId: req.user.personnelId || req.user.username };
    const [items, total] = await Promise.all([
      DutyRoster.find(filter).sort(sort).skip(skip).limit(limit),
      DutyRoster.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/duty/:id', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await DutyRoster.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Duty not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_DUTY_UPDATE',
      module: 'hrms-duty',
      recordId: doc.rosterId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.delete('/duty/:id', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await DutyRoster.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Duty not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_DUTY_DELETE',
      module: 'hrms-duty',
      recordId: doc.rosterId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: { deleted: true } });
  } catch (e) {
    next(e);
  }
});

// --- A1.2 Leave Management ---
router.post('/leave/apply', async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    const from = new Date(body.fromDate);
    const to = new Date(body.toDate);
    if (isNaN(from.getTime()) || isNaN(to.getTime()) || from > to) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_DATES', message: 'fromDate must be <= toDate' } });
    }
    const totalDays = Math.floor((to.getTime() - from.getTime()) / 86400000) + 1;
    const leaveId = `LV-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await LeaveRequest.create({
      ...body,
      leaveId,
      personnelId: body.personnelId || req.user.personnelId || req.user.username,
      personnelName: body.personnelName || req.user.fullName || req.user.username,
      psId: req.user.jurisdiction?.ps || 'PS-001',
      district: req.user.jurisdiction?.district || 'DIST-01',
      totalDays,
      status: 'Pending',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_LEAVE_APPLY',
      module: 'hrms-leave',
      recordId: doc.leaveId,
      ipAddress: req.ip,
      details: { leaveType: doc.leaveType, totalDays },
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/leave/my-leaves', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = { personnelId: req.user.personnelId || req.user.username };
    const [items, total] = await Promise.all([
      LeaveRequest.find(filter).sort(sort).skip(skip).limit(limit),
      LeaveRequest.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.get('/leave/pending', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = { ...hrmsScope(req.user), status: 'Pending' };
    const [items, total] = await Promise.all([
      LeaveRequest.find(filter).sort(sort).skip(skip).limit(limit),
      LeaveRequest.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/leave/:id/approve', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await LeaveRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Leave not found' } });
    doc.status = 'Approved';
    doc.approvedBy = req.user.username;
    doc.approvedAt = new Date();
    await doc.save();

    const year = new Date(doc.fromDate).getFullYear() || new Date().getFullYear();
    await LeaveBalance.findOneAndUpdate(
      { personnelId: doc.personnelId, leaveType: doc.leaveType, year },
      { $inc: { used: doc.totalDays, remaining: -doc.totalDays }, $setOnInsert: { total: 12 } },
      { upsert: true, new: true }
    );

    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_LEAVE_APPROVE',
      module: 'hrms-leave',
      recordId: doc.leaveId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/leave/:id/reject', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await LeaveRequest.findByIdAndUpdate(
      req.params.id,
      { status: 'Rejected', approvedBy: req.user.username, rejectionReason: req.body?.rejectionReason || '' },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Leave not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_LEAVE_REJECT',
      module: 'hrms-leave',
      recordId: doc.leaveId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

// --- A1.3 ACR ---
router.post('/acr/create', async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    const acrId = `ACR-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await ACR.create({
      ...body,
      acrId,
      personnelId: body.personnelId || req.user.personnelId || req.user.username,
      personnelName: body.personnelName || req.user.fullName || req.user.username,
      psId: req.user.jurisdiction?.ps || 'PS-001',
      district: req.user.jurisdiction?.district || 'DIST-01',
      status: body.status || 'Submitted',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_ACR_CREATE',
      module: 'hrms-acr',
      recordId: doc.acrId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/acr/my-acrs', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = { personnelId: req.user.personnelId || req.user.username };
    const [items, total] = await Promise.all([
      ACR.find(filter).sort(sort).skip(skip).limit(limit),
      ACR.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.get('/acr/pending-review', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = { ...hrmsScope(req.user), status: { $in: ['Submitted', 'Reviewed'] } };
    const [items, total] = await Promise.all([
      ACR.find(filter).sort(sort).skip(skip).limit(limit),
      ACR.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/acr/:id/review', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await ACR.findByIdAndUpdate(
      req.params.id,
      { ...req.body, status: req.body?.status || 'Finalized' },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'ACR not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_ACR_REVIEW',
      module: 'hrms-acr',
      recordId: doc.acrId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

// --- A1.4 Transfer / Posting ---
router.post('/transfer/create', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    if (body.effectiveDate && body.orderDate && body.effectiveDate < body.orderDate) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_DATE', message: 'effectiveDate must be >= orderDate' } });
    }
    const orderId = `TRF-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await TransferOrder.create({ ...body, orderId });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_TRANSFER_CREATE',
      module: 'hrms-transfer',
      recordId: doc.orderId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/transfer/my-transfers', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = ['SUPER_ADMIN', 'STATE_OFFICER', 'DISTRICT_SP'].includes(req.user.role)
      ? {}
      : { personnelId: req.user.personnelId || req.user.username };
    const [items, total] = await Promise.all([
      TransferOrder.find(filter).sort(sort).skip(skip).limit(limit),
      TransferOrder.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

for (const [actionPath, nextStatus] of [
  ['approve', 'Approved'],
  ['relieve', 'Relieved'],
  ['join', 'Joined'],
] as const) {
  router.put(`/transfer/:id/${actionPath}`, requireWrite('update'), async (req: AuthRequest, res, next) => {
    try {
      const update: Record<string, any> = { status: nextStatus };
      if (nextStatus === 'Approved') update.approvedBy = req.user.username;
      const doc = await TransferOrder.findByIdAndUpdate(req.params.id, update, { new: true });
      if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Transfer order not found' } });
      await audit({
        userId: req.user._id,
        username: req.user.username,
        role: req.user.role,
        action: `HRMS_TRANSFER_${nextStatus.toUpperCase()}`,
        module: 'hrms-transfer',
        recordId: doc.orderId,
        ipAddress: req.ip,
      });
      res.json({ success: true, data: doc });
    } catch (e) {
      next(e);
    }
  });
}

// --- A1.5 Promotion ---
router.post('/promotion/create', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const promotionId = `PRM-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await Promotion.create({
      ...req.body,
      promotionId,
      approvedBy: req.body?.approvedBy || req.user.username,
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'HRMS_PROMOTION_CREATE',
      module: 'hrms-promotion',
      recordId: doc.promotionId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/promotion/:personnelId', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = req.params.personnelId === 'all' ? {} : { personnelId: req.params.personnelId };
    const [items, total] = await Promise.all([
      Promotion.find(filter).sort(sort).skip(skip).limit(limit),
      Promotion.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

export default router;
