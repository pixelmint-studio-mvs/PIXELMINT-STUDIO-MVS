# Antigravity implementation brief for PixelMint Studio MVS

Continue the existing PixelMint Studio MVS project as its lead product designer and full-stack engineer. Work inside `studio-site/` on `feat/pixelmint-platform-rebuild`. My last reported checkpoint is `d875db6`. Inspect the current checkout and preserve newer work. Implement, run and test the following phases locally. Keep both programmes usable from the website itself. Give me a short report after each working milestone and continue through the next local milestone.

## 1. Establish the baseline

Read `AGENTS.md`, `PROJECT-STATUS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`, `WORKFLOWS.md`, `DEPLOYMENT.md` and `worker/API.md`. Use the actual route handlers, migrations and running pages to resolve any differences between code and documentation. Capture the homepage, Team, showcase trail, Society, Arena and their mobile states before editing.

| Area | Starting point to preserve and build on |
| --- | --- |
| Public studio website | Next.js 16 static export. The Pavilion island hero, its controls, navbar, preloader and compositing fixes, service ticker, selected work, service pillars, showcase trail, studio identity, upcoming ARCHI DRAFT feature, “Why PixelMint / How we work,” Team, process, “Create with us,” FAQ and project CTA are part of the existing home. StudioStudies and StudioFilms were deliberately removed from this homepage. |
| Portfolio and studio operations | Keep SS Builders MVS, Draughtsman Studio, the coded Nikah and Walima invitations, project introductions, showcase categories, optimized artwork, services, project planner, role applications and sealed talent inbox. Use verified, published CMS records for public claims and testimonials. Use pixelmintstudiomvs@gmail.com throughout studio contact flows. |
| Society and Arena | Existing public routes include registration, exams, status, student login and portal, certificate verification, Arena rules, submissions and reviewed gallery. The project already has programme artwork, course and lesson seeds, creative briefs, student credential kits, entrant passes and private review tools. |
| Worker and D1 | The Hono Worker includes Firebase token verification, server-side permissions, HMAC access keys, timed exams, grading, PDF/QR certificates, notifications and storage adapters. Migrations 0001–0010, a seeder and a legacy SQLite migrator already exist. Keep legacy references and the private backup intact. |
| PixelMint Console | A separate admin frontend covers admissions, student timelines, courses, exams, keys, certificates, Arena moderation and awards, CMS, inquiries, encrypted talent, exports, staff roles and audit events. Maintain the six existing roles and enforce permissions in the Worker for every protected operation. |
| Verification baseline | The owner reported 37 exported public routes, 11 console routes and passing website, Worker, migration, end-to-end and console tests at the checkpoint. Rerun the actual scripts and record the new results. The production deployment, real email delivery and remote data migration require separate verification. |

### Engineering checkpoint at `d875db6`

Use this snapshot to find the implementation before starting a phase. The checkpoint records the owner's last local test run. Repeat the relevant checks against the checkout you actually modify.

#### Three deployables

| Project | Root and output | Runtime boundary |
| --- | --- | --- |
| A · Public studio website | Repository root `studio-site/`; Next.js 16 static export in `out/` | Serves portfolio and showcase media. Society, Arena and Contact can use the local community API or the configured Cloudflare Worker. |
| B · PIXELMINT CONSOLE | `console/`; separate Next.js 16 static export in `console/out/` | Firebase sign-in and six server-enforced staff roles protect private operations. The frontend also sets `X-Robots-Tag: noindex, nofollow, noarchive`. |
| API and database | `worker/`; Hono and TypeScript on Cloudflare Workers, with D1 | Verifies Firebase tokens with `jose` and JWKS, checks HMAC-backed access keys, times exams on the server and generates certificate PDFs with QR codes. Storage adapters support R2, Supabase and in-memory tests. |

#### Implementation history

