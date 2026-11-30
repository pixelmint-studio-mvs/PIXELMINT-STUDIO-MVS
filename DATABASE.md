# PIXELMINT STUDIO MVS — DATABASE SCHEMA & MIGRATION PLAN

**Engine**: Cloudflare D1 (SQLite-compatible, strict foreign keys enabled via `PRAGMA foreign_keys = ON`)  
**Existing Source Database Identified**: `../.mint-helpers/community-data/community.sqlite` (Local WAL SQLite — 13 existing tables, backed up to `../.mint-helpers/backups/2026-11-28/`).  
**External ArchiDraft Databases**: `archi-draft-db`, `archi-draft-db-staging`, `archidraft-d1-staging` on Cloudflare account `06fbb6...` belong strictly to ArchiDraft/PIXMINT BOT and will **never** be read or modified.

---

## 1. Versioned Migration Sequence (`worker/migrations/`)

All IDs use cryptographically random UUID v4 strings (`TEXT PRIMARY KEY`). All timestamps use ISO-8601 UTC (`TEXT`, e.g. `2026-11-28T00:00:00.000Z`) or Unix epoch milliseconds where explicitly required for timers.

### `0001_initial_schema.sql` — Identity Users & Profiles
- `users`:
  - `id TEXT PRIMARY KEY` (internal UUID)
  - `auth_provider TEXT NOT NULL DEFAULT 'firebase'`
  - `auth_uid TEXT UNIQUE` *(nullable ONLY during legacy SQLite migration until existing learner signs in via Firebase with verified matching email)*
  - `email TEXT NOT NULL UNIQUE` *(lowercased)*
  - `email_verified INTEGER NOT NULL DEFAULT 0`
  - `account_status TEXT NOT NULL DEFAULT 'active'` (`active` | `suspended` | `archived`)
  - `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`, `archived_at TEXT`
- `user_profiles`:
  - `user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE`
  - `full_name TEXT NOT NULL`
  - `phone TEXT`
  - `city TEXT`
  - `institution TEXT`
  - `department TEXT`
  - `study_year TEXT`
  - `computer_access TEXT` (`yes` | `no`)
  - `github_url TEXT`, `linkedin_url TEXT`, `portfolio_url TEXT`, `instagram_url TEXT`
  - `consent_accepted INTEGER NOT NULL DEFAULT 0`
  - `consent_at TEXT`
  - `updated_at TEXT NOT NULL`

### `0002_auth_roles.sql` — RBAC, Admin Accounts & Key Pepper Safety
- `roles`:
  - `code TEXT PRIMARY KEY` (`SUPER_ADMIN`, `ADMIN`, `SOCIETY_REVIEWER`, `COURSE_MANAGER`, `ARENA_MODERATOR`, `CONTENT_EDITOR`)
  - `name TEXT NOT NULL`, `description TEXT NOT NULL`
