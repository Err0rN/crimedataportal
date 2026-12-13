import { Router } from 'express';
import crypto from 'node:crypto';
import {
  Notification,
  PrisonerEscort,
  RoadAccident,
  StoreItem,
  StoreTransaction,
  Training,
  WelfareRequest,
} from '../models/adminOps.js';
import { requireAuth, canWrite, AuthRequest } from '../middleware/auth.js';
import { audit } from '../services/audit.js';

const router = Router();
router.use(requireAuth);

const requireWrite =
  (action: 'create' | 'update' | 'delete' = 'update', mod = 'adminOps') =>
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

function scope(user: any): Record<string, any> {
  if (!user || ['SUPER_ADMIN', 'STATE_OFFICER', 'AUDITOR'].includes(user.role)) return {};
  if (user.jurisdiction?.ps) return { psId: user.jurisdiction.ps };
  if (user.jurisdiction?.district) return { district: user.jurisdiction.district };
  return {};
}

// --- A7 Notifications ---
router.get('/notifications', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter: Record<string, any> = { userId: req.user._id.toString() };
    if (req.query.unread === 'true') filter.isRead = false;
    const [items, total] = await Promise.all([
      Notification.find(filter).sort(sort).skip(skip).limit(limit),
      Notification.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/notifications/:id/read', async (req: AuthRequest, res, next) => {
  try {
    const doc = await Notification.findByIdAndUpdate(req.params.id, { isRead: true }, { new: true });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/notifications/read-all', async (req: AuthRequest, res, next) => {
  try {
    await Notification.updateMany({ userId: req.user._id.toString(), isRead: false }, { isRead: true });
    res.json({ success: true, data: { updated: true } });
  } catch (e) {
    next(e);
  }
});

router.get('/notifications/stream', (req: AuthRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.write(`data: ${JSON.stringify({ type: 'CONNECTED', ts: Date.now() })}\n\n`);
  const timer = setInterval(() => {
    res.write(`data: ${JSON.stringify({ type: 'PING', ts: Date.now() })}\n\n`);
  }, 30000);
  req.on('close', () => clearInterval(timer));
});

// --- A8 Store / Inventory ---
router.post('/store/item', requireWrite('create', 'store'), async (req: AuthRequest, res, next) => {
  try {
    const itemId = `ITM-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await StoreItem.create({
      ...req.body,
      itemId,
      psId: req.body?.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: req.body?.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'STORE_ITEM_CREATE', module: 'store', recordId: doc.itemId, ipAddress: req.ip });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/store/item/:id/quantity', requireWrite('update', 'store'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await StoreItem.findByIdAndUpdate(req.params.id, { quantity: Number(req.body?.quantity ?? 0) }, { new: true });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Item not found' } });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'STORE_QUANTITY_UPDATE', module: 'store', recordId: doc.itemId, ipAddress: req.ip });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/store/items', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter: Record<string, any> = { ...scope(req.user) };
    if (req.query.type) filter.storeType = String(req.query.type);
    const [items, total] = await Promise.all([
      StoreItem.find(filter).sort(sort).skip(skip).limit(limit),
      StoreItem.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.post('/store/transaction', requireWrite('create', 'store'), async (req: AuthRequest, res, next) => {
  try {
    const transactionId = `TRX-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await StoreTransaction.create({
      ...req.body,
      transactionId,
      issuedBy: req.user.username,
      transactionDate: req.body?.transactionDate || new Date().toISOString().slice(0, 10),
    });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'STORE_TRANSACTION', module: 'store', recordId: doc.transactionId, ipAddress: req.ip });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/store/low-stock', async (req: AuthRequest, res, next) => {
  try {
    const items = await StoreItem.find({ ...scope(req.user), $expr: { $lte: ['$quantity', '$minStockLevel'] } });
    res.json({ success: true, data: { items, total: items.length } });
  } catch (e) {
    next(e);
  }
});

// --- A9 Prisoner & Escort ---
router.post('/escort/create', requireWrite('create', 'escort'), async (req: AuthRequest, res, next) => {
  try {
    const escortId = `ESC-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await PrisonerEscort.create({
      ...req.body,
      escortId,
      psId: req.body?.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: req.body?.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'ESCORT_CREATE', module: 'escort', recordId: doc.escortId, ipAddress: req.ip });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/escort/by-date', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter: Record<string, any> = { ...scope(req.user) };
    if (req.query.date) filter.escortDate = String(req.query.date);
    const [items, total] = await Promise.all([
      PrisonerEscort.find(filter).sort(sort).skip(skip).limit(limit),
      PrisonerEscort.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/escort/:id/status', requireWrite('update', 'escort'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await PrisonerEscort.findByIdAndUpdate(req.params.id, { status: req.body?.status }, { new: true });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Escort not found' } });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'ESCORT_STATUS', module: 'escort', recordId: doc.escortId, ipAddress: req.ip });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

// --- A10 Road Accident Reporting ---
router.post('/accident/create', requireWrite('create', 'accident'), async (req: AuthRequest, res, next) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    if (req.body?.accidentDate && req.body.accidentDate > today) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_DATE', message: 'accidentDate cannot be in the future' } });
    }
    const accidentId = `ACC-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await RoadAccident.create({
      ...req.body,
      accidentId,
      psId: req.body?.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: req.body?.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'ACCIDENT_CREATE', module: 'accident', recordId: doc.accidentId, ipAddress: req.ip });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/accident/stats', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter: Record<string, any> = { ...scope(req.user) };
    const [items, total] = await Promise.all([
      RoadAccident.find(filter).sort(sort).skip(skip).limit(limit),
      RoadAccident.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.get('/accident/hotspots', async (req: AuthRequest, res, next) => {
  try {
    const hotspots = await RoadAccident.aggregate([
      { $match: scope(req.user) },
      { $group: { _id: '$accidentPlace', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]);
    res.json({ success: true, data: { hotspots } });
  } catch (e) {
    next(e);
  }
});

// --- A11 Training Management ---
router.post('/training/create', requireWrite('create', 'training'), async (req: AuthRequest, res, next) => {
  try {
    const trainingId = `TRN-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await Training.create({ ...req.body, trainingId });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'TRAINING_CREATE', module: 'training', recordId: doc.trainingId, ipAddress: req.ip });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/training/upcoming', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const [items, total] = await Promise.all([
      Training.find().sort(sort).skip(skip).limit(limit),
      Training.countDocuments(),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.post('/training/:id/enroll', async (req: AuthRequest, res, next) => {
  try {
    const personnelId = req.body?.personnelId || req.user.personnelId || req.user.username;
    const doc = await Training.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { enrolledPersonnel: personnelId } },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Training not found' } });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'TRAINING_ENROLL', module: 'training', recordId: doc.trainingId, ipAddress: req.ip });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/training/:id/complete', requireWrite('update', 'training'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await Training.findByIdAndUpdate(req.params.id, { status: 'Completed' }, { new: true });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Training not found' } });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'TRAINING_COMPLETE', module: 'training', recordId: doc.trainingId, ipAddress: req.ip });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

// --- A12 Welfare ---
router.post('/welfare/apply', async (req: AuthRequest, res, next) => {
  try {
    const requestId = `WLF-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await WelfareRequest.create({
      ...req.body,
      requestId,
      personnelId: req.body?.personnelId || req.user.personnelId || req.user.username,
      psId: req.user.jurisdiction?.ps || 'PS-001',
      district: req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: 'WELFARE_APPLY', module: 'welfare', recordId: doc.requestId, ipAddress: req.ip });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/welfare/my-requests', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = ['SUPER_ADMIN', 'STATE_OFFICER', 'DISTRICT_SP'].includes(req.user.role)
      ? {}
      : { personnelId: req.user.personnelId || req.user.username };
    const [items, total] = await Promise.all([
      WelfareRequest.find(filter).sort(sort).skip(skip).limit(limit),
      WelfareRequest.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/welfare/:id/approve', requireWrite('update', 'welfare'), async (req: AuthRequest, res, next) => {
  try {
    const status = req.body?.status === 'Rejected' ? 'Rejected' : 'Approved';
    const doc = await WelfareRequest.findByIdAndUpdate(
      req.params.id,
      { status, approvedBy: req.user.username },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Welfare request not found' } });
    await audit({ userId: req.user._id, username: req.user.username, role: req.user.role, action: `WELFARE_${status.toUpperCase()}`, module: 'welfare', recordId: doc.requestId, ipAddress: req.ip });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

export default router;
