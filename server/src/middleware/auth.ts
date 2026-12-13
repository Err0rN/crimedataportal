import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { audit } from '../services/audit.js';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'STATE_OFFICER'
  | 'RANGE_DIG'
  | 'DISTRICT_SP'
  | 'SDPO'
  | 'SHO'
  | 'IO'
  | 'DATA_ENTRY'
  | 'AUDITOR';

export interface AuthRequest extends Request {
  user?: any;
}

export const secret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return 'local-prototype-secret-change-me-please';
};

export function signToken(user: any, expiresIn: string = '15m') {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, secret(), {
    expiresIn,
  } as jwt.SignOptions);
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  const token = h?.startsWith('Bearer ') ? h.slice(7) : req.cookies?.accessToken;
  if (!token) return res.status(401).json({ error: 'Sign in to continue' });
  try {
    const payload = jwt.verify(token, secret()) as any;
    User.findById(payload.sub)
      .then((user) => {
        if (!user?.isActive) return res.status(401).json({ error: 'Account inactive' });
        req.user = user;
        next();
      })
      .catch(next);
  } catch {
    return res.status(401).json({ error: 'Session expired' });
  }
}

const hierarchy: Record<UserRole, number> = {
  SUPER_ADMIN: 9,
  STATE_OFFICER: 8,
  RANGE_DIG: 7,
  DISTRICT_SP: 6,
  SDPO: 5,
  SHO: 4,
  IO: 3,
  DATA_ENTRY: 2,
  AUDITOR: 1,
};

export function canRead(user: any, record: any): boolean {
  if (!user || !record) return false;
  if (user.role === 'SUPER_ADMIN' || user.role === 'STATE_OFFICER') return true;
  if (user.role === 'IO') {
    const assigned = user.jurisdiction?.assignedCases || [];
    const idStr = String(record._id);
    const caseIdStr = String(record.data?.Case_ID || '');
    return assigned.includes(idStr) || (Boolean(caseIdStr) && assigned.includes(caseIdStr));
  }
  if (
    ['AUDITOR', 'RANGE_DIG', 'DISTRICT_SP', 'SDPO', 'SHO', 'DATA_ENTRY'].includes(user.role)
  ) {
    const j = user.jurisdiction || {};
    const r = record.jurisdiction || {};
    return (
      (!j.state || j.state === r.state) &&
      (!j.range || j.range === r.range) &&
      (!j.district || j.district === r.district) &&
      (!j.subdivision || j.subdivision === r.subdivision) &&
      (!j.ps || j.ps === r.ps)
    );
  }
  return false;
}

export function buildScopeFilter(user: any): Record<string, any> {
  if (!user) return { _id: null };
  if (user.role === 'SUPER_ADMIN' || user.role === 'STATE_OFFICER') return {};
  if (user.role === 'IO') {
    const assigned = user.jurisdiction?.assignedCases || [];
    return {
      $or: [{ _id: { $in: assigned } }, { 'data.Case_ID': { $in: assigned } }],
    };
  }
  const j = user.jurisdiction || {};
  const filter: Record<string, any> = {};
  if (j.state) filter['jurisdiction.state'] = j.state;
  if (j.range) filter['jurisdiction.range'] = j.range;
  if (j.district) filter['jurisdiction.district'] = j.district;
  if (j.subdivision) filter['jurisdiction.subdivision'] = j.subdivision;
  if (j.ps) filter['jurisdiction.ps'] = j.ps;
  return filter;
}

export function canWrite(
  user: any,
  action: 'create' | 'update' | 'delete' | 'verify',
  module?: string,
  data?: Record<string, any>
): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (user.role === 'DISTRICT_SP') return action !== 'delete';
  if (user.role === 'SHO') return true;
  if (user.role === 'SDPO') return action === 'update';
  if (user.role === 'IO') {
    if (action === 'update') return true;
    if (
      action === 'create' &&
      module &&
      module !== 'fir-case-registration' &&
      data?.Case_ID &&
      (user.jurisdiction?.assignedCases || []).includes(String(data.Case_ID))
    ) {
      return true;
    }
    return false;
  }
  if (user.role === 'DATA_ENTRY') return action === 'create';
  return false;
}

export function canUnmaskPII(user: any): boolean {
  return ['SUPER_ADMIN', 'STATE_OFFICER', 'RANGE_DIG', 'DISTRICT_SP'].includes(user?.role);
}

export function minRole(role: UserRole) {
  return hierarchy[role] || 0;
}

export async function logAccessDenied(
  req: AuthRequest,
  resource: string,
  reason: string
) {
  try {
    await audit({
      userId: req.user?._id,
      username: req.user?.username,
      role: req.user?.role,
      action: 'ACCESS_DENIED',
      module: resource,
      details: { reason, method: req.method, path: req.originalUrl },
      ipAddress: req.ip,
    });
  } catch {
    // Do not mask primary 403 error if audit fails
  }
}

export function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user?.role !== 'SUPER_ADMIN') {
    void logAccessDenied(req, 'admin', 'Super Admin role required');
    return res.status(403).json({ error: 'Super Admin role required' });
  }
  next();
}