- `admin_accounts`:
  - `user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE`
  - `status TEXT NOT NULL DEFAULT 'active'` (`invited` | `active` | `suspended` | `revoked`)
  - `invited_by TEXT REFERENCES users(id)`
  - `mfa_enforced INTEGER NOT NULL DEFAULT 1`
  - `last_login_at TEXT`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- `user_roles`:
  - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT`
  - `granted_by TEXT REFERENCES users(id)`
  - `granted_at TEXT NOT NULL`
  - `PRIMARY KEY (user_id, role_code)`

### `0003_society_enrollment.sql` — Courses, Cohorts, Enrollments, Documents & Access Keys
- `courses`:
  - `id TEXT PRIMARY KEY` (`canva`, `figma`, `antigravity`, `portfolio`, or UUID)
  - `slug TEXT NOT NULL UNIQUE`, `title TEXT NOT NULL`, `description TEXT NOT NULL`
  - `outcomes_json TEXT NOT NULL`, `capstone_brief TEXT NOT NULL`
  - `self_weeks INTEGER`, `live_weeks INTEGER`, `live_price_inr INTEGER`
  - `mode TEXT NOT NULL DEFAULT 'self-paced'`
  - `eligibility TEXT`, `verified INTEGER NOT NULL DEFAULT 0`, `published INTEGER NOT NULL DEFAULT 0`
  - `archived_at TEXT`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- `course_modules`:
  - `id TEXT PRIMARY KEY`, `course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE`
  - `position INTEGER NOT NULL`, `title TEXT NOT NULL`, `summary TEXT`
  - `UNIQUE (course_id, position)`
- `course_lessons`:
  - `id TEXT PRIMARY KEY`, `module_id TEXT NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE`
  - `position INTEGER NOT NULL`, `title TEXT NOT NULL`, `content_md TEXT NOT NULL`, `resource_object_key TEXT`
  - `published INTEGER NOT NULL DEFAULT 1`
  - `UNIQUE (module_id, position)`
- `cohorts`:
  - `id TEXT PRIMARY KEY`, `course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT`
  - `name TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'upcoming'` (`upcoming` | `open` | `closed` | `completed` | `archived`)
  - `exam_required INTEGER NOT NULL DEFAULT 1`
  - `opens_at TEXT`, `closes_at TEXT`, `starts_at TEXT`, `ends_at TEXT`, `created_at TEXT NOT NULL`
- `enrollments`:
  - `id TEXT PRIMARY KEY`, `reference_code TEXT NOT NULL UNIQUE`
  - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT`
  - `cohort_id TEXT NOT NULL REFERENCES cohorts(id) ON DELETE RESTRICT`
  - `status TEXT NOT NULL DEFAULT 'Draft'` (`Draft` | `Submitted` | `Under Review` | `Information Required` | `Exam Pending` | `Exam Completed` | `Approved` | `Rejected` | `Enrolled` | `Completed` | `Certificate Issued`)
  - `experience_note TEXT`
  - `declarations_json TEXT NOT NULL DEFAULT '{}'`
  - `reviewer_id TEXT REFERENCES users(id)`, `review_notes TEXT`, `rejection_or_info_reason TEXT`
  - `live_payment_ref TEXT`, `live_upi_verified INTEGER NOT NULL DEFAULT 0`, `live_meet_url TEXT`
  - `submitted_at TEXT`, `reviewed_at TEXT`, `enrolled_at TEXT`, `completed_at TEXT`
  - `archived_at TEXT`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
  - `UNIQUE (user_id, cohort_id)` *(prevents duplicate enrollment in same cohort)*
- `application_documents`:
  - `id TEXT PRIMARY KEY`, `enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT`
  - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `object_key TEXT NOT NULL UNIQUE`, `original_filename TEXT NOT NULL`, `mime_type TEXT NOT NULL`, `size_bytes INTEGER NOT NULL`
  - `review_status TEXT NOT NULL DEFAULT 'pending'` (`pending` | `approved` | `rejected`)
  - `uploaded_at TEXT NOT NULL`, `archived_at TEXT`
- `student_access_keys`:
  - `id TEXT PRIMARY KEY`, `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT`
  - `key_prefix TEXT NOT NULL` *(e.g. `PMS-STU-AB12`, non-secret display prefix for masked UI)*
  - `key_hash TEXT NOT NULL UNIQUE` *(HMAC-SHA256 with `ACCESS_KEY_PEPPER` over CSPRNG secret)*
  - `status TEXT NOT NULL DEFAULT 'active'` (`active` | `revoked` | `expired`)
  - `issued_by TEXT REFERENCES users(id)`, `issued_at TEXT NOT NULL`, `expires_at TEXT`
  - `revoked_by TEXT REFERENCES users(id)`, `revoked_at TEXT`, `revoke_reason TEXT`

