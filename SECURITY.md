# PIXELMINT STUDIO MVS — SECURITY & PRIVACY ARCHITECTURE

**Scope**: Public Website (Project A), PixelMint Console (Project B), Cloudflare Worker API, D1 Database, Object Storage, and Firebase Authentication.  
*(This document describes engineering security controls; legal policy pages remain marked as drafts awaiting owner/legal review and do not assert legal certification.)*

---

## 1. Identity & Authentication Boundaries

1. **Firebase Auth as Identity Root (Spark Plan)**:
   - No passwords, password hashes, or admin credentials are ever stored in D1 or `localStorage`.
   - Workers verify every `Authorization: Bearer <idToken>` using `jose` (`createRemoteJWKSet` + `jwtVerify`) against Google's Firebase JWKS endpoint (`https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`), enforcing exact `issuer` and `audience` matching `FIREBASE_PROJECT_ID` (`production`) and `email_verified === true` for privileged actions.
   - Server maps immutable JWT `sub` (`auth_uid`) to internal `users.id`. Client-supplied `userId`, `email`, `role`, or `status` claims in request bodies are strictly ignored.
2. **Legacy SQLite Learner Claim Flow**:
   - Existing learners imported from `.mint-helpers/community-data/community.sqlite` (`4` records) start with `auth_uid = NULL`.
   - Binding to Firebase occurs ONLY after the student authenticates via Firebase with a **verified email (`email_verified === true`) matching `users.email`** inside an explicit transaction.
3. **Admin Authentication & No Public Admin Escalation**:
   - PixelMint Console lives on a separate origin/Vercel project (`X-Robots-Tag: noindex, nofollow`).
   - Public registration routes (`/society/register`, `/arena/register`, Firebase signup) **never** write to `admin_accounts` or `user_roles`.
   - Every `/api/v1/console/*` route requires:
     1. Valid Firebase ID token (`email_verified === true`).
     2. Active row in `admin_accounts` (`status = 'active'`).
     3. Explicit permission check in `user_roles` matching the endpoint's required capability.
     4. Optional TOTP MFA claim verification (`firebase.sign_in_second_factor`) when enabled.
   - Initial owner bootstrap uses server-side secret `OWNER_BOOTSTRAP_EMAIL` checked strictly when `admin_accounts` is empty (`COUNT(*) = 0`).

---

## 2. Admin Role & Permission Matrix (`RBAC`)

| Capability / Resource | `SUPER_ADMIN` | `ADMIN` | `SOCIETY_REVIEWER` | `COURSE_MANAGER` | `ARENA_MODERATOR` | `CONTENT_EDITOR` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| Admin invite / role assignment / revocation | Yes | — | — | — | — | — |
| Audit log read & security diagnostics | Yes | Yes | — | — | — | — |
| Society application review / status changes | Yes | Yes | Yes | — | — | — |
| Society exam attempt review / override (audited) | Yes | Yes | Yes | — | — | — |
| Society Student Access Key issue / revoke / reissue | Yes | Yes | Yes | — | — | — |
| Society certificate issue / reissue / revoke | Yes | Yes | Yes | — | — | — |
| Society courses / cohorts / syllabus / exams CRUD | Yes | Yes | — | Yes | — | — |
| Arena challenges CRUD / moderation / results | Yes | Yes | — | — | Yes | — |
| Website CMS (services, work, showcase, team, FAQs, legal) | Yes | Yes | — | — | — | Yes |
| CSV export of student / participant data (audited) | Yes | Yes | Read-only | — | — | — |

---

## 3. Unique Student Access Key Architecture (Section 5)

