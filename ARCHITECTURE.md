# PIXELMINT STUDIO MVS — SYSTEM ARCHITECTURE & FREE-TIER VERIFICATION

**Version**: Phase 1 Architecture Plan (`2026-11-28`)  
**Target Account Context**: Verified against logged-in CLI accounts (`Vercel: mohdanas53n-4921`, `Firebase: mohdanas53n@gmail.com`, `Cloudflare: bc74bf0241a722c9c86261fd7fc51fd1`).

---

## 1. End-to-End Topology Overview

```text
+-----------------------------------+      +------------------------------------+
|   PROJECT A: PIXELMINT STUDIO     |      |     PROJECT B: PIXELMINT CONSOLE   |
|   Vercel Hobby / Free             |      |     Vercel Hobby / Free (noindex)  |
|   studio-site/ (Next.js Export)   |      |     console/ (Next.js App Router)  |
|   Public Site, Society & Arena    |      |     Private Admin Operations App   |
+-----------------+-----------------+      +-----------------+------------------+
                  | HTTPS JSON + Bearer ID Token             |
                  | Strict CORS Allowlist + Turnstile        |
                  v                                          v
          +----------------------------------------------------------+
          |      CLOUDFLARE WORKER API (worker/, Workers Free)       |
          |  Hono + Web Crypto + jose JWKS Firebase Auth Verifier    |
          |  - Public Catalog / Published Content / Verify Register  |
          |  - Student Flows: Exam, Progress, Key Recovery, Certs    |
          |  - Admin RBAC: Console CRUD, Review, Keys, Certs, Audit  |
          +------------+-------------------------------+-------------+
                       |                               |
                       v                               v
        +------------------------------+  +--------------------------------+
        | CLOUDFLARE D1 (Free Tier)    |  | OBJECT STORAGE (Decision Gate) |
        | pixelmint-studio-db (new)    |  | Option A: Cloudflare R2 (Free  |
        | + staging DB (same account)  |  |  10 GB, requires card in Dash) |
        | Normalized 0001..0009 schema |  | Option B: Supabase Storage     |
        +------------------------------+  |  Free (1 GB, no card required) |
                                          +--------------------------------+
                       ^
                       | Identity Verification (50,000 MAU Free)
        +--------------+---------------+
        | FIREBASE AUTH (Spark Plan)   |
        | Dedicated PixelMint project  |
        | Email/Pass, Google, TOTP MFA |
        +------------------------------+
```

---

## 2. Official Free-Tier Verification & Billing Risk Audit (Verified 2026-11-28)

All provider quotas and billing rules below were checked against current official documentation. Free-tier terms can change; none are claimed permanently free. No paid plans or billing profiles will be enabled without explicit owner approval.

