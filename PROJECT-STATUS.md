# PIXELMINT STUDIO MVS — PLATFORM STATUS & HANDOVER LOG

**Branch**: `feat/pixelmint-platform-rebuild` (`studio-site/` workspace)  
**Environment Scope**: Local Verified Build & Runtime Only *(no remote Cloudflare D1/R2 resources provisioned, no production Resend emails dispatched, no legacy private records migrated remotely, and public cohort/challenge intake left in owner-controlled pre-launch state).*

---

## 1. Completed Platform Work & Review Remediations

1. **Encrypted Studio Team Intake (`#team` -> `POST /api/v1/public/talent`)**
   - Browser fetches active `RSA-OAEP-256` JWK (`GET /api/v1/public/talent/key`) and encrypts `name`, `email`, `portfolioUrl`, and `note` via WebCrypto `RSA-OAEP-256/A256GCM` before transmission.
   - Worker rejects plaintext payloads (`400 PLAINTEXT_TALENT_REJECTED`), omits all applicant PII from D1 rows, outbox alerts, audit logs, and CSV exports, and restricts Console decryption (`talent.decrypt`, `POST /api/v1/console/cms/talent/:ref/decrypt`) to `SUPER_ADMIN` and `ADMIN`.
   - Legacy plaintext rows (`legacyPlaintextCount` / `legacyPlaintextReferences`) are flagged without silent mutation for a separately approved owner migration.
