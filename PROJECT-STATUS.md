# PIXELMINT STUDIO MVS — PROJECT STATUS & PHASE 0 AUDIT

**Audit Date**: 2026-11-28  
**Audited Repository**: `studio-site/` (`https://github.com/pixelmint-studio-mvs/PIXELMINT-STUDIO-MVS.git`)  
**Safety Backups Created**:
- Git backup branch: `backup/2026-11-28-baseline` at commit `2bc8f1f` (mirrors `origin/main`)
- Active working branch: `feat/pixelmint-platform-rebuild` (created from `2bc8f1f`)
- Stash preserved: `stash@{0}` (`backup-uncommitted-flows` — Nov 26–27 local changes archived safely before branch creation)
- Database/filesystem snapshot: `../.mint-helpers/backups/2026-11-28/` (`community.sqlite` snapshot + `artwork/`, `staff-access.txt`, `talent-private.pem`, excluded from Git)

---

## 1. Repository, Toolchain & Design System State

### Stack & Scripts (`studio-site/package.json`)
- **Framework**: Next.js `16.4.6` (`App Router`, `output: 'export'`, `trailingSlash: true`, `images: { unoptimized: true }`, Webpack bundler)
- **Runtime / UI**: React `19.3.0`, TypeScript `5.9.3` (`strict: true`), `lucide-react` `1.59.0`, CSS Custom Properties (`globals.css`, `home-cover.css`, `editorial.css`, `interior.css`, `showcase-trail.css`, `team-section.css`), Node.js `24.20.0`, `sharp` `0.35.5`, optional `ffmpeg-static` `5.3.0`.
- **Tailwind CSS**: Not installed in `studio-site/package.json`; styling uses modular stylesheets and CSS custom properties.

### Baseline Verification Results (Run 2026-11-28 on commit `2bc8f1f`)
- `npm run typecheck` (`next typegen && tsc --noEmit`): **Passed** (`0` errors).
- `npm test` (`node tests/community.mjs`): **Passed** (`community.mjs` suite passed against temporary SQLite server). Note: `tests/studio-flows.mjs` is preserved in `stash@{0}`.
- `npm run assets:check` (`node scripts/check-assets.mjs`): **Passed with 51 approval warnings** (`Validated 51 visible records and 332 public derivatives`; `clientApproved` is unspecified on all `51` items).
- `npm run build` (`check-assets` + `prepare-media` + `next build --webpack` + `finish-export`): **Passed** (`36` static routes exported into `out/`).
- `npm run lint` (`eslint src`): **FAILED with 3 errors (0 warnings)**:
  1. `src/components/Community.tsx:33:112` — `react/no-unescaped-entities` (`creator's`)
  2. `src/components/StudioTeam.tsx:76:7` — `react-hooks/set-state-in-effect` (`setSubmitted(false)` inside `useEffect`)
  3. `src/components/StudioTeam.tsx:181:34` — `react/jsx-no-comment-textnodes` (`// CORE.LEADERSHIP` JSX text)

### Approved Brand Identity & Sampled Logo Colours (`public/brand/pms-logo.png`, `1536×1536`)
Measured directly from pixel data in `studio-site/public/brand/pms-logo.png`:
- **Paper Disc / Light Ground**: `#fdfef8` (`--paper: #fdfef8`, `--stock: #f5f5e9`)
- **Wordmark / Deep Ink**: `#000000` (paired with UI midnight `#0b0b0c`)
- **Leaf & Pixel Emerald Primary**: `#16b86f` / `#15b76e` / `#17b76d` (CSS `--green: #17b76d`)
- **Outer Ring Bright Emerald**: `#14c575` / `#13c474` (CSS `--ring: #14c575`)
- **STUDIO Chip Accent Blue**: `#29b6fd` / `#2ab7fe` (CSS currently uses `--blue: #36bbfe`; align/document both)
- **Hero / Accent Lime** (first-day dark UI & `--lime`): `#c6f432`
- **Typography**: Local bundled WOFF2 fonts in `public/fonts/`: `Geist`, `Geist Mono`, `Roboto Flex` (condensed display `Display`).