| Layer | Selected Service | Verified Current Free Quota | Card / Billing Requirement | Overage / Idle Behaviour & Trade-Offs |
| --- | --- | --- | --- | --- |
| **Frontend Hosting (Project A & B)** | **Vercel Hobby** (per Section 18) | **$0/mo**, `100 GB` Fast Data Transfer/mo, `10 GB` Fast Origin Transfer, `1M` CDN requests, `1M` Function invocations, `4 CPU-hrs`, `200` projects, custom domains supported | **No credit card** required for Hobby | Hard-pauses/throttles on overage (no surprise bills). **Policy Flag**: Vercel Hobby terms restrict Hobby accounts to *non-commercial, personal use*. **Closest Commercial Free Alternative**: Cloudflare Pages Free (`Unlimited` static bandwidth, `500` builds/mo, allows commercial use, **no card**; dynamic Functions share `100K req/day` Workers cap). |
| **API Runtime** | **Cloudflare Workers Free** (`bc74bf...`) | `100,000` requests/day, `10 ms` CPU time/invocation, `64 MiB` uncompressed bundle, `5` Cron triggers/account | **No credit card** required | Exceeding daily limit returns errors cleanly (no paid overage). `10 ms` CPU ceiling requires zero heavy Node polyfills (`jose` JWKS verification + light pure-JS PDF/QR assembly fit well within `<10 ms` CPU). |
| **Primary Relational Database** | **Cloudflare D1 Free** (`bc74bf...`) | `10` DBs max/account, `500 MB` max per DB, `5 GB` total storage, `5M` row reads/day, `100K` row writes/day, `50` queries/invocation, 7-day Time Travel | **No credit card** required | Free tier hard-fails on daily quota exhaustion instead of billing overages. **Audit Finding**: Account `bc74bf...` currently has `0` D1 DBs; Account `06fbb6...` contains only `archi-draft-*` DBs. We must **never** connect PixelMint to ArchiDraft's DB. |
| **File & Artifact Storage** | **Option A: Cloudflare R2** *(Preferred if card allowed)* OR **Option B: Supabase Storage Free** *(Zero-card alternative)* | **R2**: `10 GB`/mo, `1M` Class A writes, `10M` Class B reads, `$0` egress.<br>**Supabase Free**: `1 GB` bucket storage, `5 GB`/mo egress, `2` active projects | **R2**: **Requires a payment card** in CF Dashboard (`code: 10042` confirmed live).<br>**Supabase**: **No credit card required**. | **Trade-off**: Supabase Free projects auto-pause after **7 consecutive days of inactivity** unless kept warm (or replaced cleanly with R2 once enabled). Meanwhile, **Certificate PDFs** do not need permanent pre-stored objects if generated dynamically on-demand in the Worker from D1 `certificates` data + `qrcode`, leaving object storage strictly for Arena submissions & Society application documents (`<1 GB` initially). |
| **Authentication** | **Firebase Authentication (Spark Plan)** | `50,000 MAU`/mo free (Email/Password, Google Sign-In, Password Reset, Email Verification). TOTP Authenticator MFA supported via Identity Platform integration within Spark daily active caps (`3,000 DAU`), **0 SMS fees** if SMS MFA is avoided | **No credit card** required on Spark | SMS/Phone Auth & SMS MFA **always require Blaze billing** and incur per-SMS costs — **strictly excluded**. Use **Google Sign-In / Email+Password + Authenticator TOTP MFA** (with `3,000 DAU` Spark guard). Dedicated PixelMint Firebase project required (separate from `archi-draft`). |
| **Abuse Protection** | **Cloudflare Turnstile Free** | **Unlimited** solves/requests, `20` widgets max, `10` hostnames/widget, `7-day` analytics lookback | **No credit card** required | Completely free; protects registration, login, access-key verification, and certificate lookup alongside Worker IP/account rate limits. |
| **Transactional Email** | **Resend Free** (verified domain) + **D1 Outbox & Portal Inbox** | **Resend Free**: `3,000` emails/mo, `100` emails/day, `3` verified domains | **No credit card** required | Replies route to `pixelmintstudiomvs@gmail.com`. When unconfigured or running locally, messages record safely in `email_outbox` (`captured_local`) and `student_notifications`. Signed Svix webhooks update delivery/bounce telemetry and Console supports safe manual retries with idempotency keys. |

### Quota Exhaustion Behaviour
- **D1 / Workers daily read/write exhaustion**: API returns HTTP `503` JSON (`Retry later / service temporarily throttled`); public static pages served from CDN remain online and fast (`100%` unaffected).
- **Resend `100/day` limit reached**: Notifications still persist immediately in `student_notifications` (`email_status = 'deferred'`) and surface inside the Student Portal & PixelMint Console rather than silently failing or dropping student updates.
- **Turnstile / Auth failure**: Graceful inline fallback UI, zero blank screens, zero silent failures.

---

## 3. Monorepo / Repository Layout Adaptation (Section 17)

