
## Owner Identity (mandatory for all outbound communications)

- The owner's name is **Obdul Reid** — spelled O-B-D-U-L. Never "Abdul", never any other variant.
- Any email, letter, signature, or message signed on behalf of the owner MUST use "Obdul Reid". Verify the spelling before sending.
**Exception per owner directive 2026-12-21 (FINAL):** marketing, drip, nurture, welcome, and cold-outreach email NEVER uses the owner's name — signatures are always the brand/team voice ("The <Brand> Team" or a role account). "Obdul Reid" appears only on messages the owner personally writes or explicitly approves as a specific one-off. When in doubt, use the team voice.


<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## SMS / Phone Authentication Providers

**Never use Twilio.**

### Direct SMS
- Use the Telnyx API (`https://api.telnyx.com/v2/messages`) for direct SMS/MMS.
- Env vars: `TELNYX_API_KEY`, `TELNYX_FROM_NUMBER`

### Phone OTP / Verification
- Telnyx remains the default backend-driven OTP provider.
- **Firebase Phone Authentication** may be used as an alternative for phone verification (especially when Telnyx is cost-prohibitive). It handles SMS delivery and reCAPTCHA client-side and is verified server-side with `firebase-admin`.
- Backend env var: `FIREBASE_SERVICE_ACCOUNT` (single-line service-account JSON)
- Frontend env vars: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`

## Multi-Agent Coordination (mandatory)

- **Before starting any task, read `.devin/AGENT_STATE.md`** — active claims, recent landings, blockers.
- **Check `.devin/OWNER_FLAGS.md` + `.devin/OWNER_TASKS.md`** — the owner posts live issues and assigns tasks there from the command center (`opsbox`); treat new lines as priority work. FLAGS is read-only (sync overwrites — record actions in AGENT_STATE.md); for TASKS mark done lines `- [x]` so the sync reports completion.
- **Human-blocked?** append one line to `.devin/NEEDS_HUMAN.md` (`- <date> | <blocked> | needs: <action> | ref:`) — the owner's command center surfaces these as an action inbox; completed items get `[x]` on sync.

# Project Standardization

This project follows the standardization patterns defined in `docs/STANDARDIZATION_GUIDE.md` based on the Prime project architecture.

## Package Manager: pnpm

This project uses **pnpm** as the package manager (NOT npm or yarn).

**Requirements:**
- Node.js >= 22.0.0
- pnpm >= 9.0.0 (prefer 9.15.5)

**Always use pnpm commands:**
- `pnpm install` - Install dependencies
- `pnpm run dev` - Run development
- `pnpm run build` - Build project
- `pnpm add <package>` - Add dependency
- `pnpm add -D <package>` - Add dev dependency

**Never use npm or yarn commands.**

## Deployment Architecture

The project uses **Cloudflare Workers** for the frontend and a **Cloudflare tunnel → PM2** setup for the backend API (Oracle Cloud free-tier box). **Render and Railway are retired; opsbox is retired as the API host.**

### Frontend: Cloudflare Workers (OpenNext)
- **Frontend** (`settle-web`) deploys to Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`)
- **Account:** Settleinpeacenow@gmail.com (`23b969235059f30399650fc6ae16b77a`)
- **Worker:** `settleinpeace` — serves `https://settleinpeace.settleinpeace.workers.dev`
- **workers.dev subdomain:** `settleinpeace`
- **Runtime:** `nodejs_compat`, compatibility date `2025-01-01`
- **Deploy commands:** `cd settle-web && pnpm cf:build && pnpm cf:deploy`
- **Config files:** `wrangler.jsonc`, `open-next.config.ts`, `scripts/cf-build.sh`
- **OpenNext adapter:** `@opennextjs/cloudflare` (replaces deprecated `@cloudflare/next-on-pages`)
- **Next.js version:** 16.3.5 (required by OpenNext adapter >=16.3.3)
- **Worker secrets:** Firebase env vars set via Cloudflare API (`PUT /accounts/.../workers/scripts/settleinpeace/secrets`)
- **API token:** Stored in env var `CLOUDFLARE_API_TOKEN` for deploy (never commit)

### Backend: Oracle Cloud via Cloudflare tunnel + PM2
- **API service** — `api.settleinpeace.com` → cloudflared (tunnel `a202a286-ecde-43a3-89d3-64f481763d43`) → `localhost:4025` on the oracle host → PM2 `settle-api`
- **Host** — `ssh oracle-arm-opc` (SSH alias, opc user on the ARM box — **canonical prod since 2026-12-04**; the older `oracle` x86 alias is a stale legacy copy, do NOT deploy there); app dir `/home/opc/apps/Settle/settle-api`; env in `.env` there (NOT local repo `.env`)
- **Deploy** — `cd settle-api && pnpm build`, then `rsync -az --delete dist/ oracle-arm-opc:/home/opc/apps/Settle/settle-api/dist/` and `ssh oracle-arm-opc 'export PATH=/home/opc/runtime/node/bin:/usr/bin:/bin:/usr/sbin:/sbin && pm2 restart settle-api'` (never `pm2 restart --update-env` — it clobbers PATH). Verify by grepping deployed content (md5/grep on-box), never by trusting rsync exit codes. **Migrations do NOT auto-run at boot** — apply with `migration:run` or manual SQL + migrations-ledger insert.
- **Health check** — `/health` on `:4025` returns 200 with `db: connected` (NOT `/api/health` — that 404s); verify via `ssh oracle-arm-opc 'curl -s localhost:4025/health'` or `https://api.settleinpeace.com/health`
- **Database** — external PostgreSQL via `DATABASE_URL` in the oracle `.env`
- **Oracle Cloud** — **LIVE since 2026-11-04** (deployed commit `df06f7b`); oracle is prod — opsbox is RETIRED as the API host
- **Render / Railway — RETIRED.** `render.yaml`/`railway.toml` removed; do not deploy or configure them