2. **Team Form Turnstile Verification & Resilience**
   - Explicit Cloudflare Turnstile widget (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`) integrated inside `StudioTeam.tsx`, handling valid completion, challenge expiry, and retry while preserving all typed form fields (`name`, `email`, `role`, `portfolio`, `message`).
3. **Creative Arena Draft Privacy, Deadlines & Human Authorship**
   - Drafts (`submission_state = 'draft'`) stay strictly creator-private (`403 DRAFT_PRIVATE` to non-creator moderators), excluded from Console moderation queues, public gallery, `/public/arena/media/:id`, and results — even when gallery opt-in consent is checked.
   - Server `starts_at` / `ends_at` open windows enforced across `/arena/register`, initial `/arena/submit`, and replacements, with confirmed deadline + timezone (`Asia/Kolkata`) displayed on the Entrant Pass.
   - Explicit `humanCreatedConfirmed === true` mandatory for new entries while historical `2026-11-arena-legacy-v0` rows remain intact.
4. **Atomic Certificate Issuance & Registry Lifecycle (`0012_review_fixes.sql`)**
   - `issueCertificateAtomically` executes `certificates` (`ON CONFLICT(enrollment_id) DO NOTHING`), `enrollments` status update, `student_notifications`, `audit_logs`, and `email_outbox` inside one recoverable D1 batch so interrupted or concurrent completion calls yield strictly 1 certificate & 1 notification.
   - Reissues with rotated certificate numbers archive prior numbers to `superseded_certificates`; `/society/verify/` displays `Valid`, `Superseded` (linking active replacement), `Revoked` (concealing holder details), and `Not found`.
5. **Private Live Session Links & Branded Portal Experience**
   - `liveMeetUrl` is omitted from Society welcome emails and rendered strictly inside authenticated `/society/portal/#live-session`.
   - Society portal surfaces single next-action CTA (`Check application`, `Resume exam` with server deadline, `Continue lesson`, `Download certificate`), *Continue where you left off* (Course, Module, Lesson, progress bar, Last saved), coursework submission history with `"What to improve"` feedback, compact Credential Kit + inline recovery policy, and studio-branded Graduation Credential preview (`Download PDF` + `Verify certificate`).
   - Creative Arena delivers live Pre-Submit Submission Proof, timestamped versioned receipts, exhibition gallery with natural aspect ratios, optional `juryCitation` on winning works (keeping `jury_private_notes` console-only), truthful empty exhibition state, and mirrored portal notifications.
6. **Transactional Outbox, Policies & FAQs**
   - Console `Inquiries & Talent` supports rendered HTML email `iframe` + plain-text preview alongside delivery status & idempotent retry controls; `Reply-To` targets `pixelmintstudiomvs@gmail.com`.
   - Updated Terms, Privacy, FAQs, and contextual inline policy microcopy right beside gallery opt-in, replacement/deadline buttons, student key recovery, and certificate lookup.

---

## 2. Local Verification Summary

- **Worker (`studio-site/worker/`)**: `tsc --noEmit` exit `0`; `5/5` test suites passing (`migrations/RBAC/IDOR`, `0011` schema + SQLite backup/restore, lossless migration parity, `Phase 7 full E2E QA`, and `Review Regression Suite`).
- **Console (`studio-site/console/`)**: `next build --webpack` (`11/11` pages) + `3/3` static contract/security tests pass. Real Firebase sign-in verified for `pixelmintstudiomvs@gmail.com` (`SUPER_ADMIN`).
- **Website (`studio-site/`)**: `check-assets.mjs` & `prepare-media.mjs` (`51` visible records, `332` derivatives) + `next build --webpack` (`37/37` routes) + `3/3` QA & export tests pass.
- **Playwright Real-Browser & Multi-Actor Audits**:
  - Desktop `1440×900` (`CLS 0.0007`, `LCP 1828 ms`, `0 px` overflow, `0` broken eager/HTTP images) & Mobile `390×844` (`CLS 0`, `LCP 1068 ms`, `0 px` overflow, `0` broken images, reduced-motion + touch deliberate still grid).
  - Multi-actor E2E verified Student A full journey -> Studio Certificate Preview -> `Valid`/`Superseded`/`Revoked` verify, Student B IDOR isolation (`404`), Arena Entrant `Private draft` privacy + Pre-Submit Proof + receipt + gallery `juryCitation`, scoped RBAC (`CONTENT_EDITOR` `403` on decrypt & enrollment status, `SOCIETY_REVIEWER` & `ARENA_MODERATOR` scoped actions), `#team` Turnstile expiry & retry with all inputs preserved, and encrypted `#team` wire payload verified zero-PII & Console decrypted cleanly.

---

## 3. Unresolved Studio Decisions & Exact Owner Steps Before Production Launch

### Unresolved Policy / Business Decisions Flagged for Owner Sign-Off
1. **Legal Retention & Governing Law**: Set exact retention windows (rejected applications, revoked keys, expired logs) and statutory governing law/jurisdiction inside `/privacy/` and `/terms/`.
2. **Production Sender Domain & Mail Provider**: Verify custom DNS sending domain in Resend (`SPF`/`DKIM`/`DMARC`) and set `EMAIL_FROM` + `RESEND_API_KEY` + `RESEND_WEBHOOK_SECRET` before sending real mail (replies remain routed to `pixelmintstudiomvs@gmail.com`).
3. **Prize Fulfilment Logistics**: Confirm Canvas Pro/Toolkit delivery timelines and regional eligibility terms in Creative Arena rules.
4. **Object Storage Choice**: Enable Cloudflare R2 (free `10 GB`, card required on account `bc74bf...`) **or** confirm Supabase Free Storage (`1 GB`, zero card).
5. **Turnstile Keys & Hosting Confirmation**: Issue production Turnstile Site/Secret keys for final domains and confirm Vercel Hobby vs Cloudflare Pages for commercial terms.

### Exact Owner Approval Sequence (Do Not Run Remotely Without Approval)
1. Provision remote D1 database `pixelmint-studio-db` on Cloudflare account `bc74bf...` and apply migrations `0001..0012`.
2. Generate & store encrypted production Worker secrets (`ACCESS_KEY_PEPPER`, `TALENT_INBOX_PRIVATE_KEY`, `TURNSTILE_SECRET_KEY`, `OWNER_BOOTSTRAP_EMAIL`, storage/email keys) via `wrangler secret put`.
3. Separately review & execute legacy plaintext talent envelope migration + `community.sqlite` D1 data import after backing up target snapshots.
4. Confirm opening public Society cohort (`enrolling: true` / cohort schedule) and Creative Arena live dates when ready for public intake.