To protect every existing asset pipeline, Next.js static build, and working `2bc8f1f` studio component (`studio-site/` IS the Git root):

```text
studio-site/                         # GIT ROOT -> PROJECT A (Vercel Root: .)
├── public/                          # Brand badge, fonts, projects/, media/ (332 files), programmes/
├── content/                         # media.manifest.json & media.overrides.json
├── src/                             # Public Website + Society + Arena UI (Next.js 16 App Router, static export)
├── server/                          # Local dev/CI SQLite test runtime + JSON seed configs (kept for offline QA parity)
├── scripts/                         # asset ingest/check, media prep, static redirect post-build
├── tests/                           # Community & end-to-end flow integration tests
│
├── worker/                          # CLOUDFLARE WORKER BACKEND (deploy independently via Wrangler)
│   ├── src/                         # Hono routes, auth (jose), RBAC, D1 queries, storage adapter, PDF+QR cert generator
│   ├── migrations/                  # 0001_initial_schema.sql .. 0011_outbox_arena_society_v2.sql (+ SQLite migrator)
│   ├── test/                        # Worker/DB/security unit & integration tests (Miniflare / Node SQLite parity)
│   └── wrangler.toml.example        # Production & staging template (account: bc74bf..., DB: pixelmint-studio-db)
│
├── console/                         # PROJECT B: PIXELMINT CONSOLE (Vercel Root: console)
│   ├── src/app/                     # Self-contained Next.js 16 App Router Admin UI (noindex, Firebase Auth, RBAC)
│   ├── src/components/              # Dashboard, Student Timeline, Keys, Exams, Courses, Arena Moderation, CMS, Audit Logs
│   ├── vercel.json                  # X-Robots-Tag: noindex, nofollow + security headers
│   └── .env.example                 # Console build variables (strictly no server secrets)
│
├── vercel.json                      # Project A redirects (/index.html -> /, /*.html -> /*/) & security headers
├── ARCHITECTURE.md
├── DATABASE.md
├── SECURITY.md
├── PROJECT-STATUS.md
└── README.md
```

**Why Self-Contained `console/` Inside Existing Root**:
- Vercel Project B sets Root Directory = `console/`. Having `console/` self-contained guarantees clean isolated builds and zero cross-directory bundler issues on Vercel Hobby while sharing typed API contracts safely via build-verified schema parity tests.
- Keeps existing `/studio/review/` retired cleanly or replaced by an explicit redirect/admin pointer without exposing Console capabilities inside public navigation (`robots` & sitemap stay clean).

---

## 4. Environment Variable Plan (NAMES ONLY — ZERO SECRETS)

### A. Project A — Public Website (`studio-site/.env.example`)
- `NEXT_PUBLIC_SITE_URL` (Canonical domain, e.g. `https://pixelmintstudiomvs.com` or active Vercel URL)
- `NEXT_PUBLIC_COMMUNITY_API` (Cloudflare Worker base URL, e.g. `https://api.pixelmintstudiomvs.com/api/v1` or `*.workers.dev`)
- `NEXT_PUBLIC_CONTACT_ENDPOINT` (Worker contact/planner ingestion route `${NEXT_PUBLIC_COMMUNITY_API}/public/contact`)
- `NEXT_PUBLIC_FIREBASE_API_KEY` (Public Firebase web app key — never an admin credential)
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (Public Cloudflare Turnstile widget key)
- `ASSET_SOURCE_DIR` *(build-time local asset ingest only)*
- `FFMPEG_PATH` *(build-time local asset ingest only)*