---

## 2. Asset Inventory (Logo, Media Archive, Screenshots)

| Category / Area | Count | Location | Status |
| --- | --- | --- | --- |
| Studio Badge & Icons | 8 | `studio-site/public/brand/` (`pms-logo.png`, `pms-logo-header.webp`, `favicon.png`, `apple-touch-icon.png`, `social-card.png`, `pixel-leaf.webp`, `pixelmint-electric-mark.webp`, `pixelmint-electric-field.png`) | Authentic / Present |
| Showcase Source Originals | 51 total sources | Sibling folders (`logos/`: 7, `posters/`: 26, `visiting cards/`: 4, `Thumbnails yt & insta/`: 10, `motion graohic videos/`: 2, root `pixelmint studio logo video.mp4`, `pixelmint society logo.jpeg`) | Present; `332` derivatives generated in `public/media/` (`content/media.manifest.json`) |
| Showcase Placeholder Config (`archiveSlots`) | 24 slots | `src/config/community.ts` (`showcase/piece-01.webp` .. `piece-24.webp`) | **Stale / Disconnected**: `public/showcase/` does not exist; `/showcase/` reads `media.manifest.json`, while `ArchiveStrip` in `StudioMotion.tsx` still points at empty `archiveSlots`. |
| Trail Showcase Pool | 38 assets | `src/config/showcase-trail-images.ts` | Curated cleanly (only `brand`, `logos`, `posters`, `cards`; zero thumbnails) |
| Live Project Screenshots | 16 WebP files | `studio-site/public/projects/` (`ss-builders*`, `draughtsman-studio*`, `archidraft*`, `anas-portfolio*`) | Authentic / Present (recently added) |
| Digital Invitation Covers (`stash@{0}`) | 6 WebP files | Archived in `stash@{0}^3:public/invitations/` (`raisa-owaise*`, `riyazur-umme*`, `riyazur-walima*`) | Exists in stash with `DigitalInvitations.tsx` & `src/config/invitations.ts` |
| Programme Artwork | Present | `studio-site/public/programmes/society/` & `public/programmes/arena/` | Authentic / Present |
| Editorial & Films | Present | `studio-site/public/editorial/` & `public/films/` | Present; team portraits currently use discipline artwork (`team-*.webp`) awaiting real portraits. |
| Client Approval Flags | 0 of 51 | `content/media.overrides.json` | Unspecified (`clientApproved` warning on all 51 in `check-assets.mjs`) |

---

## 3. Route & Feature Audit (Implemented vs. Incomplete vs. Missing)

### Public Website (`studio-site`)
- **Implemented Static Routes (36 pre-rendered in `out/`)**:
  - Core: `/`, `/services/`, `/work/`, `/work/[slug]/` (`ss-builders`, `draughtsman-studio`, `archidraft`, `anas-portfolio`, `form-supply`, `signal-session`, `fieldwork`, alias `archi-draft`), `/showcase/`, `/about/`, `/contact/`, `/privacy/`, `/terms/`
  - Community: `/society/`, `/society/register/`, `/society/exam/`, `/society/status/`, `/society/portal/login/`, `/society/portal/`, `/society/verify/`, `/society/privacy/`, `/society/terms/`, `/arena/`, `/arena/register/`, `/arena/rules/`, `/arena/submit/`, `/arena/gallery/`
  - Internal/Dev: `/studio/review/`, `/dev/components/`, `/robots.txt`, `/sitemap.xml`
