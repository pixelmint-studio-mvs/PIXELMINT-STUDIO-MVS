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

const D1_CHUNK_BYTES = 768 * 1024;

function normalizeD1ObjectKey(key: string): string {
  const trimmed = key.trim();
  if (
    !trimmed ||
    trimmed.length > 512 ||
    trimmed.startsWith('/') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('\0')
  ) {
    throw new HttpError(400, 'INVALID_OBJECT_KEY', 'Invalid object storage key.');
  }
  return trimmed;
}

function toUint8Array(raw: unknown): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (Array.isArray(raw)) {
    return Uint8Array.from(raw as number[]);
  }
  throw new HttpError(500, 'STORAGE_CORRUPT', 'Unexpected binary chunk type in D1 storage.');
}

function createD1StorageAdapter(db: Env['DB']): StorageAdapter {
  return {
    async putObject(key, bytes, contentType) {
      const safeKey = normalizeD1ObjectKey(key);
      const chunks: Uint8Array[] = [];
      for (let offset = 0; offset < bytes.byteLength; offset += D1_CHUNK_BYTES) {
        chunks.push(bytes.slice(offset, offset + D1_CHUNK_BYTES));
      }
      const now = new Date().toISOString();
      await db.batch([
        db
          .prepare(
            `INSERT INTO stored_objects (object_key, content_type, size_bytes, chunk_count, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(object_key) DO UPDATE SET
               content_type = excluded.content_type,
               size_bytes = excluded.size_bytes,
               chunk_count = excluded.chunk_count,
               updated_at = excluded.updated_at`
          )
          .bind(safeKey, contentType, bytes.byteLength, chunks.length, now, now),
        db.prepare('DELETE FROM stored_object_chunks WHERE object_key = ?').bind(safeKey),
        ...chunks.map((chunk, chunkIndex) =>
          db
            .prepare('INSERT INTO stored_object_chunks (object_key, chunk_index, data) VALUES (?, ?, ?)')
            .bind(safeKey, chunkIndex, chunk)
        ),
      ]);
    },

    async getObject(key) {
      const safeKey = normalizeD1ObjectKey(key);
      const meta = await db
        .prepare('SELECT content_type, size_bytes, chunk_count FROM stored_objects WHERE object_key = ?')
        .bind(safeKey)
        .first<{ content_type: string; size_bytes: number; chunk_count: number }>();
      if (!meta) return null;
      if (meta.chunk_count === 0) {
        return { bytes: new Uint8Array(0), contentType: meta.content_type };
      }

      const rows = await db
        .prepare('SELECT chunk_index, data FROM stored_object_chunks WHERE object_key = ? ORDER BY chunk_index ASC')
        .bind(safeKey)
        .all<{ chunk_index: number; data: unknown }>();
      const chunkResults = rows.results ?? [];
      if (chunkResults.length !== meta.chunk_count) {
        throw new HttpError(500, 'STORAGE_CORRUPT', 'Stored object chunks are incomplete.');
      }

      const assembled = new Uint8Array(meta.size_bytes);
      let offset = 0;
      for (const row of chunkResults) {
        const part = toUint8Array(row.data);
        if (offset + part.byteLength > assembled.byteLength) {
          throw new HttpError(500, 'STORAGE_CORRUPT', 'Stored object size mismatch.');
        }
        assembled.set(part, offset);
        offset += part.byteLength;
      }
      if (offset !== meta.size_bytes) {
        throw new HttpError(500, 'STORAGE_CORRUPT', 'Stored object byte length mismatch.');
      }
      return { bytes: assembled, contentType: meta.content_type };
    },

    async deleteObject(key) {
      const safeKey = normalizeD1ObjectKey(key);
      await db.batch([
        db.prepare('DELETE FROM stored_object_chunks WHERE object_key = ?').bind(safeKey),
        db.prepare('DELETE FROM stored_objects WHERE object_key = ?').bind(safeKey),
      ]);
    },
  };
}

export function createStorageAdapter(
  env: Env,
  memoryStore?: Map<string, MemoryStoredObject>
): StorageAdapter {
  const provider = (env.STORAGE_PROVIDER ?? (env.STORAGE ? 'r2' : 'memory')).toLowerCase();

  if (provider === 'd1') {
    return createD1StorageAdapter(env.DB);
  }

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