### `0004_exams.sql` — Server-Authoritative Entrance Exam Engine
- `entrance_exams`:
  - `id TEXT PRIMARY KEY`, `cohort_id TEXT REFERENCES cohorts(id) ON DELETE SET NULL`
  - `title TEXT NOT NULL`, `instructions TEXT NOT NULL`
  - `duration_minutes INTEGER NOT NULL DEFAULT 15`, `question_count INTEGER NOT NULL DEFAULT 30`
  - `pass_threshold_pct INTEGER NOT NULL DEFAULT 60`, `max_attempts INTEGER NOT NULL DEFAULT 1`
  - `published INTEGER NOT NULL DEFAULT 1`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- `exam_questions`:
  - `id TEXT PRIMARY KEY`, `exam_id TEXT NOT NULL REFERENCES entrance_exams(id) ON DELETE CASCADE`
  - `prompt TEXT NOT NULL`, `choices_json TEXT NOT NULL`, `correct_index INTEGER NOT NULL`, `active INTEGER NOT NULL DEFAULT 1`
- `exam_attempts`:
  - `id TEXT PRIMARY KEY`, `exam_id TEXT NOT NULL REFERENCES entrance_exams(id) ON DELETE RESTRICT`
  - `enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT`
  - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `question_ids_json TEXT NOT NULL` *(server-snapshotted order, NEVER includes `correct_index` on student responses)*
  - `started_at_ms INTEGER NOT NULL`, `deadline_ms INTEGER`, `submitted_at_ms INTEGER`
  - `score_pct INTEGER`, `passed INTEGER`, `override_notes TEXT`, `reviewed_by TEXT REFERENCES users(id)`
  - `UNIQUE (enrollment_id, exam_id)` *(when `max_attempts = 1` or enforce via `(enrollment_id, attempt_no)`)*
- `exam_answers`:
  - `attempt_id TEXT NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE`
  - `question_id TEXT NOT NULL REFERENCES exam_questions(id) ON DELETE RESTRICT`
  - `selected_index INTEGER NOT NULL`, `saved_at TEXT NOT NULL`
  - `PRIMARY KEY (attempt_id, question_id)`

### `0005_learning_progress.sql` — Progress, Assessments & Notifications
- `learning_progress`:
  - `enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT`
  - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `lesson_id TEXT NOT NULL REFERENCES course_lessons(id) ON DELETE RESTRICT`
  - `completed INTEGER NOT NULL DEFAULT 1`, `completed_at TEXT NOT NULL`
  - `PRIMARY KEY (enrollment_id, lesson_id)`
- `assessments`:
  - `id TEXT PRIMARY KEY`, `course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE`
  - `title TEXT NOT NULL`, `kind TEXT NOT NULL` (`assignment` | `capstone`), `brief TEXT NOT NULL`, `required INTEGER NOT NULL DEFAULT 1`
- `assessment_submissions`:
  - `id TEXT PRIMARY KEY`, `assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE RESTRICT`
  - `enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT`
  - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `project_url TEXT`, `notes TEXT NOT NULL`, `object_key TEXT`
  - `review_status TEXT NOT NULL DEFAULT 'submitted'` (`submitted` | `approved` | `changes_requested`)
  - `feedback TEXT`, `reviewed_by TEXT REFERENCES users(id)`, `submitted_at TEXT NOT NULL`, `reviewed_at TEXT`
  - `UNIQUE (enrollment_id, assessment_id)`
- `announcements`:
  - `id TEXT PRIMARY KEY`, `scope TEXT NOT NULL` (`society` | `arena` | `global`), `cohort_id TEXT REFERENCES cohorts(id)`
  - `title TEXT NOT NULL`, `body TEXT NOT NULL`, `published INTEGER NOT NULL DEFAULT 1`, `created_by TEXT REFERENCES users(id)`, `created_at TEXT NOT NULL`
