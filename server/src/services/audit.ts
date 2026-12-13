import crypto from 'node:crypto';
import { AuditLog } from '../models/index.js';

export interface AuditInput {
  userId?: unknown;
  username?: string;
  role?: string;
  action: string;
  module?: string;
  recordId?: string;
  details?: unknown;
  ipAddress?: string;
}

export function canonicalAuditPayload(doc: {
  userId?: unknown;
  username?: string | null;
  role?: string | null;
  action: string;
  module?: string | null;
  recordId?: string | null;
  details?: unknown;
  ipAddress?: string | null;
  previousHash: string;
  timestamp: Date | string;
}): string {
  return JSON.stringify({
    userId: doc.userId ? String(doc.userId) : null,
    username: doc.username ?? null,
    role: doc.role ?? null,
    action: doc.action,
    module: doc.module ?? null,
    recordId: doc.recordId ?? null,
    details: doc.details ?? null,
    ipAddress: doc.ipAddress ?? null,
    previousHash: doc.previousHash,
    timestamp:
      doc.timestamp instanceof Date
        ? doc.timestamp.toISOString()
        : new Date(doc.timestamp).toISOString(),
  });
}

export function computeAuditHash(doc: Parameters<typeof canonicalAuditPayload>[0]): string {
  return crypto.createHash('sha256').update(canonicalAuditPayload(doc)).digest('hex');
}

let tail: Promise<unknown> = Promise.resolve();

export async function audit(event: AuditInput) {
  const run = async () => {
    const last = await AuditLog.findOne().sort({ timestamp: -1, _id: -1 }).select('hash').lean();
    const previousHash = (last as any)?.hash || 'GENESIS';
    const timestamp = new Date();
    const hash = computeAuditHash({
      userId: event.userId,
      username: event.username,
      role: event.role,
      action: event.action,
      module: event.module,
      recordId: event.recordId,
      details: event.details,
      ipAddress: event.ipAddress,
      previousHash,
      timestamp,
    });
    await AuditLog.create({
      userId: event.userId,
      username: event.username,
      role: event.role,
      action: event.action,
      module: event.module,
      recordId: event.recordId,
      details: event.details,
      ipAddress: event.ipAddress,
      previousHash,
      hash,
      timestamp,
    });
  };
  tail = tail.then(run, run);
  await tail;
}