| Commit | Work recorded |
| --- | --- |
| `0096c9e`, `fff6452` | Baseline and architecture/security documentation. The private SQLite backup is under `../.mint-helpers/backups/2026-11-28/`. Keep the original intact and use a copy for rehearsals. |
| `6b3123f`, `3e0f997`, `52fd1be` | Rebuilt public studio, services, work, showcase, about, Society, Arena, contact and draft legal pages. Added the sticky Pavilion scroll treatment, removed the earlier hero dock buttons, and removed StudioStudies and StudioFilms from Home. Portfolio media is catalogued in `content/media.manifest.json`. |
| `b6744ab`, `3495b75` | Integrated the programme store and exam timeout. Added the Hono API, D1 migrations 0001–0009, repeatable course/challenge seed and legacy SQLite migrator with migration tests. |
| `479220e`, `00a7ce6` | Added and documented the standalone console. It supports owner `SUPER_ADMIN` bootstrap, student timelines, keys and overrides, certificates, PDF/QR, course/exam authoring, Arena moderation and winner publication, sealed talent and inquiry inboxes, CSV export, staff permissions and audit logs. The CMS publication rule for statistics and testimonials requires both `verified = 1` and `published = 1`. |
| `b6b0f18`, `e5024c2` | Integrated Firebase Email/Password and Google sign-in with the public flows on the dedicated Spark project `pixelmint-studio-mvs`. Git ignores the local Wrangler development configuration. |
| `26f632f` | Fixed the React StrictMode preloader lockup and the sticky 3D compositing issue on `.pavilion-stage`. |
| `923506b`, `d875db6` | Added end-to-end journey and responsive export/privacy checks, documented workflows, then added migration 0010 for unique member handles, credential kits, entrant passes and legacy backfills. |

#### Member records to preserve

| Programme | Display identifier and database field | Existing portal record |
| --- | --- | --- |
| Society | `stu-xxxxx@pms` in `enrollments.student_handle` | Student ID, application reference, masked `PMS-STU-` key with verification/recovery, entrance score, certificate and PDF/QR download, authorized live meeting URL and notifications. |
| Arena | `arena-xxxxx@pms` in `arena_registrations.arena_handle` | Entrant ID, entry reference, assigned brief, moderation status, jury feedback and award placement. The public gallery and results use `creatorHandle` for attribution. |

These handles are display IDs. Firebase authenticates the account. The following owner-supplied checkpoint pairs belong in private migration reconciliation only. Keep them out of public examples, seed galleries and notifications.

| Legacy reference | Backfilled handle |
| --- | --- |
| `PMS-LEG-IY8YZL8E` | `stu-a8vkc@pms` |
| `PMS-LEG-PMAPEQWG` | `stu-xe6xw@pms` |
| `ARENA-LEG-51QT_-_L` | `arena-d4656@pms` |
| `ARENA-LEG-BBHTYPVZ` | `arena-ybusx@pms` |

#### File map

All directories below are relative to `studio-site/`. Filenames in the last column are relative to their directory.