- **Generation**: Server creates `32` CSPRNG bytes (`crypto.getRandomValues`) encoded base64url with readable non-secret prefix `PMS-STU-` + `4`-char identifier prefix stored as `key_prefix` (for masked UI display e.g. `PMS-STU-AB12••••••••`).
- **Storage**: Store **only** `HMAC-SHA256(ACCESS_KEY_PEPPER, fullKey)` (`key_hash` UNIQUE). Full plaintext key is returned **once** in the HTTP creation/reissue response with copy/download UX and privacy warning, then discarded from server memory and never logged.
- **Usage & Portal Defense**:
  - **Not a solo factor for PII**: Portal endpoints (`/api/v1/society/portal/*`) ALWAYS require an authenticated Firebase bearer session (`users.id === enrollment.user_id`). Access key activation/validation is bound strictly to the authenticated student's own `enrollment_id`.
  - **IDOR Prevention**: Every student lookup filters `WHERE id = ? AND user_id = ?` using server-derived `user.id`. Modifying URL query/path IDs returns `403`/`404`.
  - **Lost Key Recovery**: Authenticated Firebase user triggers `POST /api/v1/society/keys/recover` (rate-limited + Turnstile optional) -> atomically revokes prior key row (`status = 'revoked'`), issues new hashed key, returns full key once, writes `audit_logs`.

---

## 4. Entrance Exam, Uploads & Certificate Integrity

- **Entrance Examination Engine**:
  - `exam_questions.correct_index` never leaves the Worker DB prior to `submitted_at_ms`.
  - Starting an attempt snapshots question IDs and computes server-authoritative `started_at_ms` & `deadline_ms = started_at_ms + duration_minutes * 60_000`.
  - Submissions past `deadline_ms` (with a small network grace window e.g. 15s) trigger automatic server-side grading of currently saved `exam_answers` and reject further writes (`409 Conflict`).
- **Uploads (Student Documents & Arena Artwork)**:
  - Upload requires verified registration/enrollment + signed short-lived upload grant or authenticated Worker stream.
  - Validate binary **magic bytes** (`PNG`, `JPEG`, `WebP`, and `PDF` only for application docs), exact MIME match, and size ceiling (`<= 5 MB` image / `<= 10 MB` doc).
  - Object keys are always server-generated UUID paths (`arena/<challengeId>/<uuid>`), never user filenames — eliminating path traversal (`../`) and executable upload vectors.
  - Store in **private** storage; public `/arena/gallery` serves **only** `moderation_status = 'approved' AND gallery_permission = 1` re-encoded/stripped public copies (`sharp`/EXIF-stripped or separate public prefix) alongside explicit participant `display_credit` (no emails/phones exposed).
- **Certificate Verification (`/society/verify`)**:
  - Issued only when enrollment meets course lesson/assessment criteria AND authorized admin records issuance.
  - QR code encodes strictly `https://<site>/society/verify/?ref=<certificate_number>` (no PII in URL or QR payload).
  - Public endpoint returns **minimum approved fields**: `status` (`Valid` | `Revoked` | `Not found`), `certificateNumber`, `holderName`, `courseTitle`, `issuedAt`, `issuerName`. Revoked records hide holder PII or show minimal status per policy.

---

## 5. Abuse Controls, CORS, Headers & Backup/Rollback

- **CORS Allowlist**: Explicit origin match against `ALLOWED_ORIGINS` (Website + Console production/preview URLs only; never `*` on authenticated or write routes).
- **Rate Limiting**: D1/in-memory sliding counters + Turnstile verification (`TURNSTILE_SECRET_KEY`) on:
  - Registration (`/society/register`, `/arena/register`)
  - Console login / bootstrap (`POST /console/auth/*`)
  - Key validation/recovery (`/society/keys/*`)
  - Public certificate verification lookup (`/society/verify`)
  - Contact/talent intake (`/public/contact`, `/public/talent`)
- **Log Hygiene**: Never log `Authorization` headers, cookies, Firebase tokens, Turnstile tokens, full student access keys, `RESEND_API_KEY`, private PEM keys, or applicant PII messages in Worker `console.log` or `audit_logs.metadata_json`.
- **Backups & Rollback**:
  - D1 retains **7-day automatic Time Travel** on the Free plan (`wrangler d1 time-travel restore pixelmint-studio-db --timestamp=...`), supplemented by scheduled export scripts before every migration.
  - Pre-migration local snapshot preserved at `../.mint-helpers/backups/2026-11-28/`.
  - Frontend rollback via instant Vercel deployment promotion to prior deployment ID.
