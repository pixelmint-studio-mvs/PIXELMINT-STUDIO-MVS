import type { D1Database } from '@cloudflare/workers-types';
import { generateMemberHandle } from './crypto.js';

/**
 * Generates a unique member handle (`stu-xxxxx@pms` or `arena-xxxxx@pms`),
 * retrying up to 10 times on collision against D1's unique index.
 */
export async function assignUniqueMemberHandle(
  db: D1Database,
  kind: 'society' | 'arena'
): Promise<string> {
  const query =
    kind === 'society'
      ? 'SELECT 1 AS found FROM enrollments WHERE student_handle = ? LIMIT 1'
      : 'SELECT 1 AS found FROM arena_registrations WHERE arena_handle = ? LIMIT 1';

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generateMemberHandle(kind);
    const hit = await db.prepare(query).bind(candidate).first<{ found: number }>();
    if (!hit) {
      return candidate;
    }
  }
  return generateMemberHandle(kind);
}