| Responsibility | Directory | Files or routes |
| --- | --- | --- |
| Public routing, indexing and sitemap | `src/app/` | `page.tsx`, `[...route]/page.tsx`, `showcase/page.tsx`, `robots.ts`, `sitemap.ts` |
| Home and studio | `src/components/` | `Home.tsx`, `PavilionHero.tsx`, `IslandHero.tsx`, `Preloader.tsx`, `SelectedSites.tsx`, `ShowcaseTrail.tsx`, `StudioTeam.tsx`, `Chrome.tsx`. Check `Home.tsx` for the active section order. |
| Society/Arena screens and authentication | `src/` | `components/WorkerCommunityFlow.tsx`, `components/arena/ReviewedGallery.tsx`, `components/programmes/MemberAuthPanel.tsx`, `lib/firebase-client.ts` |
| Media and build | `scripts/` | `check-assets.mjs`, `prepare-media.mjs`, `finish-export.mjs`, `ingest-assets.mjs`, `serve.mjs` |
| Legacy local backend and catalogue | `server/` | `local-programmes.mjs`, `programmes.json`, `lessons.json`, `community.mjs`, `arena-briefs.mjs` |
| Public hosting and environment template | `./` | `vercel.json`, `.env.example` |
| Console routing | `console/src/app/` | `page.tsx`, `society/page.tsx`, `certificates/page.tsx`, `courses/page.tsx`, `arena/page.tsx`, `cms/page.tsx`, `inquiries/page.tsx`, `admins/page.tsx`, `robots.ts` |
| Console views | `console/src/components/` | `DashboardView.tsx`, `SocietyStudentsView.tsx`, `KeysCertificatesView.tsx`, `CoursesExamsView.tsx`, `ArenaView.tsx`, `WebsiteCmsView.tsx`, `InquiriesTalentView.tsx`, `AdminsAuditView.tsx` |
| Console session and configuration | `console/` | `src/components/ConsoleLoginGate.tsx`, `src/components/ConsoleSessionProvider.tsx`, `src/components/ConsoleShell.tsx`, `src/lib/api.ts`, `src/lib/firebase.ts`, `src/lib/types.ts`, `vercel.json`, gitignored `.env.local` |
| Worker entry and routes | `worker/src/` | `index.ts`, `routes/public.ts`, `routes/society.ts`, `routes/arena.ts`, `routes/console.ts` |
| Worker security and services | `worker/src/` | `auth/firebase.ts`, `auth/rbac.ts`, `lib/crypto.ts`, `security/access-keys.ts`, `security/middleware.ts`, `exams/engine.ts`, `certificates/pdf.ts`, `storage/adapter.ts`, `notifications/service.ts` |
| D1 and Wrangler | `worker/` | `migrations/0001_initial_schema.sql` through `migrations/0010_member_handles.sql`, `scripts/seed.mjs`, `scripts/migrate-from-sqlite.mjs`, `wrangler.toml.example`. Local configuration is in gitignored `wrangler.dev.toml` and `.dev.vars`. Local D1 state is under `.wrangler/state/v3/d1/`. |
| Test suites | `tests/`, `worker/test/`, `console/test/` | Website: `community.mjs`, `worker-cutover.mjs`, `qa-site-audit.test.mjs`. Worker: `d1-shim.mjs` (test helper), `worker.test.mjs`, `migration.test.mjs`, `e2e-journeys.test.mjs`. Console: `console.test.mjs`. |
| Engineering documentation | `./` | `PROJECT-STATUS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`, `DEPLOYMENT.md`, `WORKFLOWS.md`, `worker/API.md` |

#### Last reported local run

| Service | Owner-reported result after `d875db6` | Reported local endpoint |
| --- | --- | --- |
| Public website | Lint, typecheck and build passed. 37/37 exported routes, 51 asset records, 332 derivatives. All three listed website suites passed. | `http://127.0.0.1:3000/` returned 200 |
| PIXELMINT CONSOLE | Lint, typecheck and build passed. 11/11 exported routes and 3/3 tests passed. Local Firebase configuration was supplied in `console/.env.local`. | `http://localhost:3001/` returned 200 |
| Worker API | Typecheck and all three Worker suites passed. | `http://127.0.0.1:8787/api/v1/health` returned 200 |

#### Local cutover and pending remote Phase 8

1. **Local public-site cutover.** The root `.env.local` was absent at this checkpoint. For Worker-mode testing, use the public `NEXT_PUBLIC_FIREBASE_*` fields and `NEXT_PUBLIC_COMMUNITY_API` in the website's `.env.local`, following `.env.example`. Restart the dev server or rebuild the static export. Sign in and complete a synthetic transaction that appears in local D1 and the console. A 200 on the public homepage alone does not establish which backend handled enrolment.
2. **Remote staging after owner approval.** The recorded Cloudflare account is `bc74bf0241a722c9c86261fd7fc51fd1`. Provision staging D1 as `pixelmint-studio-db-staging`, check the binding target, apply migrations 0001–0010 in order followed by any newer reviewed migrations, then rehearse the seed, migration and rollback using synthetic or explicitly approved data.
3. **Storage and secrets.** Review the existing R2 and Supabase Storage Free adapters against the zero-cost requirement and choose a private persistent backend. Set environment-specific Worker secrets through `wrangler secret put`. Keep the memory adapter for testing.
4. **Production after staging acceptance and approval.** The planned production D1 name is `pixelmint-studio-db`. Apply the validated migrations, bind the production Worker, and follow `DEPLOYMENT.md`. The documented frontend deployment is two Vercel projects with root directories `.` and `console`. Check that the intended studio use qualifies for the selected free hosting plan before provisioning. Configure the public fields independently for Project A and Project B. Record verified production URLs, health checks and rollback targets before opening intake.

