# PIXELMINT STUDIO MVS — PLATFORM REBUILD STATUS

Branch: `feat/pixelmint-platform-rebuild` (inside `studio-site/`)

## Completed Phases
- **Phase 0 — Backup & Architecture**: Backup of existing `community.sqlite` stored under `../.mint-helpers/backups/2026-11-28/`; architecture (`ARCHITECTURE.md`), schema (`DATABASE.md`), and security model (`SECURITY.md`) established.
- **Phase 1 — Media Audit & Cleanup**: 236/236 verified portfolio assets wired through `content/media.manifest.json`, zero broken images.
- **Phase 2 — Public Website Rebuild (Project A)**: All public routes built (`/` with 3D IslandPavilion zoom/parallax hero and clean section cadence, `/services`, `/work`, `/showcase`, `/about`, `/society`, `/arena`, `/contact`, legal drafts) + `vercel.json`.
- **Phase 3 — Cloudflare Worker, D1 Schema & Lossless SQLite Migration**:
  - `worker/` package built with Hono + strict TypeScript + `jose` Firebase JWKS verification + 6-role RBAC + CSPRNG `PMS-STU-` HMAC access keys + server-authoritative exam timer & auto-grading + pluggable R2/Supabase/Memory storage + pure-Worker `%PDF-1.4` certificate + QR generator + notification pipeline.
  - 9 versioned D1 migrations (`worker/migrations/0001..0009`) + idempotent `worker/scripts/seed.mjs` + lossless `worker/scripts/migrate-from-sqlite.mjs` + `worker/API.md` + `worker/wrangler.toml.example`.
  - Audited against local SQLite D1 shim (`node:sqlite`, `PRAGMA foreign_keys = ON`) and an isolated copy of `community.sqlite`.
- **Phase 4 — PixelMint Console (`console/`, Project B)**:
  - Self-contained Next.js 16 static export application (`console/` -> Vercel Root Directory `console`), protected with `X-Robots-Tag: noindex, nofollow, noarchive`, Firebase Email/Password + Google Auth, first-time Owner `SUPER_ADMIN` bootstrap, and client + server RBAC verification.
  - Full operational modules: Operations Overview (`/`, live D1 counts & CSV export), Society & Students Timeline (`/society/`, documents, exam overrides, access key issuance/revoke, coursework approval, in-app notices), Access Keys & Certificates Registry (`/certificates/`, PDF/QR download, revoke/reissue), Courses & Exams Authoring (`/courses/`), AI Arena Moderation & Results (`/arena/`), Website CMS with verified-only testimonials/statistics gate (`/cms/`), Inquiries & Sealed Talent Inbox (`/inquiries/`), and RBAC Team Management + Immutable Audit Trail (`/admins/`).
- **Phase 5 — Website Cutover: Society, Arena, Contact & Firebase Auth Integration (`studio-site/`)**:
  - Added browser Firebase Web SDK integration (`src/lib/firebase-client.ts`), reusable sign-in/up component (`src/components/programmes/MemberAuthPanel.tsx`), and dual-mode Worker/local API layer (`src/components/WorkerCommunityFlow.tsx`).
  - Connected Society registration + optional doc upload, server-timed exams, access key verification & lost-key recovery, lesson progress, assessments, PDF/QR certificate download, public `?ref=` verification, Arena brief registration + multipart image upload + moderated gallery/results, Contact planner submission, and Console pointer on `/studio/review/`.
  - Added `DEPLOYMENT.md` covering Vercel A/B deployments, Worker secrets, D1 migrations, R2 vs Supabase Free, and D1 Time Travel rollback.
- **Phase 7 — Integration, E2E QA & Documentation (`tests/`, `worker/test/`, `WORKFLOWS.md`)**:
  - Verified full end-to-end Society lifecycle, Arena moderation/results lifecycle, Contact/CORS production guards, certificate PDF/QR lifecycle, responsive viewport/asset integrity across all exported static routes (`studio-site/out/` & `console/out/`), and live Worker local health (`http://127.0.0.1:8787/api/v1/health`).
  - Added `WORKFLOWS.md` with Mermaid Student Enrollment state diagram, Certificate verification sequence, and free-tier quota reference.

## Pending Owner Actions / Approvals Before Phase 8 Remote Deployment
1. **D1 Database Provisioning (`bc74bf0241a722c9c86261fd7fc51fd1`)**: Confirm creating remote `pixelmint-studio-db` and `pixelmint-studio-db-staging` via `wrangler d1 create` and pushing migrated `community.sqlite` snapshot.
2. **Object Storage Option**: Choose **Cloudflare R2** on `bc74bf...` (requires payment method on file; $0 within 10 GB) **or** **Supabase Storage Free** (`1 GB`, zero card, server-only service key).
3. **Production Deployment Approval (Phase 8)**: Confirm deploying Worker API (`pixelmint-studio-api`) on Cloudflare + Project A (`studio-site`) and Project B (`console`) as separate projects on Vercel (`mohdanas53n-4921`).