### Alternative: Railway (backend API)
- **API service** — built from `settle-api/`, uses `railway.toml` at repo root with the repo-level `Dockerfile`
- The database is the same external PostgreSQL instance configured via `DATABASE_URL`

### Legacy: Cloudflare Pages static export (not used)
- Set `CF_PAGES=1` or `OUTPUT_EXPORT=1` during the build to enable static export (`output: "export"` in `settle-web/next.config.ts`)
- Use `public/_redirects` and `public/_headers` for redirects and headers
- Superseded by the OpenNext Workers deployment above

## Port Assignments

**Development Port Assignments:**
- **Frontend (settle-web)**: Port 3025
- **Backend (settle-api)**: Port 4025

**Production URLs:**
- **Frontend**: `https://settleinpeace.settleinpeace.workers.dev` (or custom domain)
- **Backend**: `https://api.settleinpeace.com` (oracle → PM2 via Cloudflare tunnel)

**Environment Variables:**
- `NEXT_PUBLIC_API_URL`: Backend API URL for frontend
- `DATABASE_URL`: PostgreSQL connection string for backend
- `JWT_SECRET`: JWT secret for token generation
- `JWT_REFRESH_SECRET`: JWT refresh token secret

## Key Patterns

1. **Shared SDK**: Use `@settle/shared-sdk` for authentication, API clients, and types
2. **Authentication**: Follow the flows documented in `docs/FLOWS.md`
3. **API Responses**: Profile responses are flat (not nested under `user` object)
4. **Token Storage**: Web uses localStorage, mobile uses AsyncStorage
5. **Health Endpoints**: `/health` and `/` for tunnel/PM2 health checks
6. **File Storage**: Use local volumes or S3-compatible services

## Critical Files to Read Before Changes

- `docs/FLOWS.md` - Authentication flows, API shapes, critical gotchas
- `docs/STANDARDIZATION_GUIDE.md` - Standard patterns across projects
- `docs/DATABASE_STORAGE_ARCHITECTURE.md` - Database and storage architecture
- `packages/shared-sdk/` - Shared authentication and API utilities

## macOS Metadata Files Prevention

This project has comprehensive, permanent protection against macOS metadata files (._*):

### Prevention Layers

1. **Git hooks**: Multiple hooks prevent ._ files from being committed or pushed
2. **Auto-cleanup**: Hooks automatically clean ._ files on commit, checkout, and merge
3. **Git ignores**: All .gitignore files exclude ._ patterns and other macOS metadata
4. **Cleanup command**: Run `pnpm run clean:mac-files` to manually clean
5. **macOS config**: Run `./scripts/configure-macos.sh` to reduce ._ file creation at system level

### Git Hooks

- **pre-commit**: Blocks ._ files from being committed and auto-cleans them
- **post-commit**: Auto-cleans ._ files after commit
- **post-checkout**: Auto-cleans ._ files after checkout
- **post-merge**: Auto-cleans ._ files after merge
- **pre-push**: Blocks ._ files from being pushed

### System Configuration

Run `./scripts/configure-macos.sh` to configure macOS to prevent ._ file creation:
- Disables ._ files on network volumes
- Disables ._ files on USB drives
- Disables ._ files on external drives
- Disables Spotlight indexing for external drives

### Manual Cleanup

If you encounter ._ files, run:
```bash
pnpm run clean:mac-files
```

The git hooks will automatically prevent them from being committed and clean them on every git operation.

## Browser Automation (mandatory)

- **Brave only — never Chrome/Chromium.** Playwright/Puppeteer must launch `executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'` (no Chrome channel/Chrome-for-Testing). Clone the Brave profile to a temp dir for sessions; never use the live profile while Brave is running; delete clones after use.


## Portfolio service ownership (owner directive 2026-12-26, FINAL)

- **Notyced** owns marketing/SEO/lead-gen portfolio-wide. **ClipStakes** owns the creative engine — video creation, voice creation, media generation. **HQ** (`/Volumes/Os_Sites/HQ`) is the neutral accounting department.
- **This project is a CLIENT of both.** Never build marketing or creative machinery in-house — order it through the owning department.
- **Nothing is free.** Cross-project services are recorded in `/Volumes/Os_Sites/HQ/accounting/intercompany.jsonl` at `/Volumes/Os_Sites/HQ/accounting/rate-card.md` prices — agents completing cross-project work append the entry as part of the work (invoke the `accountant` skill). Each project's own books: `HQ/accounting/ledgers/<project>.jsonl`.

## Database migrations: RLS is part of table creation (security rule, 2026-12-28)

Every migration that creates a table MUST include `ALTER TABLE "<name>" ENABLE ROW LEVEL SECURITY` in the same migration. Context: Supabase projects pre-grant full CRUD to the anon/authenticated roles on new tables, so a table without RLS is world-writable the moment it exists. Three fleet databases were found exposed on 2026-12-28 (51 tables total) — all fixed; never ship a new one. The backend is unaffected (connects as postgres owner role, which bypasses RLS). If a table genuinely needs anon/authenticated access, write explicit policies — never leave RLS off.

## Facebook group posting identity (owner directive 2026-12-29, FINAL)

- **NEVER post or comment in the Build Business Credit Facebook group as the owner's personal profile "Obdul Reid" — the SIP (Settle In Peace) profile ONLY.** SIP is the admin/top-voice identity there.
- Facebook's composer defaults to the personal profile ("You're commenting as …"). Any automation MUST verify/switch the active identity to the Settle In Peace profile BEFORE typing or submitting — every single time, including comments and replies.
- General principle: brand profiles speak for brands; the owner's personal profile is never the automation identity on any platform.