## 2. Preserve the original studio art direction

The day-one PixelMint theme is the design source of truth. Work from the current studio tokens, fonts, leaf-and-pixels mark, forest green and warm paper surfaces, mint/lime accents, editorial typography, spacing, icon weight and motion timing. Keep the current navbar and approved Pavilion hero. Preserve the preloader fix, camera controls, reduced-motion behaviour and ability to scroll past the hero.

Specifically refine **“Every pixel has a history”** at `#showcase-trail` and the **Team** section so both feel like the same site. Keep trail artwork visible against the section background. Limit active trail elements, schedule pointer updates once per animation frame, pause offscreen and provide a still composition on touch and reduced-motion devices. Match the Team cards, typography, role forms, focus rings and success/error states to the same palette. Keep role applications encrypted through the private inbox. Retain the six “Why PixelMint” principles and their icons. Update “Create with us” and its two links to match the final programme names and rules.

Give Society the atmosphere of a creative learning studio and Arena the atmosphere of a juried design exhibition. Use composition, real work, readable hierarchy and considered typography to distinguish them. Keep keyboard access, thumb-friendly controls, visible focus, readable contrast and a useful first screen on a small phone. Use original programme-specific visuals with documented permission. Keep showcase/client art in its approved portfolio context.

## 3. Connect identity, database and private files

Keep the three existing applications. Extend the existing Firebase Spark project for email/password and Google sign-in, Cloudflare Workers Free for the API, and D1 for relational records. Verify provider limits and hosting eligibility for a commercial studio before any remote deployment. Default to local Wrangler D1 and test storage during development. For a strict zero-cost hosted pilot, evaluate the existing private Supabase Storage Free adapter, including storage, egress and inactivity limits. Leave billable services disabled. Apply upload and usage caps, show a useful quota message, and keep draft work recoverable when a cap is reached.

Wire the public site's gitignored local environment to the same Firebase project and local Worker as the console. Use the actual public environment variable names in the repo. Expose only browser-safe Firebase configuration and the API base URL. Surface the active backend in developer diagnostics. Test the Worker path explicitly and retain a deliberate local fallback for development. A Worker outage must produce an honest service state in hosted mode. Keep mail credentials, HMAC keys, storage credentials and decryption keys server-side.

Audit existing D1 tables before adding migrations after 0010. Add only the missing fields, events, constraints and indexes. Protect the links between Firebase UID, programme membership, submissions, keys and certificates. Use atomic writes for transitions and uniqueness constraints for handles, active enrolments, credentials, awards and notification events as appropriate. Rehearse migrations on an isolated copy. Reconcile counts, relationships, legacy IDs, consent flags and certificate validity, then prove restoration from backup. Use synthetic records for shared staging by default.

## 4. Rebuild Society around one student's journey

