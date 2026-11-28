# PIXELMINT STUDIO MVS — WORKER API CONTRACT (`/api/v1`)

Base URL: Cloudflare Worker (`worker/src/index.ts`), Hono + TypeScript + D1 + Pluggable Object Storage (`r2` | `supabase` | `memory`).

All authenticated endpoints expect `Authorization: Bearer <firebase_id_token>`. Client-supplied `userId`, `role`, or `status` overrides are ignored on all user/public routes.

## 1. Public Routes (`/api/v1/public/*` & `/api/v1/health`)
- `GET /api/v1/health`: Service health & storage mode metadata.
- `GET /api/v1/public/content`: Published `site_settings`, `site_pages`, `projects`, `showcase`, `faqs`, plus **only** `verified = 1 AND published = 1` `testimonials` and `statistics`.
- `GET /api/v1/public/society/courses`: Published courses, open/upcoming/closed cohorts, syllabus outlines, and announcements.
- `GET /api/v1/public/society/verify?ref=<certNo>`: Rate-limited public certificate registry lookup (`Valid` | `Revoked` | `Not found`). Revoked certificates conceal personal holder PII.
- `GET /api/v1/public/arena/challenges`: Active challenges (**never** exposes raw `briefs_json`).
- `GET /api/v1/public/arena/gallery`: Only `moderation_status = 'approved' AND gallery_permission = 1` entries with participant `display_credit` and safe `creatorHandle` (`arena-xxxxx@pms`).
- `GET /api/v1/public/arena/media/:submissionId`: Public image stream gated by `approved` + `gallery_permission = 1`.
- `GET /api/v1/public/arena/results`: Published challenge winners/placements with `displayCredit` and `creatorHandle`.
- `POST /api/v1/public/contact`: Turnstile-verified contact & project planner intake.
- `POST /api/v1/public/talent`: Turnstile-verified talent intake persisted to `talent_applications`.

## 2. PixelMint Society Routes (`/api/v1/society/*`) — Requires Firebase Auth
- `GET /api/v1/society/me`: Profile, student's enrollments (with `student_handle` `stu-xxxxx@pms`, masked `PMS-STU-XXXX••••••••` keys), exam attempts, certificates, notifications. Auto-finalizes expired attempts.
- `PUT /api/v1/society/profile`: Updates authenticated user's own `user_profiles`.
- `POST /api/v1/society/applications`: Create draft or submit cohort enrollment (`UNIQUE(user_id, cohort_id)`).
- `POST /api/v1/society/applications/:enrollmentId/documents`: Multipart upload (`PNG`/`JPEG`/`WebP`/`PDF` magic-byte verified, `<= 10 MB`, UUID key).
- `GET /api/v1/society/applications/:enrollmentId/documents/:docId`: Owner or `society.review` admin download.
- `POST /api/v1/society/keys/verify`: Verifies signed-in student's own hashed access key (`HMAC-SHA256` or legacy claim).
- `POST /api/v1/society/keys/recover`: Lost-key recovery for verified eligible students — revokes prior active key, issues new key (shown once), writes audit log.
- `POST /api/v1/society/exam/start`: Snapshots questions (`correct_index` stripped), starts server deadline (`started_at_ms`..`deadline_ms`).
- `POST /api/v1/society/exam/save`: Upserts answers while attempt open & before `deadline_ms + 15s` grace (`409` if locked).
- `POST /api/v1/society/exam/finish`: Server-side grading & enrollment transition to `Exam Completed`.
- `GET /api/v1/society/portal/:enrollmentId`: Unlocked once `Enrolled`/`Completed`/`Certificate Issued`; serves full lessons, progress, assessments, cohort announcements.
- `POST /api/v1/society/portal/:enrollmentId/progress`: Marks lesson completed.
- `POST /api/v1/society/portal/:enrollmentId/assessments/:assessmentId`: Submits assignment or capstone.
- `POST /api/v1/society/notifications/:id/read`: Marks user's notification read.
- `GET /api/v1/society/certificates/:certId/pdf`: Owner or `society.certificates` admin PDF download (`%PDF-1.4` + QR vector matrix).

## 3. AI Creative Arena Routes (`/api/v1/arena/*`) — Requires Firebase Auth
- `GET /api/v1/arena/me`: Authenticated participant's registrations, assigned briefs, submissions, moderation reviews, results.
- `POST /api/v1/arena/register`: Turnstile-verified registration with round-robin brief assignment.
- `POST /api/v1/arena/submit`: Multipart image upload (`PNG`/`JPEG`/`WebP` magic-byte verified, `<= 5 MB`, private UUID key).
- `GET /api/v1/arena/submissions/:submissionId/file`: Owner or `arena.moderate` admin download.

## 4. PixelMint Console Admin Routes (`/api/v1/console/*`) — Requires Verified Firebase + `admin_accounts` + `user_roles` RBAC
- `POST /api/v1/console/auth/bootstrap`: One-time owner bootstrap (`OWNER_BOOTSTRAP_EMAIL`, requires `COUNT(admin_accounts) = 0`).
- `GET /api/v1/console/auth/session`: Active admin roles & effective permissions.
- `GET /api/v1/console/dashboard`: Live DB aggregate counts + recent audit trail (`audit.read`).
- `GET /api/v1/console/society/enrollments` & `/:id`: List & full timeline (`society.review`).
- `PATCH /api/v1/console/society/enrollments/:id/status`: Audited status transitions (`society.review`).
- `POST /api/v1/console/society/enrollments/:id/notify`: Send direct in-app notification to student (`society.review`).
- `POST /api/v1/console/society/documents/:docId/review`: Approve or reject uploaded student document (`society.review`).
- `POST /api/v1/console/society/assessments/:submissionId/review`: Review coursework (`society.review`).
- `POST /api/v1/console/society/exams/attempts/:attemptId/override`: Audited exam override (`society.exam.override`).
- `POST /api/v1/console/society/keys/issue` & `/:keyId/revoke`: Student access keys (`society.keys`).
- `GET /api/v1/console/society/certificates`, `POST /issue`, `/:id/revoke`, `/:id/reissue`: Lifecycle registry (`society.certificates`).
- `GET|POST|PUT /api/v1/console/society/courses*`, `cohorts*`, `modules*`, `lessons*`, `exams*`, `announcements`: Course & exam authoring (`society.courses`).
- `GET|POST|PATCH /api/v1/console/arena/challenges*`, `/submissions`, `/submissions/:id/moderate`, `/results`: Moderation & winners (`arena.moderate`).
- `GET|PUT|PATCH /api/v1/console/cms/overview`, `/settings/:key`, `/projects/:slug`, `/faqs/:id`, `/testimonials/:id`, `/statistics/:id`, `/inquiries*`, `/talent*`: Website CMS & inbox (`cms.write`).
- `GET /api/v1/console/exports/enrollments.csv`: Formula-safe audited CSV export (`export.csv`).
- `GET /api/v1/console/audit-logs`: Immutable audit logs (`audit.read`).
- `GET|POST|PATCH /api/v1/console/admins*`: RBAC team management (`admin.manage`).