- `student_notifications`:
  - `id TEXT PRIMARY KEY`, `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `category TEXT NOT NULL`, `title TEXT NOT NULL`, `body TEXT NOT NULL`, `link_path TEXT`
  - `read_at TEXT`, `email_status TEXT NOT NULL DEFAULT 'in_app_only'` (`in_app_only` | `sent` | `deferred` | `failed`)
  - `created_at TEXT NOT NULL`

### `0006_certificates.sql` — Registry, QR Verification & Revocation
- `certificates`:
  - `id TEXT PRIMARY KEY`, `certificate_number TEXT NOT NULL UNIQUE` *(e.g. `PMS-2026-XXXXXXXX`)*
  - `verification_token_hash TEXT NOT NULL UNIQUE` *(opaque token hash for QR lookup)*
  - `enrollment_id TEXT NOT NULL UNIQUE REFERENCES enrollments(id) ON DELETE RESTRICT` *(one active lineage per enrollment; reissues update revision/status)*
  - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT`
  - `holder_name TEXT NOT NULL`, `course_title TEXT NOT NULL`, `issuer_name TEXT NOT NULL DEFAULT 'PixelMint Society'`
  - `status TEXT NOT NULL DEFAULT 'Valid'` (`Valid` | `Revoked` | `Superseded`)
  - `pdf_object_key TEXT` *(nullable if streamed deterministically from D1 record)*
  - `issued_by TEXT NOT NULL REFERENCES users(id)`, `issued_at TEXT NOT NULL`
  - `revoked_by TEXT REFERENCES users(id)`, `revoked_at TEXT`, `revoke_reason TEXT`, `reissue_count INTEGER NOT NULL DEFAULT 0`

### `0007_arena.sql` — Challenges, Registrations, Submissions, Moderation & Results
- `arena_challenges`:
  - `id TEXT PRIMARY KEY`, `slug TEXT NOT NULL UNIQUE`, `title TEXT NOT NULL`, `description TEXT NOT NULL`
  - `category TEXT NOT NULL`, `rules_md TEXT`, `judging_criteria_json TEXT NOT NULL DEFAULT '[]'`
  - `status TEXT NOT NULL DEFAULT 'upcoming'` (`upcoming` | `open` | `closed` | `judging` | `completed` | `archived`)
  - `briefs_json TEXT` *(private brief pool; never emitted verbatim to public unauthenticated routes)*
  - `starts_at TEXT`, `ends_at TEXT`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- `arena_registrations`:
  - `id TEXT PRIMARY KEY`, `reference_code TEXT NOT NULL UNIQUE`
  - `challenge_id TEXT NOT NULL REFERENCES arena_challenges(id) ON DELETE RESTRICT`
  - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `participant_type TEXT NOT NULL`, `organisation TEXT`, `experience_note TEXT`
  - `assigned_brief_id TEXT`, `assigned_theme TEXT`, `assigned_prompt TEXT`
  - `rules_accepted INTEGER NOT NULL DEFAULT 0`, `disclosure_accepted INTEGER NOT NULL DEFAULT 0`
  - `status TEXT NOT NULL DEFAULT 'registered'`
  - `created_at TEXT NOT NULL`, `archived_at TEXT`
  - `UNIQUE (challenge_id, user_id)`
- `arena_submissions`:
  - `id TEXT PRIMARY KEY`, `registration_id TEXT NOT NULL UNIQUE REFERENCES arena_registrations(id) ON DELETE RESTRICT`
  - `challenge_id TEXT NOT NULL REFERENCES arena_challenges(id) ON DELETE RESTRICT`
  - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `title TEXT NOT NULL`, `description TEXT NOT NULL`, `ai_disclosure TEXT NOT NULL`, `reference_url TEXT`
  - `object_key TEXT NOT NULL UNIQUE`, `mime_type TEXT NOT NULL`, `size_bytes INTEGER NOT NULL`
  - `originality_confirmed INTEGER NOT NULL DEFAULT 0`
  - `gallery_permission INTEGER NOT NULL DEFAULT 0`, `display_credit TEXT`
  - `moderation_status TEXT NOT NULL DEFAULT 'pending'` (`pending` | `approved` | `changes_requested` | `rejected`)
  - `public_gallery_slug TEXT UNIQUE`, `public_object_key TEXT`
  - `submitted_at TEXT NOT NULL`, `moderated_at TEXT`, `moderated_by TEXT REFERENCES users(id)`
