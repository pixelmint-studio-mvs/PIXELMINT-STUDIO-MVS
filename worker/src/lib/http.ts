import type { Context } from 'hono';
import { HttpError, type HonoAppEnv } from '../types.js';

export async function parseJsonBody<T extends Record<string, unknown>>(c: Context<HonoAppEnv>): Promise<T> {
  try {
    const raw = await c.req.json<unknown>();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new HttpError(400, 'INVALID_JSON', 'Request body must be a JSON object.');
    }
    return raw as T;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'INVALID_JSON', 'Malformed JSON request body.');
  }
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function requireString(value: unknown, fieldName: string, maxLength = 500): string {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'VALIDATION_ERROR', `${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new HttpError(400, 'VALIDATION_ERROR', `${fieldName} is required.`);
  }
  if (trimmed.length > maxLength) {
    throw new HttpError(400, 'VALIDATION_ERROR', `${fieldName} exceeds maximum length of ${maxLength}.`);
  }
  return trimmed;
}

export function optionalString(value: unknown, maxLength = 2000): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Expected text value.');
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw new HttpError(400, 'VALIDATION_ERROR', `Field exceeds maximum length of ${maxLength}.`);
  }
  return trimmed;
}

export function safeEmail(value: unknown, fieldName = 'email'): string {
  const email = requireString(value, fieldName, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Enter a valid email address.');
  }
  return email;
}

export function sanitizeSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Prevents CSV spreadsheet formula execution by neutralizing leading formula characters.
 */
export function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}
