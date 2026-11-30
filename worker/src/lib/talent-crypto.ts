import { toBase64Url } from './crypto.js';
import { HttpError, type Env } from '../types.js';

export interface SealedTalentEnvelope {
  v: 1;
  alg: 'RSA-OAEP-256/A256GCM';
  kid: string;
  ek: string;
  iv: string;
  ct: string;
}

export interface DecryptedTalentPayload {
  roleId?: string;
  roleTitle: string;
  name: string;
  email: string;
  portfolioUrl: string;
  note?: string;
  submittedAt?: string;
}

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

function fromBase64Url(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function parsePrivateJwk(env: Env): JsonWebKey & { kid?: string } {
  const raw = env.TALENT_INBOX_PRIVATE_KEY?.trim();
  if (!raw) {
    throw new HttpError(
      503,
      'TALENT_ENCRYPTION_UNCONFIGURED',
      'Encrypted talent inbox key is not configured on this server.'
    );
  }
  try {
    const parsed = JSON.parse(raw) as JsonWebKey & { kid?: string };
    if (parsed.kty !== 'RSA' || !parsed.n || !parsed.e || !parsed.d) {
      throw new Error('Invalid RSA private JWK');
    }
    return parsed;
  } catch {
    throw new HttpError(500, 'TALENT_KEY_INVALID', 'Configured talent decryption key is invalid.');
  }
}

export async function getTalentPublicKeyBundle(env: Env): Promise<{
  alg: 'RSA-OAEP-256/A256GCM';
  kid: string;
  publicJwk: { kty: string; n: string; e: string; alg: string; ext: boolean; key_ops: string[] };
}> {
  const jwk = parsePrivateJwk(env);
  if (!jwk.n || !jwk.e) {
    throw new HttpError(500, 'TALENT_KEY_INVALID', 'Missing public modulus/exponent.');
  }
  return {
    alg: 'RSA-OAEP-256/A256GCM',
    kid: jwk.kid?.trim() || 'pm-talent-v1',
    publicJwk: {
      kty: jwk.kty ?? 'RSA',
      n: jwk.n,
      e: jwk.e,
      alg: 'RSA-OAEP-256',
      ext: true,
      key_ops: ['encrypt'],
    },
  };
}

/** Strict format validator ensuring stored envelope is an encrypted hybrid ciphertext object. */
export function parseSealedTalentEnvelope(raw: string): SealedTalentEnvelope | null {
  try {
    const parsed = JSON.parse(raw) as Partial<SealedTalentEnvelope> & Record<string, unknown>;
    if (
      parsed.v !== 1 ||
      parsed.alg !== 'RSA-OAEP-256/A256GCM' ||
      typeof parsed.kid !== 'string' ||
      !parsed.kid.trim() ||
      typeof parsed.ek !== 'string' ||
      parsed.ek.length < 20 ||
      typeof parsed.iv !== 'string' ||
      parsed.iv.length < 12 ||
      typeof parsed.ct !== 'string' ||
      parsed.ct.length < 16
    ) {
      return null;
    }
    // Reject any accidental plaintext attributes co-located inside envelope JSON
    for (const forbidden of ['name', 'email', 'portfolio', 'portfolioUrl', 'note', 'message']) {
      if (forbidden in parsed) return null;
    }
    return {
      v: 1,
      alg: 'RSA-OAEP-256/A256GCM',
      kid: parsed.kid,
      ek: parsed.ek,
      iv: parsed.iv,
      ct: parsed.ct,
    };
  } catch {
    return null;
  }
}

export function classifyTalentEnvelope(raw: string): 'sealed_v1' | 'legacy_plaintext' {
  return parseSealedTalentEnvelope(raw) ? 'sealed_v1' : 'legacy_plaintext';
}

export async function decryptTalentEnvelope(
  env: Env,
  rawEnvelope: string
): Promise<DecryptedTalentPayload> {
  const sealed = parseSealedTalentEnvelope(rawEnvelope);
  if (!sealed) {
    throw new HttpError(
      409,
      'LEGACY_PLAINTEXT_RECORD',
      'This historical application is unencrypted legacy data pending approved migration rather than a sealed envelope.'
    );
  }
  const privJwk = parsePrivateJwk(env);
  try {
    const rsaKey = await crypto.subtle.importKey(
      'jwk',
      privJwk,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['decrypt']
    );
    const cekBytes = await crypto.subtle.decrypt(
      { name: 'RSA-OAEP' },
      rsaKey,
      toArrayBuffer(fromBase64Url(sealed.ek))
    );
    const aesKey = await crypto.subtle.importKey(
      'raw',
      cekBytes,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );
    const plainBytes = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(fromBase64Url(sealed.iv)) },
      aesKey,
      toArrayBuffer(fromBase64Url(sealed.ct))
    );
    return JSON.parse(TEXT_DECODER.decode(plainBytes)) as DecryptedTalentPayload;
  } catch {
    throw new HttpError(400, 'DECRYPTION_FAILED', 'Unable to decrypt sealed talent envelope with active key.');
  }
}

export async function sealTalentPayloadWithPublicJwk(
  publicJwk: JsonWebKey,
  kid: string,
  payload: DecryptedTalentPayload
): Promise<string> {
  const rsaKey = await crypto.subtle.importKey(
    'jwk',
    publicJwk,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );
  const aesKey = (await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt']
  )) as CryptoKey;
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ctBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    toArrayBuffer(TEXT_ENCODER.encode(JSON.stringify(payload)))
  );
  const rawCek = (await crypto.subtle.exportKey('raw', aesKey)) as ArrayBuffer;
  const ekBuf = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, rsaKey, rawCek);
  const envelope: SealedTalentEnvelope = {
    v: 1,
    alg: 'RSA-OAEP-256/A256GCM',
    kid,
    ek: toBase64Url(new Uint8Array(ekBuf)),
    iv: toBase64Url(iv),
    ct: toBase64Url(new Uint8Array(ctBuf)),
  };
  return JSON.stringify(envelope);
}
