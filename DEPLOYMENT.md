# PIXELMINT STUDIO MVS — DEPLOYMENT, BACKUP & ROLLBACK GUIDE

**Platform Components**:
1. **Project A — Public Website (`studio-site/`)** -> Vercel (`Root Directory = .`, Framework = Next.js static export)
2. **Project B — PIXELMINT CONSOLE (`studio-site/console/`)** -> Vercel (`Root Directory = console`, `X-Robots-Tag: noindex`)
3. **API Backend (`studio-site/worker/`)** -> Cloudflare Workers (`pixelmint-studio-api` on account `bc74bf0241a722c9c86261fd7fc51fd1`)
4. **Database & Auth** -> Cloudflare D1 (`pixelmint-studio-db`) + Dedicated Firebase Auth Spark (`pixelmint-studio`) + R2 or Supabase Storage Free.

> **Strict Account Isolation**: Never target Cloudflare account `06fbb6f8b2e1e65612347252ea10574c` or any `archi-draft-*` database/bucket.

---

## 1. Initial Provisioning Checklist (Free Tier)

### A. Cloudflare D1 Database & Worker (`studio-site/worker/`)
1. Copy `worker/wrangler.toml.example` -> `worker/wrangler.toml`.
2. Create dedicated PixelMint databases on account `bc74bf0241a722c9c86261fd7fc51fd1`:
   - `npx wrangler d1 create pixelmint-studio-db`
   - `npx wrangler d1 create pixelmint-studio-db-staging`
3. Paste returned `database_id` values into `worker/wrangler.toml`.
4. Apply migrations + initial seed + lossless import of local `community.sqlite`:
   - `npx wrangler d1 migrations apply pixelmint-studio-db --remote` *(applies `0001..0012`)*
   - Set non-secret vars in `worker/wrangler.toml`:
     - `PUBLIC_SITE_URL`, `CONSOLE_URL`, `PUBLIC_VERIFY_BASE_URL`
     - `OFFICIAL_STUDIO_EMAIL = "pixelmintstudiomvs@gmail.com"`
     - `EMAIL_FROM` *(must match your Resend-verified DNS domain, e.g. `PixelMint Studio MVS <notifications@yourdomain.com>`)*
   - Set encrypted Worker secrets (never committed to Git):
     - `npx wrangler secret put ACCESS_KEY_PEPPER` (random 64+ hex chars)
     - `npx wrangler secret put TALENT_INBOX_PRIVATE_KEY` (RSA-OAEP-256 private JWK JSON for sealed `#team` intake)
     - `npx wrangler secret put OWNER_BOOTSTRAP_EMAIL`
     - `npx wrangler secret put TURNSTILE_SECRET_KEY`
     - `npx wrangler secret put RESEND_API_KEY`
     - `npx wrangler secret put RESEND_WEBHOOK_SECRET` *(Svix signing secret for `/api/v1/webhooks/email`)*
     - `npx wrangler secret put SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` *(if `STORAGE_PROVIDER = "supabase"`)*
5. Verify DNS SPF/DKIM/DMARC records in Resend and point delivery webhook to `https://<worker>/api/v1/webhooks/email`.
6. Deploy Worker: `npx wrangler deploy`.

### B. Firebase Spark Authentication (`pixelmint-studio`)
1. Create Spark project `pixelmint-studio` under owner account (`mohdanas53n@gmail.com`).
2. Enable **Email/Password** and **Google** providers. Add Vercel Website + Console domains to Authorized Domains.
3. Add only public `NEXT_PUBLIC_FIREBASE_*` keys to Vercel Project A (`studio-site/`) and Project B (`console/`).

### C. Vercel Projects A & B
- **Project A (Website)**: Root Directory `.` -> set `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_CONSOLE_URL`, `NEXT_PUBLIC_COMMUNITY_API=https://<worker>/api/v1`, `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
- **Project B (PIXELMINT CONSOLE)**: Root Directory `console` -> set `NEXT_PUBLIC_CONSOLE_URL`, `NEXT_PUBLIC_PUBLIC_SITE_URL`, `NEXT_PUBLIC_COMMUNITY_API=https://<worker>/api/v1`, `NEXT_PUBLIC_FIREBASE_*`.
- **First Owner Sign-In**: Open Console URL, sign in with `OWNER_BOOTSTRAP_EMAIL`, click **Bootstrap Owner Access** once to mint the initial `SUPER_ADMIN` role.

---

## 2. Backup, Restore & Rollback Procedures
- **D1 Time Travel (Free Plan, 7-day window)**:
  - Check restore bookmark: `npx wrangler d1 time-travel info pixelmint-studio-db`
  - Restore prior point-in-time: `npx wrangler d1 time-travel restore pixelmint-studio-db --timestamp=<ISO_TIMESTAMP>`
- **Local Pre-Rebuild Snapshot**: Preserved untouched under `../.mint-helpers/backups/2026-11-28/`.
- **Worker Rollback**: `npx wrangler rollback` inside `studio-site/worker/`.
- **Frontend Rollback**: Promote any previous ready deployment inside Vercel Dashboard for Project A or Project B.


### First anniversary campaign

Apply D1 migration `0014_anniversary_orders.sql` before serving the new Worker. Set the Worker's `PUBLIC_SITE_URL` to the official HTTPS public website origin before issuing production cards. Each QR opens `/anniversary/verify/#PM1-...` on that origin. The website and console must both target the same Worker and database. Export and deploy the website, including the verification route, alongside the updated console.

A verified customer places one order through the homepage campaign. An owner opens **Website CMS → Anniversary order register**, checks scope and the agreed service fee with the customer, enters the signed order reference and confirms. Both actions must take place on 5 December 2026 IST. Confirmation issues the card atomically. Customers return to the homepage campaign to view the card, download the PNG or open verification. Owners can record redemption or revoke a card from the register. Cards remain eligible through the end of 5 December 2027 IST unless redeemed or revoked. Prior self-activated records are retained in their original table and never qualify automatically.
