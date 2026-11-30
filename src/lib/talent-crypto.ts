export interface SealedTalentEnvelope {
  v: 1;
  alg: 'RSA-OAEP-256/A256GCM';
  kid: string;
  ek: string;
  iv: string;
  ct: string;
}

export interface TalentApplicationPlainPayload {
  roleId: string;
  roleTitle: string;
  name: string;
  email: string;
  portfolioUrl: string;
  note: string;
  submittedAt: string;
}

export interface TalentPublicKeyResponse {
  ok: boolean;
  alg: 'RSA-OAEP-256/A256GCM';
  kid: string;
  publicJwk: JsonWebKey;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Encrypts sensitive talent-application fields in the browser before transmission
 * using hybrid RSA-OAEP-256 key wrapping + AES-256-GCM authenticated encryption.
 */
export async function sealTalentApplication(
  communityApiBase: string,
  payload: TalentApplicationPlainPayload
): Promise<{ envelope: string; kid: string }> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Browser WebCrypto encryption is required before sending your application.');
  }

  const keyRes = await fetch(`${communityApiBase}/public/talent/key`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!keyRes.ok) {
    throw new Error('Unable to load the studio public encryption key right now. Please retry.');
  }

  const bundle = (await keyRes.json()) as TalentPublicKeyResponse;
  if (!bundle?.publicJwk || !bundle?.kid) {
    throw new Error('Studio encryption key bundle was incomplete.');
  }

  const rsaKey = await window.crypto.subtle.importKey(
    'jwk',
    bundle.publicJwk,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );

  const aesKey = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt']
  );

  const iv = new Uint8Array(12);
  window.crypto.getRandomValues(iv);

  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const ctBuf = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);
  const rawCek = await window.crypto.subtle.exportKey('raw', aesKey);
  const ekBuf = await window.crypto.subtle.encrypt({ name: 'RSA-OAEP' }, rsaKey, rawCek);

  const envelope: SealedTalentEnvelope = {
    v: 1,
    alg: 'RSA-OAEP-256/A256GCM',
    kid: bundle.kid,
    ek: toBase64Url(new Uint8Array(ekBuf)),
    iv: toBase64Url(iv),
    ct: toBase64Url(new Uint8Array(ctBuf)),
  };

  return { envelope: JSON.stringify(envelope), kid: bundle.kid };
}
