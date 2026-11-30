# PIXELMINT STUDIO MVS — WORKER API CONTRACT (`/api/v1`)

Base URL: Cloudflare Worker (`worker/src/index.ts`), Hono + TypeScript + D1 + Pluggable Object Storage (`r2` | `supabase` | `memory`).

All authenticated endpoints expect `Authorization: Bearer <firebase_id_token>`. Client-supplied `userId`, `role`, or `status` overrides are ignored on all user/public routes.

## 1. Public Routes (`/api/v1/public/*` & `/api/v1/health`)
- `GET /api/v1/health`: Service health & storage mode metadata.
- `GET /api/v1/public/content`: Published `site_settings`, `site_pages`, `projects`, `showcase`, `faqs`, plus **only** `verified = 1 AND published = 1` `testimonials` and `statistics`.
- `GET /api/v1/public/society/courses`: Published courses, open/upcoming/closed cohorts, syllabus outlines, and announcements.
- `GET /api/v1/public/society/verify?ref=<certNo>`: Rate-limited public certificate registry lookup (`Valid` | `Superseded` | `Revoked` | `Not found`), returning `replacedByCertificateNumber` + `reissueCount` when superseded and concealing personal holder PII on revoked records.
- `GET /api/v1/public/arena/challenges`: Active challenges (**never** exposes raw `briefs_json`).
- `GET /api/v1/public/arena/gallery`: Only `submission_state = 'submitted' AND moderation_status = 'approved' AND gallery_permission = 1` entries with `displayCredit`, `creatorHandle` (`arena-xxxxx@pms`), and published `juryCitation` (drafts and unsubmitted works strictly excluded).
- `GET /api/v1/public/arena/media/:submissionId`: Public image stream gated by `submitted` + `approved` + `gallery_permission = 1`.
- `GET /api/v1/public/arena/results`: Published challenge winners/placements with `displayCredit`, `creatorHandle`, and optional `juryCitation` (draft/unapproved entries excluded).
- `POST /api/v1/public/contact`: Turnstile-verified contact & project planner intake (+ minimal studio outbox notice).
- `GET /api/v1/public/talent/key`: Public RSA-OAEP-256 JWK bundle + `kid` for client-side hybrid encryption of Talent Roster applications.
- `POST /api/v1/public/talent`: Turnstile-verified **encrypted-only** talent intake (`envelope` encrypted with `RSA-OAEP-256/A256GCM`; raw plaintext applicant PII rejected `400`; zero PII in logs/outbox/audit).
- `POST /api/v1/webhooks/email`: Svix HMAC-SHA256 verified webhook handler (`email.delivered`, `email.bounced`, `email.complained`, `email.failed`) with idempotent `email_webhook_events` deduplication.

## 2. PixelMint Society Routes (`/api/v1/society/*`) — Requires Firebase Auth
- `GET /api/v1/society/me`: Profile, next-action `summary` (`Check application` | `Resume exam` with `deadlineIso` | `Continue lesson` | `Download certificate`), `progressSummary` (`nextModuleTitle`, `lastModuleTitle`, `lastLessonTitle`, `lastSavedAt`), enrollments (`stu-xxxxx@pms`, masked `PMS-STU-XXXX••••••••`), exam attempts, certificates, notifications (`email_status`). Auto-finalizes expired attempts.
- `PUT /api/v1/society/profile`: Updates authenticated user's own `user_profiles`.
- `POST /api/v1/society/applications`: Create draft or submit cohort enrollment (`UNIQUE(user_id, cohort_id)`, collision-safe `stu-xxxxx@pms`, seat waitlist check, Society receipt email).
- `POST /api/v1/society/applications/:enrollmentId/documents`: Multipart upload (`PNG`/`JPEG`/`WebP`/`PDF` magic-byte verified, `<= 10 MB`, UUID key).
- `GET /api/v1/society/applications/:enrollmentId/documents/:docId`: Owner or `society.review` admin download.
- `POST /api/v1/society/keys/verify`: Verifies signed-in student's own hashed access key (`HMAC-SHA256` or legacy claim).
- `POST /api/v1/society/keys/recover`: Lost-key recovery for verified eligible students — atomically revokes prior active key, issues new key (shown once), writes audit log.
- `POST /api/v1/society/exam/start`: Snapshots questions (`correct_index` stripped), starts/resumes server deadline (`started_at_ms`..`deadline_ms`).
- `POST /api/v1/society/exam/save`: Upserts answers while attempt open & before `deadline_ms + 15s` grace (`409` if locked).
- `POST /api/v1/society/exam/finish`: Server-side grading & enrollment transition to `Exam Completed`.
- `GET /api/v1/society/portal/:enrollmentId`: Unlocked once `Enrolled`/`Completed`/`Certificate Issued`; serves full lessons, progress, coursework history/feedback, `liveMeetUrl` (held exclusively in portal and omitted from emails), cohort announcements, and certificate status.
- `POST /api/v1/society/portal/:enrollmentId/progress`: Marks lesson completed; atomically issues verified certificate (recovering cleanly across concurrent/interrupted calls) if final requirement met.
- `POST /api/v1/society/portal/:enrollmentId/assessments/:assessmentId`: Submits assignment or capstone.
- `POST /api/v1/society/notifications/:id/read`: Marks user's notification read.
- `GET /api/v1/society/certificates/:certId/pdf`: Owner or `society.certificates` admin PDF download (`%PDF-1.4` + QR vector matrix).

