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

## Pending Owner Actions / Approvals Before Remote Deployment
1. **D1 Database Provisioning (`bc74bf0241a722c9c86261fd7fc51fd1`)**: Confirm creating remote `pixelmint-studio-db` and `pixelmint-studio-db-staging` via `wrangler d1 create` and migrating `community.sqlite` data.
2. **Object Storage Option**: Choose **Cloudflare R2** on `bc74bf...` (requires payment method on file; $0 within 10 GB) **or** **Supabase Storage Free** (`1 GB`, zero card, server-only service key).
3. **Firebase Spark Project**: Create dedicated Firebase Spark project (`pixelmint-studio`) under `mohdanas53n@gmail.com` (Email/Password + Google Sign-In enabled) and provide the 4 public `NEXT_PUBLIC_FIREBASE_*` keys + `OWNER_BOOTSTRAP_EMAIL`.
4. **Final Deployment & Handover (Phase 6+)**: Populate `.env.local` / Vercel & Cloudflare secrets, deploy Worker (`wrangler deploy`), deploy Website & Console to Vercel, bootstrap `SUPER_ADMIN`, and run end-to-end production QA.