1. **Discover and apply.** Present real courses, syllabus, learning mode, expected work, eligibility, intake status, available dates and approved pricing. Show open, full, closed and upcoming states. Require only the fields needed for that intake. Record the applicable terms/privacy versions. Give the applicant a receipt and a clear status page.
2. **Sign in and identify.** Preserve each existing unique `stu-xxxxx@pms` handle and legacy reference. Issue new handles server-side with a unique constraint and collision retry. A student ID is a display identifier. Firebase establishes identity. The Worker checks ownership and membership on every personal operation.
3. **Admit and assess.** Keep entrance exams distinct from practice. The server controls eligibility, time, attempts, question assignment and grading. Restore an in-progress attempt after refresh with its original deadline. Explain pending review, acceptance, waitlisting, rejection and the next available action. Restrict staff overrides to authorized roles and keep an audit record.
4. **Issue private access.** Retain the unique `PMS-STU-` key format and the existing cryptographic generator/HMAC mechanism. Scope each key to its intended enrolment. Show a new key once in the authenticated portal and subsequently show only a mask. Rate-limit verification. Recovery uses verified identity, rotates the key and invalidates its predecessor atomically. Keep raw keys out of email, URLs, logs, analytics and support exports.
5. **Make the portal easy to use.** On mobile, the first screen should answer “Am I admitted?”, “What do I do next?” and “Where did I leave off?” Put one context-sensitive action first, such as Resume exam, Continue lesson, Submit coursework or Download certificate. Include the credential kit, lessons, progress, assessment feedback, authorized live-class links and notifications. Handle empty, loading, retry, offline and expired-session states without losing saved work. Verify that one student cannot retrieve another student's record or files.
6. **Award automatically.** Put each course's eligibility rule on the server. When the final required event commits, including reviewer approval where the course requires it, issue one active certificate for that enrolment and award version. Reuse the existing PDF/QR implementation. Handle refreshes, retries and simultaneous completion events. Show the student's approved name, course, issue date, studio issuer and opaque verification reference on a printable, unwatermarked certificate. Link the QR to the configured verification page. The public lookup returns only the approved verification fields and status. Keep contact details and scores private. Test download, QR scan, correction, reissue and revocation, including verification of the old reference.

## 5. Rebuild PixelMint Creative Arena for human-created work

Rename the public programme **PixelMint Creative Arena**. Implement it as a human-created, human-judged competition. Remove AI-generation features, AI prompting, AI scoring and AI Arena marketing across homepage cards, routes, CMS defaults, metadata, briefs, emails, FAQs, rules and console labels. Keep stable URLs, database IDs, entrant handles and historical records. If earlier entries followed different rules, preserve their original policy version and moderation history. Review existing imagery and its provenance before presenting anything as entrant work. For new Arena visuals use studio-made photography, hand-designed graphics or permissioned human-created artwork.

Build the journey end to end. A visitor browses an original human-authored brief, schedule, allowed tools, deliverables and judging rubric. A verified entrant registers, agrees to the rules, receives a unique `arena-xxxxx@pms` ID and receipt, and sees their brief, deadline and next step in a private entrant pass. Require confirmation of original human authorship and disclosure of licensed assets. Use human review for disputed cases, with a way to respond or appeal.

Support private draft upload, validation of actual file type and size, accessible preview, confirmation, deadline enforcement and a submission receipt. Explain when replacements are allowed. Keep originals private. Give authorized reviewers a moderation queue and a human-scored rubric. Let staff request changes, record a reason, finalize results and publish approved awards. Public gallery items require both moderation approval and publication consent. Display only the approved attribution or safe creator handle. Keep private jury notes separate from entrant-visible feedback. Never invent winning entries, testimonials, dates or rankings.

## 6. Deliver professional welcome emails and connect the studio inbox

Extend `worker/src/notifications/service.ts` and inspect the existing talent mail flow before adding a second sender implementation. Use **pixelmintstudiomvs@gmail.com** as the studio reply address and operational inbox. Send each applicant or entrant their own message. Send the studio a separate minimal notification with an authenticated console link. Keep recipients private.

Use a configured provider-verified sender on a domain the studio controls, with display name **PixelMint Studio MVS**. Remove any invented sender-domain fallback. If the studio currently has only its Gmail address, keep local email preview/outbox working and document the exact owner action needed for real delivery. Never impersonate Gmail through a third-party sender. Keep local tests in capture mode. Require my approval before sending real test mail or contacting real members.

