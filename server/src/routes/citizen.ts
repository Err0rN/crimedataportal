import { Router } from 'express';
import crypto from 'node:crypto';
import { Complaint, NOCRequest, VehicleNOC, VerificationRequest } from '../models/citizen.js';
import { requireAuth, canWrite, AuthRequest } from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { encryptField } from '../services/crypto.js';

const router = Router();
router.use(requireAuth);

const requireWrite =
  (action: 'create' | 'update' | 'delete' = 'update') =>
  (req: AuthRequest, res: any, next: any) => {
    if (!canWrite(req.user, action, 'citizen')) {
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

function citizenScope(user: any): Record<string, any> {
  if (!user || ['SUPER_ADMIN', 'STATE_OFFICER', 'AUDITOR'].includes(user.role)) return {};
  if (user.jurisdiction?.ps) return { psId: user.jurisdiction.ps };
  if (user.jurisdiction?.district) return { district: user.jurisdiction.district };
  return {};
}

// --- A3.1 Verification Requests ---
router.post('/verification/apply', async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    if (body.applicantMobile && !/^\d{10}$/.test(String(body.applicantMobile))) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_MOBILE', message: 'applicantMobile must be 10 digits' } });
    }
    if (body.subjectAadhaar && !/^\d{12}$/.test(String(body.subjectAadhaar))) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_AADHAAR', message: 'subjectAadhaar must be 12 digits' } });
    }
    const requestId = `VER-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await VerificationRequest.create({
      ...body,
      requestId,
      subjectAadhaar: body.subjectAadhaar ? encryptField(String(body.subjectAadhaar)) : undefined,
      psId: body.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: body.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'CITIZEN_VERIFICATION_APPLY',
      module: 'citizen-verification',
      recordId: doc.requestId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/verification/my-requests', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = citizenScope(req.user);
    const [items, total] = await Promise.all([
      VerificationRequest.find(filter).sort(sort).skip(skip).limit(limit),
      VerificationRequest.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.get('/verification/pending', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = { ...citizenScope(req.user), status: { $in: ['Submitted', 'Assigned', 'Enquiry in Progress', 'Report Submitted'] } };
    const [items, total] = await Promise.all([
      VerificationRequest.find(filter).sort(sort).skip(skip).limit(limit),
      VerificationRequest.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/verification/:id/assign', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await VerificationRequest.findByIdAndUpdate(
      req.params.id,
      { assignedTo: req.body?.assignedTo, status: 'Assigned' },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Request not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'CITIZEN_VERIFICATION_ASSIGN',
      module: 'citizen-verification',
      recordId: doc.requestId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/verification/:id/report', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await VerificationRequest.findByIdAndUpdate(
      req.params.id,
      { enquiryReport: req.body?.enquiryReport, recommendation: req.body?.recommendation, status: 'Report Submitted' },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Request not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'CITIZEN_VERIFICATION_REPORT',
      module: 'citizen-verification',
      recordId: doc.requestId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/verification/:id/approve', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const status = req.body?.status === 'Rejected' ? 'Rejected' : 'Approved';
    const doc = await VerificationRequest.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Request not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: `CITIZEN_VERIFICATION_${status.toUpperCase()}`,
      module: 'citizen-verification',
      recordId: doc.requestId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

// --- A3.2 NOC Requests ---
router.post('/noc/apply', async (req: AuthRequest, res, next) => {
  try {
    const body = req.body || {};
    if (body.validFrom && body.validTill && body.validFrom > body.validTill) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_DATES', message: 'validFrom must be <= validTill' } });
    }
    const nocId = `NOC-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await NOCRequest.create({
      ...body,
      nocId,
      psId: body.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: body.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'CITIZEN_NOC_APPLY',
      module: 'citizen-noc',
      recordId: doc.nocId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/noc/my-requests', async (req: AuthRequest, res, next) => {
  try {
    const { page, limit, skip, sort } = parsePagination(req.query);
    const filter = citizenScope(req.user);
    const [items, total] = await Promise.all([
      NOCRequest.find(filter).sort(sort).skip(skip).limit(limit),
      NOCRequest.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (e) {
    next(e);
  }
});

router.put('/noc/:id/approve', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const status = req.body?.status === 'Rejected' ? 'Rejected' : 'Approved';
    const doc = await NOCRequest.findByIdAndUpdate(
      req.params.id,
      { status, approvedBy: req.user.username, rejectionReason: req.body?.rejectionReason },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'NOC not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: `CITIZEN_NOC_${status.toUpperCase()}`,
      module: 'citizen-noc',
      recordId: doc.nocId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

// --- A3.3 Vehicle NOC ---
router.post('/vehicle-noc/apply', async (req: AuthRequest, res, next) => {
  try {
    const nocId = `VNOC-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const doc = await VehicleNOC.create({
      ...req.body,
      nocId,
      psId: req.body?.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: req.body?.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'CITIZEN_VEHICLE_NOC_APPLY',
      module: 'citizen-vehicle-noc',
      recordId: doc.nocId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/vehicle-noc/:nocId', async (req: AuthRequest, res, next) => {
  try {
    if (req.params.nocId === 'all') {
      const { page, limit, skip, sort } = parsePagination(req.query);
      const filter = citizenScope(req.user);
      const [items, total] = await Promise.all([
        VehicleNOC.find(filter).sort(sort).skip(skip).limit(limit),
        VehicleNOC.countDocuments(filter),
      ]);
      return res.json({ success: true, data: { items, total, page, limit } });
    }
    const doc = await VehicleNOC.findOne({ nocId: req.params.nocId });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Vehicle NOC not found' } });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/vehicle-noc/:id/issue', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await VehicleNOC.findByIdAndUpdate(
      req.params.id,
      { status: 'Issued', issuedBy: req.user.username, issuedDate: new Date().toISOString().slice(0, 10) },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Vehicle NOC not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'CITIZEN_VEHICLE_NOC_ISSUE',
      module: 'citizen-vehicle-noc',
      recordId: doc.nocId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

// --- A3.4 Complaint Tracking ---
router.post('/complaint/submit', async (req: AuthRequest, res, next) => {
  try {
    const complaintId = `CMP-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const acknowledgementNumber = `ACK-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const doc = await Complaint.create({
      ...req.body,
      complaintId,
      acknowledgementNumber,
      psId: req.body?.psId || req.user.jurisdiction?.ps || 'PS-001',
      district: req.body?.district || req.user.jurisdiction?.district || 'DIST-01',
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'CITIZEN_COMPLAINT_SUBMIT',
      module: 'citizen-complaint',
      recordId: doc.complaintId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.get('/complaint/track/:ackNumber', async (req: AuthRequest, res, next) => {
  try {
    if (req.params.ackNumber === 'all') {
      const { page, limit, skip, sort } = parsePagination(req.query);
      const filter = citizenScope(req.user);
      const [items, total] = await Promise.all([
        Complaint.find(filter).sort(sort).skip(skip).limit(limit),
        Complaint.countDocuments(filter),
      ]);
      return res.json({ success: true, data: { items, total, page, limit } });
    }
    const doc = await Complaint.findOne({ acknowledgementNumber: req.params.ackNumber });
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Complaint not found' } });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

router.put('/complaint/:id/convert-to-fir', requireWrite('update'), async (req: AuthRequest, res, next) => {
  try {
    const doc = await Complaint.findByIdAndUpdate(
      req.params.id,
      { status: 'Converted to FIR', firNumber: req.body?.firNumber || '' },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Complaint not found' } });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'CITIZEN_COMPLAINT_CONVERT_FIR',
      module: 'citizen-complaint',
      recordId: doc.complaintId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: doc });
  } catch (e) {
    next(e);
  }
});

export default router;
