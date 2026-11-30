import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const SITE_ROOT = path.resolve(import.meta.dirname, '..');
const WORKER_ROUTES_DIR = path.join(SITE_ROOT, 'worker', 'src', 'routes');

test('website Worker API calls match implemented Cloudflare Worker routes cleanly', () => {
  const workerBundle = ['public.ts', 'society.ts', 'arena.ts', 'console.ts']
    .map((f) => fs.readFileSync(path.join(WORKER_ROUTES_DIR, f), 'utf8'))
    .join('\n');

  const requiredRoutes = [
    '/public/society/courses',
    '/public/society/verify',
    '/public/arena/challenges',
    '/public/arena/gallery',
    '/public/arena/results',
    '/public/contact',
    '/public/talent/key',
    '/public/talent',
    '/me',
    '/applications',
    '/applications/:enrollmentId/documents',
    '/keys/verify',
    '/keys/recover',
    '/exam/start',
    '/exam/save',
    '/exam/finish',
    '/portal/:enrollmentId',
    '/portal/:enrollmentId/progress',
    '/portal/:enrollmentId/assessments/:assessmentId',
    '/notifications/:id/read',
    '/certificates/:certId/pdf',
    '/register',
    '/submit',
  ];

  for (const route of requiredRoutes) {
    assert.ok(workerBundle.includes(`'${route}'`), `Missing Worker endpoint for website flow: ${route}`);
  }
});

test('public website components do not embed server secrets or legacy unauthenticated admin forms in Worker mode', () => {
  const clientFiles = [
    path.join(SITE_ROOT, 'src', 'lib', 'firebase-client.ts'),
    path.join(SITE_ROOT, 'src', 'components', 'WorkerCommunityFlow.tsx'),
    path.join(SITE_ROOT, 'src', 'components', 'programmes', 'MemberAuthPanel.tsx'),
    path.join(SITE_ROOT, 'src', 'components', 'programmes', 'client-api.ts'),
    path.join(SITE_ROOT, 'src', 'components', 'arena', 'ReviewedGallery.tsx'),
    path.join(SITE_ROOT, 'src', 'components', 'StudioTeam.tsx'),
    path.join(SITE_ROOT, 'src', 'lib', 'talent-crypto.ts'),
    path.join(SITE_ROOT, 'src', 'components', 'Planner.tsx'),
  ];

  for (const f of clientFiles) {
    const content = fs.readFileSync(f, 'utf8');
    assert.ok(!/ACCESS_KEY_PEPPER|TURNSTILE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|RESEND_API_KEY|OWNER_BOOTSTRAP_EMAIL|TALENT_INBOX_PRIVATE_KEY/.test(content), `Found server secret identifier in ${f}`);
    assert.ok(!/dangerouslySetInnerHTML/.test(content), `Found unsafe HTML injection in ${f}`);
    assert.ok(!/\?token=|\?key=/.test(content), `Found token in query string in ${f}`);
  }
});
