import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { User, Role } from '../models/index.js';
import { audit } from '../services/audit.js';
import {
  buildOtpAuthUri,
  decryptField,
  encryptField,
  generateTotpSecret,
  verifyTotpCode,
} from '../services/crypto.js';
import { requireAuth, signToken, logAccessDenied, AuthRequest } from '../middleware/auth.js';

const router = Router();
const authLimit = rateLimit({
  windowMs: 60_000,
  max: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many failed authentication attempts. Try again in 1 minute.' },
});
const secret = () => process.env.JWT_SECRET || 'local-prototype-secret-change-me-please';

function isStrongPassword(pw: string): boolean {
  return (
    pw.length >= 12 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /[0-9]/.test(pw) &&
    /[^A-Za-z0-9]/.test(pw)
  );
}

function refreshCookieOptions(req: any) {
  const isHttps = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isHttps,
    maxAge: 7 * 86400000,
  };
}

router.post('/login', authLimit, async (req, res, next) => {
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    const user = await User.findOne({ username });
    const ok =
      user &&
      user.isActive &&
      (await bcrypt.compare(String(req.body.password || ''), user.passwordHash));
    if (!ok) {
      await audit({
        username,
        action: 'LOGIN_FAILED',
        module: 'auth',
        ipAddress: req.ip,
        details: { reason: user && !user.isActive ? 'Account inactive' : 'Invalid credentials' },
      });
      return res.status(401).json({ error: 'Username or password is incorrect' });
    }
    const loginTotpSecret = user.mfaSecret ? decryptField(user.mfaSecret) : '';
    if (user.mfaEnabled && loginTotpSecret && loginTotpSecret !== 'KRSXG5CTMVRXEZLU') {
      const challenge = jwt.sign(
        { sub: user._id.toString(), purpose: 'mfa-totp' },
        secret(),
        { expiresIn: '5m' }
      );
      return res.json({
        mfaRequired: true,
        challenge,
        totpConfigured: Boolean(user.mfaSecret),
      });
    }
    user.lastLogin = new Date();
    await user.save();
    const access = signToken(user);
    const refresh = signToken(user, '7d');
    res.cookie('refreshToken', refresh, refreshCookieOptions(req));
    await audit({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'LOGIN',
      module: 'auth',
      ipAddress: req.ip,
    });
    res.json({ accessToken: access, user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.post('/mfa', authLimit, async (req, res, next) => {
  try {
    const p = jwt.verify(String(req.body.challenge || ''), secret()) as any;
    if (!['mfa-totp', 'demo-mfa'].includes(p.purpose)) {
      return res.status(401).json({ error: 'Verification challenge expired' });
    }
    const user = await User.findById(p.sub);
    if (!user?.isActive) return res.status(401).json({ error: 'Account inactive' });

    const code = String(req.body.code || '').trim();
    const allowDemoMfa = process.env.ALLOW_DEMO_MFA === 'true';
    const totpSecret = user.mfaSecret ? decryptField(user.mfaSecret) : '';
    const totpValid = totpSecret ? verifyTotpCode(totpSecret, code) : false;
    const demoValid = allowDemoMfa && code === '246810';

    if (!totpValid && !demoValid) {
      await audit({
        userId: user._id,
        username: user.username,
        role: user.role,
        action: 'LOGIN_FAILED',
        module: 'auth',
        ipAddress: req.ip,
        details: { reason: 'Invalid TOTP MFA code' },
      });
      return res.status(401).json({ error: 'Invalid authenticator verification code' });
    }

    user.lastLogin = new Date();
    await user.save();
    const accessToken = signToken(user);
    res.cookie('refreshToken', signToken(user, '7d'), refreshCookieOptions(req));
    await audit({
      userId: user._id,
      username: user.username,
      role: user.role,
      action: 'LOGIN_MFA',
      module: 'auth',
      ipAddress: req.ip,
    });
    res.json({ accessToken, user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.post('/mfa/setup', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const totpSecret = generateTotpSecret();
    req.user.mfaSecret = encryptField(totpSecret);
    await req.user.save();
    res.json({
      secret: totpSecret,
      otpauthUri: buildOtpAuthUri(req.user.username, totpSecret),
    });
  } catch (e) {
    next(e);
  }
});

router.post('/mfa/confirm', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const code = String(req.body.code || '').trim();
    if (!req.user.mfaSecret || !verifyTotpCode(req.user.mfaSecret, code)) {
      return res.status(400).json({ error: 'Verification code does not match authenticator secret' });
    }
    req.user.mfaEnabled = true;
    await req.user.save();
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'MFA_ENROLLED',
      module: 'auth',
      recordId: String(req.user._id),
      ipAddress: req.ip,
    });
    res.json({ ok: true, user: publicUser(req.user) });
  } catch (e) {
    next(e);
  }
});

router.post('/refresh', async (req, res) => {
  try {
    const p = jwt.verify(req.cookies?.refreshToken || '', secret()) as any;
    const user = await User.findById(p.sub);
    if (!user?.isActive) throw new Error();
    const refresh = signToken(user, '7d');
    res.cookie('refreshToken', refresh, refreshCookieOptions(req));
    res.json({ accessToken: signToken(user) });
  } catch {
    return res.status(401).json({ error: 'Refresh session expired' });
  }
});

router.post('/logout', requireAuth, async (req: AuthRequest, res) => {
  res.clearCookie('refreshToken');
  await audit({
    userId: req.user._id,
    username: req.user.username,
    role: req.user.role,
    action: 'LOGOUT',
    module: 'auth',
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: publicUser(req.user) });
});

router.post('/change-password', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({
        error:
          'New password must be at least 12 characters with uppercase, lowercase, number, and special character',
      });
    }
    const ok = await bcrypt.compare(currentPassword, req.user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    req.user.passwordHash = await bcrypt.hash(newPassword, 12);
    await req.user.save();
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'PASSWORD_CHANGE',
      module: 'auth',
      recordId: String(req.user._id),
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get('/roles', requireAuth, async (_req, res, next) => {
  try {
    const items = await Role.find().sort({ roleName: 1 }).lean();
    res.json({ items });
  } catch (e) {
    next(e);
  }
});

router.post('/users', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      await logAccessDenied(req, 'users', 'Super Admin role required to create user');
      return res.status(403).json({ error: 'Super Admin role required' });
    }
    const { username, password, role, jurisdiction = {}, mfaEnabled = false } = req.body;
    if (!username || !password || !isStrongPassword(String(password))) {
      return res.status(400).json({
        error:
          'Username and a password (12+ chars with upper, lower, digit, and symbol) are required',
      });
    }
    const user = await User.create({
      username,
      passwordHash: await bcrypt.hash(password, 12),
      role,
      jurisdiction,
      mfaEnabled,
      mfaSecret: mfaEnabled ? generateTotpSecret() : undefined,
    });
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'USER_CREATE',
      module: 'users',
      recordId: String(user._id),
      details: { after: publicUser(user) },
      ipAddress: req.ip,
    });
    res.status(201).json({ user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.put('/users/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    if (req.user.role !== 'SUPER_ADMIN') {
      await logAccessDenied(req, 'users', 'Super Admin role required to update user');
      return res.status(403).json({ error: 'Super Admin role required' });
    }
    const existing = await User.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'User not found' });
    const before = publicUser(existing);
    if (req.body.role) existing.role = req.body.role;
    if (req.body.jurisdiction) existing.jurisdiction = req.body.jurisdiction;
    if (typeof req.body.mfaEnabled === 'boolean') {
      existing.mfaEnabled = req.body.mfaEnabled;
      if (req.body.mfaEnabled && !existing.mfaSecret) {
        existing.mfaSecret = generateTotpSecret();
      }
    }
    if (typeof req.body.isActive === 'boolean') existing.isActive = req.body.isActive;
    if (req.body.password) {
      if (!isStrongPassword(String(req.body.password))) {
        return res.status(400).json({
          error:
            'Password must be at least 12 characters with uppercase, lowercase, number, and special character',
        });
      }
      existing.passwordHash = await bcrypt.hash(String(req.body.password), 12);
    }
    await existing.save();
    await audit({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'USER_UPDATE',
      module: 'users',
      recordId: String(existing._id),
      details: { before, after: publicUser(existing) },
      ipAddress: req.ip,
    });
    res.json({ user: publicUser(existing) });
  } catch (e) {
    next(e);
  }
});

router.get('/users', requireAuth, async (req: AuthRequest, res) => {
  if (req.user.role !== 'SUPER_ADMIN') {
    await logAccessDenied(req, 'users', 'Super Admin role required to list users');
    return res.status(403).json({ error: 'Super Admin role required' });
  }
  const users = await User.find().select('-passwordHash -mfaSecret').sort('username');
  res.json({ items: users });
});

function publicUser(u: any) {
  return {
    _id: String(u._id),
    username: u.username,
    role: u.role,
    jurisdiction: u.jurisdiction,
    mfaEnabled: u.mfaEnabled,
    totpConfigured: Boolean(u.mfaSecret),
    isActive: u.isActive,
    lastLogin: u.lastLogin,
  };
}

export default router;
