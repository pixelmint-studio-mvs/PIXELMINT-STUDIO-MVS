import { createMiddleware } from 'hono/factory';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { D1Database } from '@cloudflare/workers-types';
import { nowIso, randomId, sanitizeAuditMetadata } from '../lib/crypto.js';
import { HttpError, type AuthUser, type Env, type HonoAppEnv } from '../types.js';

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

export interface VerifiedFirebaseClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  mfaVerified: boolean;
  signInProvider?: string | undefined;
}

function isLocalNodeTestHookAllowed(env: Env): boolean {
  const inWorkerRuntime = typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
  if (inWorkerRuntime) return false;
  if (env.ENVIRONMENT === 'production') return false;
  return typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';
}

function parseTestToken(token: string): VerifiedFirebaseClaims | null {
  if (!token.startsWith('test-token:')) return null;
  const raw = token.slice('test-token:'.length);
  const parsed = JSON.parse(raw) as Partial<VerifiedFirebaseClaims>;
  if (!parsed.uid || !parsed.email) {
    throw new HttpError(401, 'INVALID_TEST_TOKEN', 'Invalid test auth token payload.');
  }
  return {
    uid: parsed.uid,
    email: parsed.email.trim().toLowerCase(),
    emailVerified: Boolean(parsed.emailVerified),
    fullName: (parsed.fullName ?? parsed.email.split('@')[0] ?? 'Member').trim(),
    mfaVerified: Boolean(parsed.mfaVerified),
    signInProvider: typeof parsed.signInProvider === 'string' ? parsed.signInProvider : undefined,
  };
}

export async function verifyFirebaseIdToken(token: string, env: Env): Promise<VerifiedFirebaseClaims> {
  if (isLocalNodeTestHookAllowed(env)) {
    const testClaims = parseTestToken(token);
    if (testClaims) return testClaims;
  }

  const emulatorHost = env.FIREBASE_AUTH_EMULATOR_HOST?.trim();
  if (emulatorHost && env.ENVIRONMENT !== 'production') {
    try {
      const lookupUrl = `http://${emulatorHost}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=local-emulator-key`;
      const res = await fetch(lookupUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      });
      if (!res.ok) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Invalid emulator authentication token.');
      }
      const data = (await res.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
        }>;
      };
      const u = data.users?.[0];
      if (!u?.localId || !u?.email) {
        throw new HttpError(401, 'INVALID_TOKEN_CLAIMS', 'Emulator token missing required claims.');
      }
      return {
        uid: u.localId,
        email: u.email.trim().toLowerCase(),
        emailVerified: Boolean(u.emailVerified),
        fullName: (u.displayName?.trim() || u.email.split('@')[0] || 'Member'),
        mfaVerified: false,
      };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(401, 'UNAUTHORIZED', 'Local Auth Emulator verification failed.');
    }
  }

  const projectId = env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) {
    throw new HttpError(500, 'AUTH_MISCONFIGURED', 'Firebase project ID is not configured.');
  }

  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      clockTolerance: 120,
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    const emailRaw = typeof payload.email === 'string' ? payload.email : '';
    const email = emailRaw.trim().toLowerCase();
    if (!uid || !email) {
      throw new HttpError(401, 'INVALID_TOKEN_CLAIMS', 'Token is missing required identity claims.');
    }
    const firebaseSection =
      payload.firebase && typeof payload.firebase === 'object'
        ? (payload.firebase as Record<string, unknown>)
        : {};
    const mfaVerified = typeof firebaseSection.sign_in_second_factor === 'string' &&
      firebaseSection.sign_in_second_factor.length > 0;
    const signInProvider = typeof firebaseSection.sign_in_provider === 'string'
      ? firebaseSection.sign_in_provider
      : undefined;
    const displayName =
      typeof payload.name === 'string' && payload.name.trim().length > 0
        ? payload.name.trim()
        : (email.split('@')[0] ?? 'Member');

    return {
      uid,
      email,
      emailVerified: payload.email_verified === true,
      fullName: displayName,
      mfaVerified,
      signInProvider,
    };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const detail =
      env.ENVIRONMENT !== 'production' && err instanceof Error
        ? ` (${(err as { code?: string }).code ?? err.name}: ${err.message})`
        : '';
    throw new HttpError(401, 'UNAUTHORIZED', `Invalid or expired authentication token.${detail}`);
  }
}

interface UserRow {
  id: string;
  auth_uid: string | null;
  email: string;
  email_verified: number;
  account_status: string;
}

/**
 * Resolves a verified Firebase principal to an internal `users` row.
 * Safely binds migrated legacy SQLite learner rows (`auth_uid IS NULL`) only
 * when `emailVerified === true` matches `users.email`.
 */