- **Redirect & Config Gaps**:
  - `scripts/finish-export.mjs` writes `_redirects` (Netlify/CF Pages) and static `.html` redirect wrappers for `about`, `services`, `work`, `showcase`, `contact`, plus `scripts/serve.mjs` handles them locally. **Vercel does NOT read `_redirects`**, so `vercel.json` redirects are needed for `/index.html`, `/about.html`, `/services.html`, `/work.html`, `/showcase.html`, `/contact.html` (and client hash mapping for `/index.html#team` -> `/about#team` / `#team` and `/index.html#process` -> `/#process`).
  - `studio.email` discrepancy: `src/config/site.ts` uses `pixelmintstudiomvs@gmail.com` (and `StudioTeam.tsx` targets `pixelmintstudiomvs@gmail.com` via `https://formsubmit.co/el/furapi`), while the Master Prompt notes `pixelmintstudio01@gmail.com` from the prior brief. **Confirm official studio email** before finalizing notifications.
  - `studio.instagramVerified` is `false` in `site.ts` (hidden until confirmed).
  - `/work/anas-portfolio`, `/work/ss-builders`, `/work/draughtsman-studio`, `/work/archidraft`: note Master Prompt mentions `Amjath Talks` from prior brief, whereas the owner explicitly instructed removing Amjath Talks in prior conversation (`2bc8f1f`) and adding `SS Builders MVS` + `ARCHI DRAFT`. Confirm whether Amjath Talks stays excluded or only in archive notes.
  - `WhyPixelMint.tsx`, `DigitalInvitations.tsx`, and visual `Communities` portal cards (`community-invite.css`) exist in `stash@{0}` (Nov 26–27) and can be cleanly selectively integrated without touching the owner's `2bc8f1f` `StudioTeam.tsx` or `PixelatedImageTrail.tsx` work.
  - Homepage composition delta vs Master Prompt H0–H15: current `Home.tsx` renders `Arrival` (bar wipe), `PavilionHero`, `SelectedSites` (2 spreads per owner override), `Pillars`, `ShowcaseTrail`, `Identity`, `Team` (`StudioTeam`), `Upcoming`, `reasons`, `Process`, `Communities`, `Testimonials` (hidden when `verified: false`), `FAQ`, `Cta`. Missing vs H0–H15: **Pixel-to-leaf preloader (<=1.4s)**, **Service Ticker**, **StudioStudies/StudioFilms** (exist in codebase, omitted from `Home.tsx`), **ArchiveStrip** (currently empty because `archiveSlots` points to missing files).
  - Legal pages (`Privacy`, `Terms`, `Society Privacy`, `Society Terms`): explicitly marked `"Studio draft for review."` — need full retention/security/programme policy copy (marked draft until legal review).

### PixelMint Society & AI Creative Arena
- **Backend Boundary Problem**: Currently relies on a standalone local Node HTTP server (`scripts/serve.mjs` + `server/community.mjs`) with local `node:sqlite`. Because `next.config.mjs` enforces `output: 'export'`, Vercel hosting (`pixelmint-studio`) has **no active API backend** unless connected to an external Worker/API via `NEXT_PUBLIC_COMMUNITY_API` (currently empty in `.env.example`)!
- **Legacy Vercel Deployment Drift**: `https://pixelmint-studio-delta.vercel.app` (111 days old) still serves the legacy v1 build (`"AI Bootcamp"`, Google Fonts/GSAP CDNs, `/api/register`, `/api/status`, `/api/student/auth`).
- **Society Gaps vs Sections 4–8**:
  - Possession-only auth (`email + accessKey` hash in SQLite, 8h session cookie) — no Firebase Auth / immutable `provider_uid` authentication.
  - Missing full status state machine (`Draft`, `Submitted`, `Under Review`, `Information Required`, `Exam Pending`, `Exam Completed`, `Approved`, `Rejected`, `Enrolled`, `Completed`, `Certificate Issued`).
  - Missing relational tables/workflows for `user_profiles`, `roles`, `user_roles`, `admin_accounts`, `cohorts`, `application_documents`, `assessments`/`assessment_submissions`, `announcements`/`student_notifications`, `audit_logs`.
  - Certificate verification returns text JSON (`status`, `holder`, `course`, `issued`, `reference`) — **no free-library PDF generation, private file storage, QR code generation, or revoke/reissue audit workflow**.
  - Key management: initial `accessKey` shown once and hashed in `member.keyhash`, but **missing prefix, masked admin display, expiry/rotation, revoke/reissue actions, and self-service authenticated lost-key recovery**.
  - Course durations (`selfWeeks`, `liveWeeks`, `livePrice`) match legacy live page (`Canva: 2w/₹100`, `Figma: 3w/₹200`, `Antigravity: 3w/₹500`, `Portfolio: 2w/₹500`); requires owner confirmation as authoritative.