## 3. PixelMint Creative Arena Routes (`/api/v1/arena/*`) — 100% Human-Created, Human-Judged
- `GET /api/v1/arena/me`: Authenticated participant's registrations, assigned briefs, deadlines/timezone, submissions, rubric feedback (strictly excluding `jury_private_notes`), appeal state, published results (`jury_citation`), and mirrored `notifications`.
- `POST /api/v1/arena/register`: Turnstile-verified registration enforcing server `starts_at`/`ends_at` open window and requiring 100% human-created pledge -> assigns unique `arena-xxxxx@pms`, round-robin brief, and enqueues HTML+text welcome email with Entrant Pass link.
- `POST /api/v1/arena/submit`: Multipart image upload (`PNG`/`JPEG`/`WebP`, `<= 5 MB`) enforcing server deadline on new/replacement submissions and requiring explicit `humanCreatedConfirmed = true`; sends timestamped entrant confirmation email on final submission while keeping drafts strictly private.
- `POST /api/v1/arena/submissions/:submissionId/appeal`: Entrant appeal/clarification submission for `changes_requested` or `rejected` entries.
- `GET /api/v1/arena/submissions/:submissionId/file`: Owner download; moderators may view ONLY submitted entries (drafts rejected with `403 DRAFT_PRIVATE`).

## 4. PixelMint Console Admin Routes (`/api/v1/console/*`) — Requires Verified Firebase + `admin_accounts` + `user_roles` RBAC
- `POST /api/v1/console/auth/bootstrap`: One-time owner bootstrap (`OWNER_BOOTSTRAP_EMAIL`, requires `COUNT(admin_accounts) = 0`).
- `GET /api/v1/console/auth/session`: Active admin roles & effective permissions.
- `GET /api/v1/console/dashboard`: Live DB aggregate counts + recent audit trail (`audit.read`).
- `GET /api/v1/console/society/enrollments` & `/:id`: List & full timeline (`society.review`).
- `PATCH /api/v1/console/society/enrollments/:id/status`: Audited status transitions (`society.review`; live class link kept in portal, never welcome email).
- `POST /api/v1/console/society/enrollments/:id/notify`: Send direct in-app notification to student (`society.review`).
- `POST /api/v1/console/society/documents/:docId/review`: Approve or reject uploaded student document (`society.review`).
- `POST /api/v1/console/society/assessments/:submissionId/review`: Review coursework (`society.review`).
- `POST /api/v1/console/society/exams/attempts/:attemptId/override`: Audited exam override (`society.exam.override`).
- `POST /api/v1/console/society/keys/issue` & `/:keyId/revoke`: Student access keys (`society.keys`).
- `GET /api/v1/console/society/certificates`, `POST /issue`, `/:id/revoke`, `/:id/reissue`: Atomic certificate lifecycle (`rotateNumber` archives old reference into `superseded_certificates`; `society.certificates`).
- `GET|POST|PUT /api/v1/console/society/courses*`, `cohorts*`, `modules*`, `lessons*`, `exams*`, `announcements`: Course & exam authoring (`society.courses`).
- `GET|POST|PATCH /api/v1/console/arena/challenges*`, `/submissions`, `/submissions/:id/moderate` *(excludes drafts; `409 DRAFT_NOT_SUBMITTED`; separate private jury vs entrant notes)*, `/submissions/:id/appeal`, `/results` *(optional `juryCitation`)*: Moderation & winners (`arena.moderate`).
- `GET|PUT|PATCH /api/v1/console/cms/overview`, `/settings/:key`, `/projects/:slug`, `/faqs/:id`, `/testimonials/:id`, `/statistics/:id`, `/inquiries*`, `/talent` *(flags `legacyPlaintextCount`)*, `POST /talent/:ref/decrypt` *(requires `talent.decrypt` on `SUPER_ADMIN` | `ADMIN`)*: Website CMS & inbox.
- `GET /api/v1/console/emails/outbox` & `POST /api/v1/console/emails/outbox/:id/retry`: Transactional email outbox inspection & manual delivery retry (`cms.write`).
- `GET /api/v1/console/exports/enrollments.csv`: Formula-safe audited CSV export (`export.csv`).
- `GET /api/v1/console/audit-logs`: Immutable audit logs (`audit.read`).
- `GET|POST|PATCH /api/v1/console/admins*`: RBAC team management (`admin.manage`).
