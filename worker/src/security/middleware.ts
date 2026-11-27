import { createMiddleware } from 'hono/factory';
import { HttpError, type Env, type HonoAppEnv } from '../types.js';

const RATE_BUCKETS = new Map<string, number[]>();

export function resetRateLimitsForTests(): void {
  RATE_BUCKETS.clear();
}

export function enforceRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): void {
  const now = Date.now();
  const windowStart = now - windowMs;
  const prev = RATE_BUCKETS.get(bucketKey) ?? [];
  const active = prev.filter((ts) => ts > windowStart);
  if (active.length >= maxRequests) {
    throw new HttpError(429, 'RATE_LIMITED', 'Too many requests. Please wait a moment and try again.');
  }
  active.push(now);
  RATE_BUCKETS.set(bucketKey, active);
}

export function rateLimitMiddleware(scope: string, maxRequests: number, windowMs: number) {
  return createMiddleware<HonoAppEnv>(async (c, next) => {
    const ip =
      c.req.header('CF-Connecting-IP') ??
      c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ??
      'local';
    enforceRateLimit(`${scope}:${ip}`, maxRequests, windowMs);
    await next();
  });
}

export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return ['http://localhost:3000', 'http://localhost:3001'];
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
}

export function strictCors() {
  return createMiddleware<HonoAppEnv>(async (c, next) => {
    const allowed = parseAllowedOrigins(c.env.ALLOWED_ORIGINS);
    const origin = c.req.header('Origin');
    const originAllowed = origin ? allowed.includes(origin) : false;

    c.header('Vary', 'Origin');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');

    if (originAllowed && origin) {
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      c.header('Access-Control-Max-Age', '86400');
    }

    if (c.req.method === 'OPTIONS') {
      if (origin && !originAllowed) {
        return c.json({ error: { code: 'CORS_FORBIDDEN', message: 'Origin not allowed.' } }, 403);
      }
      return c.body(null, 204);
    }

    if (origin && !originAllowed && c.env.ENVIRONMENT === 'production') {
      throw new HttpError(403, 'CORS_FORBIDDEN', 'Origin not allowed.');
    }

    await next();
  });
}

export async function verifyTurnstileIfConfigured(
  env: Env,
  token: string | undefined,
  remoteIp?: string
): Promise<void> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || env.SKIP_TURNSTILE_IN_TEST === 'true') {
    return;
  }
  if (!token || token.trim().length < 10) {
    throw new HttpError(400, 'TURNSTILE_REQUIRED', 'Human verification challenge is required.');
  }

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token.trim());
  if (remoteIp) form.set('remoteip', remoteIp);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    throw new HttpError(502, 'TURNSTILE_UPSTREAM', 'Verification service temporarily unavailable.');
  }
  const outcome = (await res.json()) as { success?: boolean };
  if (!outcome.success) {
    throw new HttpError(403, 'TURNSTILE_FAILED', 'Human verification failed. Please retry.');
  }
}

export type AllowedUploadKind = 'png' | 'jpeg' | 'webp' | 'pdf';

export interface ValidatedFile {
  kind: AllowedUploadKind;
  mimeType: string;
  extension: string;
  sizeBytes: number;
}

function startsWithBytes(bytes: Uint8Array, prefix: readonly number[]): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

function detectMagicType(bytes: Uint8Array): { kind: AllowedUploadKind; mimeType: string; ext: string } | null {
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { kind: 'png', mimeType: 'image/png', ext: 'png' };
  }
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return { kind: 'jpeg', mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (
    bytes.length >= 12 &&
    startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { kind: 'webp', mimeType: 'image/webp', ext: 'webp' };
  }
  if (startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { kind: 'pdf', mimeType: 'application/pdf', ext: 'pdf' };
  }
  return null;
}

export function validateUploadedFile(
  bytes: Uint8Array,
  declaredMime: string | undefined,
  allowedKinds: readonly AllowedUploadKind[],
  maxBytes: number
): ValidatedFile {
  if (bytes.byteLength === 0) {
    throw new HttpError(400, 'EMPTY_FILE', 'Uploaded file is empty.');
  }
  if (bytes.byteLength > maxBytes) {
    throw new HttpError(
      413,
      'FILE_TOO_LARGE',
      `Uploaded file exceeds the ${(maxBytes / (1024 * 1024)).toFixed(0)} MB limit.`
    );
  }
  const detected = detectMagicType(bytes);
  if (!detected || !allowedKinds.includes(detected.kind)) {
    throw new HttpError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'File signature does not match an allowed format.'
    );
  }
  const normalizedDeclared = (declaredMime ?? '').toLowerCase().split(';')[0]?.trim();
  if (normalizedDeclared && normalizedDeclared !== detected.mimeType) {
    const jpegAlias = detected.kind === 'jpeg' && normalizedDeclared === 'image/jpg';
    if (!jpegAlias) {
      throw new HttpError(
        415,
        'MIME_SIGNATURE_MISMATCH',
        'Declared file MIME type does not match binary file signature.'
      );
    }
  }
  return {
    kind: detected.kind,
    mimeType: detected.mimeType,
    extension: detected.ext,
    sizeBytes: bytes.byteLength,
  };
}