- **Arena Gaps vs Section 9**:
  - `community.arena.challenges` in static config is `[]`, relying on runtime `server/community.mjs`.
  - Missing admin challenge CRUD (`create/edit/archive`), judging rubric & verified `arena_results` publication, moderation statuses (`Approved`, `Rejected`, `Changes Requested`), and separate participant status vs submission views.

### PixelMint Console (Admin Application)
- **Missing Separate App**: Does not exist as a standalone Next.js / Vercel project. Only `/studio/review/` (`src/components/programmes/StudioDesk.tsx`) exists inside the public site, gated by a single shared static key (`COMMUNITY_STAFF_KEY` / `.mint-helpers/community-data/staff-access.txt`).
- **Missing Admin Capabilities**:
  - Role-based auth (`SUPER_ADMIN`, `ADMIN`, `SOCIETY_REVIEWER`, `COURSE_MANAGER`, `ARENA_MODERATOR`, `CONTENT_EDITOR`) + MFA + login rate limiting + audit logs.
  - Real dashboard counts, full student lifecycle timeline view, CSV exports (audited), CMS CRUD for Website Content / Services / Projects / Showcase / Team / FAQs / Verified Stats & Testimonials / Courses / Cohorts / Challenges / Announcements / Legal drafts, Certificate reissue/revocation, and Notification dispatch status.

---

## 4. Infrastructure, Database, Cloud & Environment Audit

### Environment Variables Discovered (NAMES ONLY — zero values inspected)
- From `studio-site/.env.example`: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_CONTACT_ENDPOINT`, `NEXT_PUBLIC_COMMUNITY_API`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `HOST`, `PORT`, `PUBLIC_ORIGIN`, `COMMUNITY_ENABLED`, `COMMUNITY_DATA_DIR`, `COMMUNITY_CONFIG`, `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `ARENA_EMAIL_FROM` (+ `TALENT_EMAIL_FROM` in `stash@{0}`). No `.env` or `.env.local` exists in `studio-site/`.
- From sibling ArchiDraft `.env.example` (reference pattern only): `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_WORKER_API_URL`.

### Critical Cloud & Database Findings
1. **Cloudflare Account 1 — `Mohdanas53n@gmail.com's Account` (`bc74bf0241a722c9c86261fd7fc51fd1`)**:
   - `wrangler d1 list`: **0 D1 databases**.
   - `wrangler r2 bucket list`: **R2 not enabled** (`Please enable R2 through the Cloudflare Dashboard. [code: 10042]`).
   - `wrangler pages project list` / `kv namespace list` / `queues list` / `hyperdrive list`: **All empty (`0`)**.
2. **Cloudflare Account 2 — `Imserratex@gmail.com's Account` (`06fbb6f8b2e1e65612347252ea10574c`)**:
   - `wrangler d1 list`: `archi-draft-db` (`af8d3312-5f6e-46ce-bcc1-dfa91e484cc0`), `archi-draft-db-staging` (`065d76ba-eca5-4cc1-ba39-51281b79d6b4`), `archidraft-d1-staging` (`206f9030-74f2-473f-81d1-06a9a848ea2b`).
   - `wrangler r2 bucket list`: `archi-draft-storage`, `archi-draft-storage-staging`.
   - `wrangler pages project list`: `archidraft-app`.
   - **IMPORTANT**: Every resource on Account `06fbb6f...` belongs to the **separate ArchiDraft / PIXMINT BOT project** (`Desktop\Archidraft` & `Desktop\PIXMINT BOT`), **NOT** PixelMint Studio MVS. Per Master Prompt Section 3 rules, we MUST NOT reuse or mutate ArchiDraft's D1 databases for PixelMint Studio MVS.
