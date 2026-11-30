import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const CONSOLE_ROOT = path.resolve(import.meta.dirname, '..');
const WORKER_CONSOLE_ROUTES = path.resolve(CONSOLE_ROOT, '..', 'worker', 'src', 'routes', 'console.ts');
const WORKER_SOCIETY_ROUTES = path.resolve(CONSOLE_ROOT, '..', 'worker', 'src', 'routes', 'society.ts');
const WORKER_ARENA_ROUTES = path.resolve(CONSOLE_ROOT, '..', 'worker', 'src', 'routes', 'arena.ts');

test('console deployment config enforces noindex and security headers', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(CONSOLE_ROOT, 'vercel.json'), 'utf8'));
  const rootHeaderBlock = vercel.headers.find((h) => h.source === '/(.*)');
  assert.ok(rootHeaderBlock, 'Root header rules required');

  const headerMap = new Map(rootHeaderBlock.headers.map((h) => [h.key.toLowerCase(), h.value]));
  assert.ok(headerMap.get('x-robots-tag')?.includes('noindex'));
  assert.ok(headerMap.get('x-robots-tag')?.includes('nofollow'));
  assert.equal(headerMap.get('x-frame-options'), 'DENY');
  assert.equal(headerMap.get('x-content-type-options'), 'nosniff');

  const robotsSrc = fs.readFileSync(path.join(CONSOLE_ROOT, 'src', 'app', 'robots.ts'), 'utf8');
  assert.ok(robotsSrc.includes("disallow: '/'"));
});

test('console source contains zero hardcoded credentials, eval, or unsafe token URLs', () => {
  const srcDir = path.join(CONSOLE_ROOT, 'src');
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
  }
  walk(srcDir);
  assert.ok(files.length >= 12);

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(!/dangerouslySetInnerHTML/.test(content), `Found dangerouslySetInnerHTML in ${file}`);
    assert.ok(!/SUPABASE_SERVICE_ROLE_KEY|ACCESS_KEY_PEPPER|TURNSTILE_SECRET_KEY|RESEND_API_KEY/.test(content), `Found server secret reference in ${file}`);
    assert.ok(!/\?token=|\?auth=/.test(content), `Found query-string token usage in ${file}`);
    assert.ok(!/GoogleAuthProvider|signInWithPopup/.test(content), `Google OAuth must remain disabled in Console (${file})`);
  }
});

test('console UI API calls match implemented Worker endpoints', () => {
  const workerCode =
    fs.readFileSync(WORKER_CONSOLE_ROUTES, 'utf8') +
    fs.readFileSync(WORKER_SOCIETY_ROUTES, 'utf8') +
    fs.readFileSync(WORKER_ARENA_ROUTES, 'utf8');

  const requiredConsoleRoutes = [
    '/auth/bootstrap',
    '/auth/session',
    '/dashboard',
    '/society/enrollments',
    '/society/enrollments/:id',
    '/society/enrollments/:id/status',
    '/society/enrollments/:id/notify',
    '/society/assessments/:submissionId/review',
    '/society/documents/:docId/review',
    '/society/exams/attempts/:attemptId/override',
    '/society/keys/issue',
    '/society/keys/:keyId/revoke',
    '/society/certificates',
    '/society/certificates/issue',
    '/society/certificates/:id/revoke',
    '/society/certificates/:id/reissue',
    '/society/courses',
    '/society/cohorts',
    '/society/cohorts/:id',
    '/society/exams/:examId',
    '/society/exams/:examId/questions',
    '/society/announcements',
    '/arena/challenges',
    '/arena/challenges/:id',
    '/arena/submissions',
    '/arena/submissions/:id/moderate',
    '/arena/results',
    '/cms/overview',
    '/cms/settings/:key',
    '/cms/testimonials/:id',
    '/cms/statistics/:id',
    '/cms/faqs/:id',
    '/cms/inquiries',
    '/cms/inquiries/:id',
    '/cms/talent',
    '/cms/talent/:ref',
    '/exports/enrollments.csv',
    '/audit-logs',
    '/admins',
    '/admins/invite',
    '/admins/:userId',
  ];

  for (const route of requiredConsoleRoutes) {
    assert.ok(workerCode.includes(`'${route}'`), `Missing Worker endpoint ${route}`);
  }
});