export async function resolveOrCreateAuthUser(
  db: D1Database,
  claims: VerifiedFirebaseClaims
): Promise<AuthUser> {
  const byUid = await db
    .prepare(
      `SELECT u.id, u.auth_uid, u.email, u.email_verified, u.account_status, p.full_name
       FROM users u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.auth_uid = ?`
    )
    .bind(claims.uid)
    .first<UserRow & { full_name: string | null }>();

  if (byUid) {
    if (byUid.account_status !== 'active') {
      throw new HttpError(403, 'ACCOUNT_INACTIVE', 'Account is suspended or archived.');
    }
    const ts = nowIso();
    if (claims.emailVerified && byUid.email_verified === 0) {
      await db
        .prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?')
        .bind(ts, byUid.id)
        .run();
    }
    return {
      userId: byUid.id,
      authUid: claims.uid,
      email: byUid.email,
      emailVerified: claims.emailVerified || byUid.email_verified === 1,
      mfaVerified: claims.mfaVerified,
      signInProvider: claims.signInProvider,
      fullName: byUid.full_name ?? claims.fullName,
    };
  }

  const byEmail = await db
    .prepare(
      `SELECT u.id, u.auth_uid, u.email, u.email_verified, u.account_status, p.full_name
       FROM users u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE LOWER(u.email) = ?`
    )
    .bind(claims.email)
    .first<UserRow & { full_name: string | null }>();

  if (byEmail) {
    if (byEmail.account_status !== 'active') {
      throw new HttpError(403, 'ACCOUNT_INACTIVE', 'Account is suspended or archived.');
    }
    if (byEmail.auth_uid !== null) {
      throw new HttpError(409, 'IDENTITY_CONFLICT', 'Email is already bound to another identity.');
    }
    if (!claims.emailVerified) {
      throw new HttpError(
        403,
        'EMAIL_VERIFICATION_REQUIRED',
        'Verify your email address before claiming your existing PixelMint record.'
      );
    }

    const ts = nowIso();
    const claimResult = await db
      .prepare(
        'UPDATE users SET auth_uid = ?, email_verified = 1, updated_at = ? WHERE id = ? AND auth_uid IS NULL'
      )
      .bind(claims.uid, ts, byEmail.id)
      .run();

    if ((claimResult.meta?.changes ?? 0) === 0) {
      throw new HttpError(409, 'CLAIM_RACE', 'Account was claimed concurrently; retry request.');
    }

    await db
      .prepare(
        `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
         VALUES (?, ?, 'student', 'user.legacy_claimed', 'user', ?, ?, ?)`
      )
      .bind(
        randomId(),
        byEmail.id,
        byEmail.id,
        sanitizeAuditMetadata({ authProvider: 'firebase' }),
        ts
      )
      .run();

    return {
      userId: byEmail.id,
      authUid: claims.uid,
      email: byEmail.email,
      emailVerified: true,
      mfaVerified: claims.mfaVerified,
      signInProvider: claims.signInProvider,
      fullName: byEmail.full_name ?? claims.fullName,
    };
  }

  const userId = randomId();
  const ts = nowIso();
  await db.batch([
    db
      .prepare(
        `INSERT INTO users (id, auth_provider, auth_uid, email, email_verified, account_status, created_at, updated_at)
         VALUES (?, 'firebase', ?, ?, ?, 'active', ?, ?)`
      )
      .bind(userId, claims.uid, claims.email, claims.emailVerified ? 1 : 0, ts, ts),
    db
      .prepare(
        `INSERT INTO user_profiles (user_id, full_name, consent_accepted, updated_at)
         VALUES (?, ?, 0, ?)`
      )
      .bind(userId, claims.fullName, ts),
  ]);

  return {
    userId,
    authUid: claims.uid,
    email: claims.email,
    emailVerified: claims.emailVerified,
    mfaVerified: claims.mfaVerified,
    signInProvider: claims.signInProvider,
    fullName: claims.fullName,
  };
}

function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match || !match[1]) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function requireAuth(options: { requireVerifiedEmail?: boolean } = {}) {
  return createMiddleware<HonoAppEnv>(async (c, next) => {
    const token = extractBearerToken(c.req.header('Authorization'));
    if (!token) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Authentication bearer token is required.');
    }
    const claims = await verifyFirebaseIdToken(token, c.env);
    if (options.requireVerifiedEmail && !claims.emailVerified) {
      throw new HttpError(403, 'EMAIL_NOT_VERIFIED', 'Verified email address is required.');
    }
    const authUser = await resolveOrCreateAuthUser(c.env.DB, claims);
    c.set('authUser', authUser);
    await next();
  });
}

export function optionalAuth() {
  return createMiddleware<HonoAppEnv>(async (c, next) => {
    const token = extractBearerToken(c.req.header('Authorization'));
    if (token) {
      const claims = await verifyFirebaseIdToken(token, c.env);
      const authUser = await resolveOrCreateAuthUser(c.env.DB, claims);
      c.set('authUser', authUser);
    }
    await next();
  });
}