3. **Active PixelMint Studio MVS Database (Local SQLite)**:
   - Path: `PIXELMINT STUDIO MVS/.mint-helpers/community-data/community.sqlite` (actively written via WAL as recently as 2026-11-28, backed up to `../.mint-helpers/backups/2026-11-28/`).
   - **13 Existing Tables**: `member` (**4 real `@gmail.com` rows**: 2 Society `Examination completed`, 1 Arena `Artwork submitted`, 1 Arena `Application submitted`), `exam` (`2` scored attempts), `arena_assignment` (`2` brief reservations), `submission` (`1` entry + binary image in `artwork/`), `programme` (`5` rows: 4 Society courses + `arena-poster-lab`), `talent_application` (`2` RSA-OAEP+AES-GCM sealed rows referencing `talent-private.pem`), `talent_mail_settings` (`0`), `session` (`2`), `staff_session` (`1`), `certificate` (`0`), `coursework` (`0`), `progress` (`0`), `published_art` (`0`).
4. **Firebase (`mohdanas53n@gmail.com`)**:
   - `firebase projects:list`: Only 1 project exists (`archi-draft`, Project `#471564030203`). No dedicated PixelMint Studio Firebase project exists yet.
5. **Vercel (`mohdanas53n-4921` / `mohammed-anas-projects-4d2df8c4`)**:
   - Existing studio project: `pixelmint-studio` (`prj_FmXvXk2tMzp3knxDxRN3A64va8oc`, `https://pixelmint-studio-delta.vercel.app`, currently serving old v1 deployment).
   - Separate ArchiDraft/client projects exist (`admin-web`, `admin-panel` / `dmsadminpanel.vercel.app`, `fortify-pixelmint`, `draughts-man-studio`, `ss-builders-mvs`, `anas.bio`, `amjathtalks`, `walima`, `pms-riyazur-umme`, `pms-raisa-owaise`).
   - No `pixelmint-console` Vercel project exists yet.

---

## 5. Key Risks & Decisions Needed Before Production Changes

1. **Missing Cloudflare D1 Database on PixelMint Account**: No dedicated PixelMint D1 database exists in either logged-in Cloudflare account (`bc74bf...` has 0 D1 DBs; `06fbb6...` contains only ArchiDraft DBs). Creating a new dedicated `pixelmint-studio-db` D1 database + staging DB on `bc74bf0241a722c9c86261fd7fc51fd1` (and migrating the 4 real member records + exams/submissions/talent applications from `.mint-helpers/community-data/community.sqlite`) requires owner confirmation per Section 3 rules.
2. **Cloudflare R2 Activation Requirement (Zero-Cost Rule)**: Enabling Cloudflare R2 on `bc74bf0241a722c9c86261fd7fc51fd1` triggers Cloudflare Dashboard onboarding (which normally asks for a billing/payment card on file even for the 10 GB free tier). Wait for Phase 1 free-tier verification & owner decision before enabling R2 or picking an alternative free object store.
3. **Official Studio Email Conflict**: Repository (`site.ts`, `StudioTeam.tsx`, `formsubmit.co/el/furapi`) uses `pixelmintstudiomvs@gmail.com`, while older Section 1 notes mention `pixelmintstudio01@gmail.com`. Keep `pixelmintstudiomvs@gmail.com` unless owner instructs otherwise.
4. **Portfolio & Stash Preservation**: Reconcile valuable `stash@{0}` features (`WhyPixelMint`, `DigitalInvitations`, `programme-store`, `talent-inbox`, `studio-flows.mjs`) cleanly in Phase 2/3 without reintroducing regressions on `StudioTeam.tsx` or `PixelatedImageTrail.tsx`.
5. **3 Existing ESLint Errors**: Must be cleaned up early in Phase 2 (`Community.tsx`, `StudioTeam.tsx`).

---

## 6. Exact Next Task

Proceed to **Phase 1 — Architecture and free-tier verification**:
- Verify current official free-tier quotas and billing/card requirements (Vercel Hobby, Cloudflare Workers + D1 + R2 alternatives, Firebase Spark Auth, Resend free tier).
- Draft `ARCHITECTURE.md`, `DATABASE.md` (mapping all existing 13 SQLite tables + new Society/Arena/Console relational schema & safe migration from `community.sqlite`), `SECURITY.md`, environment variable contract, and confirm no-cost plan before touching production infrastructure.