| Trigger | Subject and information the recipient needs |
| --- | --- |
| Society application committed | “We received your PixelMint Society application” with first name, course, application reference, current status and a link to check it. |
| Society enrolment confirmed | “Welcome to PixelMint Society” with student ID, course, one portal button, and the correct first action for that student's state. |
| Arena registration committed | “Welcome to PixelMint Creative Arena” with entrant ID, challenge, brief link, confirmed deadline with timezone, and the entrant-pass button. |
| Submission or award confirmed | Relevant submission receipt, decision or certificate-ready notice with a private portal link and support address. Announce an award only after authorized finalization. |

Design mobile-readable HTML and plain-text versions in the studio voice. Use a clear subject, one primary action, useful fallbacks, the studio signature and no third-party promotional watermarks. Keep sensitive attachments, access keys, private meeting URLs and exam answers in the authenticated portal.

Record an in-app notice and transactional outbox event with the business change. Use a unique key per event and recipient, provider idempotency where available, bounded retries and staff-visible retry controls. Verify webhook signatures and deduplicate callbacks. Distinguish queued, accepted by provider, delivered to recipient server, bounced and failed. A successful API call cannot prove inbox placement. When email is unavailable or capped, keep enrolment successful and preserve the pending message. Test duplicate registrations, concurrent retries, quota exhaustion, outage, bounce, webhook replay and reply routing. Use an owner-approved mailbox for the final delivery and reply test.

## 7. Bring privacy, terms and FAQs into the journeys

Update the site-wide and programme-specific policies from the implemented data flows. Explain what is collected, purpose, providers, staff access, retention and deletion, account recovery, certificate verification, artwork rights, gallery opt-in/withdrawal, and how to contact the studio. Separate necessary service notices from optional marketing. Keep media publication consent separate from enrolment. Record policy version and acceptance time. Document any rules for minors, fees/refunds, deadlines, prizes, judging, appeals and disqualification for owner review. Flag unresolved decisions and keep affected intakes closed until approved.

Add concise, accessible FAQs where people need them. Society should cover application vs admission, student ID vs private key, recovery, exams, progress, class access and certificates. Arena should cover allowed tools, originality, file limits, deadlines, replacing work, judging, gallery consent, results and appeals. Explain missing mail and provide an in-app fallback for both programmes. Source changing dates, limits and course rules from the same configuration as the forms.

## 8. Verify before handoff

- Measure before and after on the homepage, both programme landing pages and authenticated portals. Target LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1 at the 75th percentile when field data exists. Record local mobile lab measurements separately. Optimize artwork, font loading, offscreen animations and route-specific JS. Test keyboard navigation, visible focus, reduced motion, zoom and narrow touch screens.
- Run the repo's actual lint, typecheck, build, migration and test commands for all three projects. Exercise real browser journeys with synthetic accounts for two different students, an entrant and appropriately scoped staff. Test the local Worker/D1 path and the legacy fallback separately. Cover multiple tabs, network loss, expired sessions, duplicate events, simultaneous certificate issuance and closed deadlines.
- Test that unapproved gallery items, private uploads, student email, raw keys, staff notes, sealed applications and exam answers never leak into public APIs, HTML exports, static assets, sitemaps or logs. Verify certificate revocation, signed-file expiry, staff-role removal, and the verified-and-published CMS gate. Verify backups by restoring a copy.
- Deliver updated status, architecture, database, workflow and deployment docs. Include a free-tier budget, tested limits, local startup commands, staging checklist, migration/rollback procedure, screenshots at desktop and mobile widths, test results and the exact remaining owner actions. Report each as local verified, staging verified, awaiting configuration or awaiting approval.
- Finish locally first. Before remote infrastructure, present the proposed free plans, quotas, sender-domain requirements, storage choice and migration dry run. Obtain my approval for remote provisioning, uploading real records, paid features, enabling real email, opening intake or publishing either frontend. Keep credentials out of chat, Git and screenshots.