### B. Project B — PixelMint Console (`console/.env.example`)
- `NEXT_PUBLIC_CONSOLE_URL`
- `NEXT_PUBLIC_PUBLIC_SITE_URL`
- `NEXT_PUBLIC_COMMUNITY_API` (Same Cloudflare Worker API URL as Project A)
- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`

### C. Cloudflare Worker (`worker/wrangler.toml.example` & `wrangler secret put`)
- **D1 Binding**: `DB` -> `pixelmint-studio-db` (production) / `pixelmint-studio-db-staging` (staging)
- **Storage Binding / Vars**: `STORAGE_PROVIDER` (`r2` or `supabase`), `STORAGE` (R2 Bucket binding if Option A enabled), `SUPABASE_URL` & secret `SUPABASE_SERVICE_ROLE_KEY` (only if Option B chosen — server-only!)
- **Non-secret `[vars]`**: `ENVIRONMENT` (`staging` | `production`), `ALLOWED_ORIGINS` (comma-separated exact origins of Website + Console), `FIREBASE_PROJECT_ID`, `PUBLIC_VERIFY_BASE_URL`, `OFFICIAL_STUDIO_EMAIL` (`pixelmintstudiomvs@gmail.com`), `ARENA_EMAIL_FROM`, `TALENT_EMAIL_FROM`
- **Cloudflare Encrypted Secrets (`wrangler secret put` only, NEVER in Git or `.env.example`)**:
  - `ACCESS_KEY_PEPPER` (HMAC/hash pepper for student access keys & signed upload/download URLs)
  - `TURNSTILE_SECRET_KEY`
  - `RESEND_API_KEY` *(optional; degrades cleanly to in-app queue if unset)*
  - `OWNER_BOOTSTRAP_EMAIL` *(exact owner email allowed to bootstrap first `SUPER_ADMIN` row if table empty)*
  - `TALENT_INBOX_PRIVATE_KEY` *(migrated PKCS8 RSA private key for sealed talent applications if retained)*

---

## 5. Redirect Strategy Across Hosts (Section 1)

Because Vercel ignores Netlify/CF Pages `_redirects`, `vercel.json` at `studio-site/vercel.json` + lightweight compatibility fallback scripts in `scripts/finish-export.mjs` handle all legacy routes:
- `/index.html` → `/` (HTTP `308`/`301`, plus lightweight client script/root check remapping `/index.html#team` → `/about/#team` and keeping `/index.html#process` → `/#process` cleanly!)
- `/about.html` → `/about/`
- `/services.html` → `/services/`
- `/work.html` → `/work/`
- `/showcase.html` → `/showcase/`
- `/contact.html` → `/contact/`

---

## 6. Pending Architectural Decisions for Owner Approval Before Phase 3 Production Provisioning

1. **Provision Dedicated PixelMint D1 Databases (`bc74bf0241a722c9c86261fd7fc51fd1`)**: Confirm creating `pixelmint-studio-db` and `pixelmint-studio-db-staging` on your Cloudflare account and migrating all existing data from `.mint-helpers/community-data/community.sqlite`. *(We will not touch any `archi-draft-*` DB on `06fbb6...`.)*
2. **Object Storage Choice**: Enable **Cloudflare R2** on `bc74bf...` (requires payment method on file in dashboard; `$0` within 10 GB) **OR** use **Supabase Storage Free** (`1 GB`, zero card, with 3-day Worker ping to prevent 7-day pause)? *(Certificate PDFs are generated deterministically inside the Worker with zero storage overhead regardless of choice.)*
3. **Vercel Hobby Commercial Policy Note**: Confirm proceeding with **Vercel Hobby** (`PixelMint Studio MVS` + `PixelMint Console`) for initial launch/testing, or switching Project A static hosting to **Cloudflare Pages Free** if commercial policy strictness is a concern.
4. **Firebase Auth Project**: Confirm creating a dedicated Spark Firebase project (`pixelmint-studio`) under `mohdanas53n@gmail.com` (separate from `archi-draft`), with Email/Password + Google Sign-In (+ optional TOTP MFA, zero SMS).
5. **Official Email Alignment**: Confirm keeping `pixelmintstudiomvs@gmail.com` as the single official email across `site.ts`, Talent inbox, and Notification settings.
