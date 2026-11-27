import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import {
  constantTimeEqual,
  hmacSha256Hex,
  nowIso,
  randomBytes,
  randomId,
  sanitizeAuditMetadata,
  sha256Hex,
  toBase64Url,
} from '../lib/crypto.js';
import { HttpError, type Env } from '../types.js';

export function resolveAccessKeyPepper(env: Env): string {
  const configured = env.ACCESS_KEY_PEPPER?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  const inWorkerRuntime = typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
  if (!inWorkerRuntime && env.ENVIRONMENT !== 'production' && typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') {
    return 'test-only-access-key-pepper-0123456789abcdef';
  }
  throw new HttpError(500, 'SERVER_CONFIG_ERROR', 'ACCESS_KEY_PEPPER is not configured.');
}

export function maskAccessKey(keyPrefix: string): string {
  return `${keyPrefix}••••••••`;
}

export interface GeneratedAccessKey {
  keyId: string;
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
}

/**
 * Creates a 32-byte CSPRNG student key with a 4-character readable non-secret suffix prefix.
 * Only `keyHash` (`HMAC-SHA256(pepper, rawKey)`) and `keyPrefix` (`PMS-STU-XXXX`) are persisted.
 */
export async function createAccessKeyMaterial(env: Env): Promise<GeneratedAccessKey> {
  const pepper = resolveAccessKeyPepper(env);
  const randomRaw = randomBytes(32);
  const encoded = toBase64Url(randomRaw);
  const alnumPrefix = encoded.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4).padEnd(4, 'X');
  const keyPrefix = `PMS-STU-${alnumPrefix}`;
  const rawKey = `${keyPrefix}-${encoded}`;
  const keyHash = await hmacSha256Hex(pepper, rawKey);
  return {
    keyId: randomId(),
    rawKey,
    keyPrefix,
    keyHash,
  };
}

export function buildIssueAccessKeyStatements(
  db: D1Database,
  params: {
    material: GeneratedAccessKey;
    userId: string;
    enrollmentId: string;
    actorUserId: string;
    actorRole: string;
    reason: string;
    expiresAt?: string | null;
    notifyTitle?: string;
    notifyBody?: string;
  }
): D1PreparedStatement[] {
  const ts = nowIso();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE student_access_keys
         SET status = 'revoked', revoked_by = ?, revoked_at = ?, revoke_reason = ?
         WHERE enrollment_id = ? AND status = 'active'`
      )
      .bind(params.actorUserId, ts, params.reason, params.enrollmentId),
    db
      .prepare(
        `INSERT INTO student_access_keys
         (id, user_id, enrollment_id, key_prefix, key_hash, key_algorithm, status, issued_by, issued_at, expires_at)
         VALUES (?, ?, ?, ?, ?, 'hmac-sha256', 'active', ?, ?, ?)`
      )
      .bind(
        params.material.keyId,
        params.userId,
        params.enrollmentId,
        params.material.keyPrefix,
        params.material.keyHash,
        params.actorUserId,
        ts,
        params.expiresAt ?? null
      ),
    db
      .prepare(
        `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
         VALUES (?, ?, ?, 'key.issue', 'enrollment', ?, ?, ?)`
      )
      .bind(
        randomId(),
        params.actorUserId,
        params.actorRole,
        params.enrollmentId,
        sanitizeAuditMetadata({
          keyId: params.material.keyId,
          keyPrefix: params.material.keyPrefix,
          reason: params.reason,
        }),
        ts
      ),
  ];

  if (params.notifyTitle && params.notifyBody) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO student_notifications
           (id, user_id, category, title, body, link_path, email_status, created_at)
           VALUES (?, ?, 'access_key', ?, ?, '/society/', 'in_app_only', ?)`
        )
        .bind(randomId(), params.userId, params.notifyTitle, params.notifyBody, ts)
    );
  }

  return stmts;
}

export async function verifyEnrollmentAccessKey(
  env: Env,
  db: D1Database,
  userId: string,
  enrollmentId: string,
  candidateRawKey: string
): Promise<{ valid: boolean; keyId?: string; keyPrefix?: string; legacy?: boolean }> {
  const trimmed = candidateRawKey.trim();
  if (!trimmed) return { valid: false };

  const activeKeys = await db
    .prepare(
      `SELECT id, key_prefix, key_hash, key_algorithm, expires_at
       FROM student_access_keys
       WHERE user_id = ? AND enrollment_id = ? AND status = 'active'`
    )
    .bind(userId, enrollmentId)
    .all<{
      id: string;
      key_prefix: string;
      key_hash: string;
      key_algorithm: 'hmac-sha256' | 'legacy-sha256';
      expires_at: string | null;
    }>();

  const pepper = resolveAccessKeyPepper(env);
  const nowMs = Date.now();

  for (const row of activeKeys.results ?? []) {
    if (row.expires_at && Date.parse(row.expires_at) < nowMs) {
      continue;
    }
    const candidateDigest =
      row.key_algorithm === 'legacy-sha256'
        ? await sha256Hex(trimmed)
        : await hmacSha256Hex(pepper, trimmed);

    if (constantTimeEqual(candidateDigest, row.key_hash)) {
      return {
        valid: true,
        keyId: row.id,
        keyPrefix: row.key_prefix,
        legacy: row.key_algorithm === 'legacy-sha256',
      };
    }
  }

  return { valid: false };
}
