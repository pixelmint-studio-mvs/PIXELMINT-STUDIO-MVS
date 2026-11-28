const TEXT_ENCODER = new TextEncoder();

export function nowIso(): string {
  return new Date().toISOString();
}

export function randomId(): string {
  return crypto.randomUUID();
}

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const val = bytes[i];
    if (val !== undefined) {
      binary += String.fromCharCode(val);
    }
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const data = typeof input === 'string' ? TEXT_ENCODER.encode(input) : input;
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return toHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, input: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    TEXT_ENCODER.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, TEXT_ENCODER.encode(input));
  return toHex(new Uint8Array(sig));
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateReferenceCode(prefix: string): string {
  const year = new Date().getUTCFullYear();
  const suffix = toHex(randomBytes(4)).toUpperCase();
  return `${prefix}-${year}-${suffix}`;
}

const HANDLE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Generates an unambiguous, non-sequential handle for Society (`stu-xxxxx@pms`)
 * or Arena (`arena-xxxxx@pms`). Handles identify participants cleanly without exposing PII.
 */
export function generateMemberHandle(kind: 'society' | 'arena'): string {
  const bytes = randomBytes(5);
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    const b = bytes[i] ?? 0;
    code += HANDLE_ALPHABET[b % HANDLE_ALPHABET.length];
  }
  const prefix = kind === 'society' ? 'stu' : 'arena';
  return `${prefix}-${code}@pms`;
}

const SENSITIVE_AUDIT_KEYS =
  /pass|secret|pepper|token|auth|cookie|signature|pem|envelope|password|plaintext|rawkey|fullkey/i;

const SAFE_AUDIT_KEYS = new Set([
  'keyPrefix',
  'keyAlgorithm',
  'certificateNumber',
  'keyStatus',
  'authProvider',
]);

/** Strip any sensitive keys or raw tokens before persisting operational audit metadata. */
export function sanitizeAuditMetadata(input: Record<string, unknown>): string {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (!SAFE_AUDIT_KEYS.has(k) && SENSITIVE_AUDIT_KEYS.test(k)) {
      continue;
    }
    if (typeof v === 'string' && v.length > 400) {
      cleaned[k] = `${v.slice(0, 397)}...`;
    } else if (v !== undefined) {
      cleaned[k] = v;
    }
  }
  return JSON.stringify(cleaned);
}
