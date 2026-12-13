import crypto from 'node:crypto';

const PREFIX = 'enc:v1:';

function getKey(): Buffer {
  const raw = process.env.FIELD_ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FIELD_ENCRYPTION_KEY or JWT_SECRET must be set in production');
    }
    return crypto.createHash('sha256').update('local-prototype-secret-change-me-please').digest();
  }
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptField(plain: string): string {
  if (!plain || plain.startsWith(PREFIX)) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

export function decryptField(value: string): string {
  if (!value || !value.startsWith(PREFIX)) return value;
  try {
    const parts = value.slice(PREFIX.length).split(':');
    if (parts.length !== 3) return value;
    const iv = Buffer.from(parts[0], 'base64');
    const tag = Buffer.from(parts[1], 'base64');
    const data = Buffer.from(parts[2], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return value;
  }
}

export function blindIndex(value: string): string {
  return crypto.createHmac('sha256', getKey()).update(value.trim()).digest('hex');
}

const PII_ENCRYPTED_FIELDS = ['Aadhaar_Number', 'PAN_Number'] as const;

export function encryptRecordPII(data: Record<string, any>): Record<string, any> {
  const next = { ...data };
  for (const field of PII_ENCRYPTED_FIELDS) {
    const val = next[field];
    if (typeof val === 'string' && val.trim() && !val.startsWith(PREFIX)) {
      const clean = val.trim();
      next[`_${field}_hash`] = blindIndex(clean);
      next[field] = encryptField(clean);
    }
  }
  return next;
}

export function decryptRecordPII(record: any): any {
  if (!record || !record.data) return record;
  const data = { ...record.data };
  for (const field of PII_ENCRYPTED_FIELDS) {
    if (typeof data[field] === 'string' && data[field].startsWith(PREFIX)) {
      data[field] = decryptField(data[field]);
    }
    delete data[`_${field}_hash`];
  }
  return { ...record, data };
}

// RFC 6238 TOTP (Base32 + HMAC-SHA1) with zero external dependencies
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(bytes = 20): string {
  const buf = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpCode(secret: string, counterOffset = 0, nowMs = Date.now()): string {
  const counter = Math.floor(nowMs / 30000) + counterOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, token: string, window = 1): boolean {
  const clean = String(token || '').trim();
  if (!/^\d{6}$/.test(clean) || !secret) return false;
  for (let offset = -window; offset <= window; offset++) {
    const expected = generateTotpCode(secret, offset);
    if (crypto.timingSafeEqual(Buffer.from(clean), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

export function buildOtpAuthUri(username: string, secret: string, issuer = 'Casebook'): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(username)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