- `arena_reviews`:
  - `id TEXT PRIMARY KEY`, `submission_id TEXT NOT NULL REFERENCES arena_submissions(id) ON DELETE RESTRICT`
  - `reviewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
  - `decision TEXT NOT NULL` (`approve` | `request_changes` | `reject`), `notes TEXT`, `scores_json TEXT`, `created_at TEXT NOT NULL`
- `arena_results`:
  - `id TEXT PRIMARY KEY`, `challenge_id TEXT NOT NULL REFERENCES arena_challenges(id) ON DELETE RESTRICT`
  - `submission_id TEXT NOT NULL UNIQUE REFERENCES arena_submissions(id) ON DELETE RESTRICT`
  - `placement_label TEXT NOT NULL`, `award_category TEXT`, `published INTEGER NOT NULL DEFAULT 0`
  - `approved_by TEXT NOT NULL REFERENCES users(id)`, `published_at TEXT`

### `0008_content_management.sql` — Website CMS Content & Inquiries / Talent Intake
- `site_settings`: `key TEXT PRIMARY KEY`, `value_json TEXT NOT NULL`, `updated_by TEXT REFERENCES users(id)`, `updated_at TEXT NOT NULL`
- `site_pages`: `slug TEXT PRIMARY KEY`, `title TEXT NOT NULL`, `sections_json TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'published'` (`draft` | `published`), `updated_by TEXT REFERENCES users(id)`, `updated_at TEXT NOT NULL`
- `projects`: `slug TEXT PRIMARY KEY`, `name TEXT NOT NULL`, `kind TEXT NOT NULL`, `categories_json TEXT NOT NULL`, `description TEXT NOT NULL`, `context TEXT NOT NULL`, `live_url TEXT`, `tech_json TEXT`, `media_path TEXT`, `gallery_path TEXT`, `is_concept INTEGER NOT NULL DEFAULT 0`, `featured_home INTEGER NOT NULL DEFAULT 0`, `sort_order INTEGER NOT NULL DEFAULT 0`, `published INTEGER NOT NULL DEFAULT 1`, `updated_at TEXT NOT NULL`
- `showcase_items`: `slug TEXT PRIMARY KEY`, `title TEXT NOT NULL`, `category TEXT NOT NULL`, `asset_path TEXT NOT NULL`, `caption TEXT`, `featured INTEGER NOT NULL DEFAULT 0`, `verified_client_approved INTEGER NOT NULL DEFAULT 0`, `sort_order INTEGER NOT NULL DEFAULT 0`, `published INTEGER NOT NULL DEFAULT 1`
- `faqs`: `id TEXT PRIMARY KEY`, `category TEXT NOT NULL`, `question TEXT NOT NULL`, `answer TEXT NOT NULL`, `sort_order INTEGER NOT NULL DEFAULT 0`, `published INTEGER NOT NULL DEFAULT 1`
- `testimonials`: `id TEXT PRIMARY KEY`, `author_name TEXT NOT NULL`, `designation TEXT`, `organisation TEXT`, `quote TEXT`, `verified INTEGER NOT NULL DEFAULT 0`, `published INTEGER NOT NULL DEFAULT 0` *(strictly hidden unless `verified = 1 AND published = 1`)*
- `statistics`: `id TEXT PRIMARY KEY`, `label TEXT NOT NULL`, `value TEXT NOT NULL`, `verified INTEGER NOT NULL DEFAULT 0`, `published INTEGER NOT NULL DEFAULT 0` *(strictly hidden unless `verified = 1 AND published = 1`)*
- `contact_inquiries`: `id TEXT PRIMARY KEY`, `payload_json TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'new'`, `created_at TEXT NOT NULL`
- `talent_applications`: preserves reference, sealed RSA+GCM envelope (from `stash@{0}/talent-inbox.mjs`), delivery state, attempts, reviewed flag

### `0009_audit_logs.sql` — Immutable Operational Audit Trail
- `audit_logs`:
  - `id TEXT PRIMARY KEY`
  - `actor_user_id TEXT REFERENCES users(id)`
  - `actor_role TEXT`
  - `action TEXT NOT NULL` *(e.g. `enrollment.status.change`, `key.issue`, `key.revoke`, `cert.issue`, `cert.revoke`, `arena.moderate`, `cms.publish`, `export.csv`)*
  - `target_type TEXT NOT NULL`, `target_id TEXT NOT NULL`
  - `metadata_json TEXT NOT NULL DEFAULT '{}'` *(strictly sanitized — zero passwords, tokens, or unmasked keys)*
  - `created_at TEXT NOT NULL`

### `0010_member_handles.sql` — Unique Student & Arena Domain Handles (`@pms`)
- `enrollments.student_handle TEXT` + `UNIQUE INDEX idx_enrollments_student_handle ON enrollments(student_handle)` *(non-auth `stu-xxxxx@pms` student directory handle)*
- `arena_registrations.arena_handle TEXT` + `UNIQUE INDEX idx_arena_registrations_handle ON arena_registrations(arena_handle)` *(non-auth `arena-xxxxx@pms` entrant & safe public exhibition credit handle)*

### `0011_outbox_arena_society_v2.sql` — Transactional Outbox, Webhooks, Auto-Certs & Human Arena V2
- `email_outbox`: `id`, `idempotency_key UNIQUE`, `recipient_email`, `recipient_type`, `user_id`, `notification_id`, `programme`, `template_name`, `subject`, `html_body`, `text_body`, `reply_to`, `status` (`queued` | `captured_local` | `sent` | `delivered` | `bounced` | `complained` | `failed` | `suppressed`), `attempts`, `next_retry_at`, `provider`, `provider_message_id`, `last_error`, `metadata_json`, `created_at`, `updated_at`, `sent_at`.
- `email_webhook_events`: `event_id PRIMARY KEY` *(idempotent webhook replay guard)*, `provider`, `event_type`, `provider_message_id`, `outbox_id`, `payload_json`, `received_at`.
- **Society extensions**: `cohorts.seat_limit`, `cohorts.timezone`; `enrollments.policy_version`, `policy_accepted_at`, `admitted_at`, `waitlist_state`, `last_activity_at`; `idx_student_access_keys_one_active` *(partial unique index ensuring <=1 active `PMS-STU-` key per enrollment)*; `certificates.auto_issued`, `issued_reason`.
- **Human-created Arena V2**: `arena_challenges.timezone`, `allowed_tools_json`, `deliverables_json`, `policy_version`, `human_only_enforced`; `arena_registrations.policy_version` *(legacy records kept as `2026-11-arena-legacy-v0`)*, `policy_accepted_at`, `human_only_accepted`; `arena_submissions.tools_used`, `licensed_assets_disclosure`, `human_created_confirmed`, `submission_state` (`draft` | `submitted` | `locked` | `withdrawn`), `submission_version`, `appeal_note`, `appeal_status`, `appeal_at`, `appeal_response`, `withdrawn_at`; `arena_reviews.jury_private_notes`, `entrant_feedback`, `rubric_breakdown_json`.
- **Intake policy audit**: `policy_version` and `policy_accepted_at` on `contact_inquiries` and `talent_applications`.

### `0012_review_fixes.sql` — Arena Citations & Superseded Certificate Registry
- `arena_results.jury_citation TEXT`: Optional published jury citation rendered alongside winning work (strictly separated from private `jury_private_notes`).
- `superseded_certificates(certificate_number PRIMARY KEY, current_certificate_id REFERENCES certificates(id), superseded_at)`: Preserves rotated prior certificate numbers so `/public/society/verify` cleanly returns `Superseded` + replacement pointer.

---

## 2. Transaction & Invariant Guarantees

- **D1 `db.batch([...])` atomic transactions**:
  1. **Enrollment Submit**: create `users`/`user_profiles` (if first submission) + insert `enrollments` (`UNIQUE(user_id, cohort_id)`) + write `audit_logs` + `student_notifications`.
  2. **Key Issuance / Reissue / Lost-Key Recovery**: `UPDATE student_access_keys SET status = 'revoked'` + `INSERT INTO student_access_keys` + `INSERT INTO audit_logs` + `INSERT INTO student_notifications`.
  3. **Exam Submission / Grading**: verify `submitted_at_ms IS NULL` + score answers server-side from `exam_questions.correct_index` + `UPDATE exam_attempts SET submitted_at_ms, score_pct, passed` + `UPDATE enrollments SET status = 'Exam Completed'` + `INSERT INTO student_notifications`.
  4. **Certificate Issuance & Crash Recovery**: single-batch `INSERT INTO certificates ON CONFLICT(enrollment_id) DO NOTHING`, `UPDATE enrollments SET status = 'Certificate Issued'`, deterministic-ID `student_notifications`, `audit_logs`, and `email_outbox` (`ON CONFLICT DO NOTHING`) resolving against the committed `certificates` row so partial crashes recover cleanly and simultaneous requests produce strictly 1 certificate & 1 notification.
- **Soft Deletion / Archival**: `users`, `enrollments`, `application_documents`, `certificates`, `arena_submissions`, and `audit_logs` use `archived_at` timestamps and `ON DELETE RESTRICT` to prevent accidental historical data loss.

---

## 3. Lossless Migration Plan from Local `community.sqlite`

Existing source snapshot (`../.mint-helpers/backups/2026-11-28/community.sqlite`):
- **`member` (4 `@gmail.com` rows)** -> Map cleanly into `users` (`auth_uid = NULL` awaiting verified Firebase first sign-in claim; preserve original `id`), `user_profiles`, `enrollments` (2 Society `Exam Completed` rows mapping `'alpha-canva'` & `'alpha-figma'`) and `arena_registrations` (2 Arena `'arena-poster-lab'` rows).
- **Existing password/access key hashes (`member.keyhash`)**: Migrate into `student_access_keys` with explicit `legacy_sha256` marker or keep legacy claim verification during transition until student signs in with verified Firebase email, then issue a modern prefixed key.
- **`exam` (2 scored attempts)** -> Migrate into `exam_attempts` preserving `snapshot` questions, `answers`, `deadline`, and `score`.
- **`arena_assignment` (2 rows)** -> Populate `arena_registrations.assigned_brief_id`, `assigned_theme`, `assigned_prompt`.
- **`submission` (1 row + file in `artwork/`)** -> Copy binary image safely to new private storage bucket AND migrate record into `arena_submissions`.
- **`programme` (5 rows)** -> Seed `courses`, `course_modules`, `course_lessons`, `cohorts` (preserving exact existing module outlines and lesson text without inventing durations/prices), and `arena_challenges`.
- **`talent_application` (2 sealed rows)** -> Migrate verbatim into `talent_applications` alongside backup of `talent-private.pem` so encrypted payloads remain decryptable by authorized Console staff.

**Verification Gate**: Migration script `worker/scripts/migrate-from-sqlite.mjs` will run first against **local SQLite & staging D1**, asserting row counts match (`users >= 4`, `enrollments = 2`, `arena_registrations = 2`, `exam_attempts = 2`, `arena_submissions = 1`, `talent_applications = 2`), before ever touching production.
