import { randomId } from '../lib/crypto.js';
import { HttpError, type Env, type MemoryStoredObject } from '../types.js';

export interface StoredObjectData {
  bytes: Uint8Array;
  contentType: string;
}

export interface StorageAdapter {
  putObject(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  getObject(key: string): Promise<StoredObjectData | null>;
  deleteObject(key: string): Promise<void>;
}

const DEFAULT_MEMORY_BUCKET = new Map<string, MemoryStoredObject>();

function sanitizePathPart(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!cleaned) {
    throw new HttpError(400, 'INVALID_OBJECT_SCOPE', 'Invalid upload scope identifier.');
  }
  return cleaned;
}

/**
 * Always produces a server-owned UUID object key. User filenames are never part of storage paths.
 */
export function buildServerObjectKey(area: 'society-docs' | 'arena-private' | 'arena-public' | 'lessons', scopeId: string, ext: string): string {
  const safeScope = sanitizePathPart(scopeId);
  const safeExt = sanitizePathPart(ext).toLowerCase();
  return `${area}/${safeScope}/${randomId()}.${safeExt}`;
}

export function assertSafeObjectKey(objectKey: string): void {
  if (!objectKey || objectKey.includes('..') || objectKey.startsWith('/') || !/^[a-z0-9_-]+\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(objectKey)) {
    throw new HttpError(400, 'INVALID_OBJECT_KEY', 'Object key failed safety validation.');
  }
}

export function createStorageAdapter(
  env: Env,
  memoryStore?: Map<string, MemoryStoredObject>
): StorageAdapter {
  const provider = (env.STORAGE_PROVIDER ?? (env.STORAGE ? 'r2' : 'memory')).toLowerCase();

  if (provider === 'r2') {
    const bucket = env.STORAGE;
    if (!bucket) {
      throw new HttpError(503, 'STORAGE_UNCONFIGURED', 'Cloudflare R2 STORAGE binding is not configured.');
    }
    return {
      async putObject(key, bytes, contentType) {
        assertSafeObjectKey(key);
        await bucket.put(key, bytes, { httpMetadata: { contentType } });
      },
      async getObject(key) {
        assertSafeObjectKey(key);
        const obj = await bucket.get(key);
        if (!obj) return null;
        const buf = await obj.arrayBuffer();
        return {
          bytes: new Uint8Array(buf),
          contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
        };
      },
      async deleteObject(key) {
        assertSafeObjectKey(key);
        await bucket.delete(key);
      },
    };
  }

  if (provider === 'supabase') {
    const baseUrl = env.SUPABASE_URL?.replace(/\/$/, '');
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const bucket = env.SUPABASE_BUCKET?.trim() || 'pixelmint-private';
    if (!baseUrl || !serviceKey) {
      throw new HttpError(
        503,
        'STORAGE_UNCONFIGURED',
        'Supabase storage URL or service role key is not configured.'
      );
    }
    return {
      async putObject(key, bytes, contentType) {
        assertSafeObjectKey(key);
        const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        const res = await fetch(`${baseUrl}/storage/v1/object/${bucket}/${key}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
            'Content-Type': contentType,
            'x-upsert': 'true',
          },
          body,
        });
        if (!res.ok) {
          throw new HttpError(502, 'STORAGE_UPLOAD_FAILED', 'Failed to persist uploaded asset.');
        }
      },
      async getObject(key) {
        assertSafeObjectKey(key);
        const res = await fetch(`${baseUrl}/storage/v1/object/${bucket}/${key}`, {
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
          },
        });
        if (res.status === 404) return null;
        if (!res.ok) {
          throw new HttpError(502, 'STORAGE_READ_FAILED', 'Failed to fetch stored asset.');
        }
        const buf = await res.arrayBuffer();
        return {
          bytes: new Uint8Array(buf),
          contentType: res.headers.get('content-type') ?? 'application/octet-stream',
        };
      },
      async deleteObject(key) {
        assertSafeObjectKey(key);
        await fetch(`${baseUrl}/storage/v1/object/${bucket}/${key}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
          },
        });
      },
    };
  }

  const mem = memoryStore ?? DEFAULT_MEMORY_BUCKET;
  return {
    async putObject(key, bytes, contentType) {
      assertSafeObjectKey(key);
      mem.set(key, { bytes: new Uint8Array(bytes), contentType });
    },
    async getObject(key) {
      assertSafeObjectKey(key);
      const found = mem.get(key);
      if (!found) return null;
      return { bytes: new Uint8Array(found.bytes), contentType: found.contentType };
    },
    async deleteObject(key) {
      assertSafeObjectKey(key);
      mem.delete(key);
    },
  };
}
