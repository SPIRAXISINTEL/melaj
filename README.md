# Melaj — Email Verification + Deliverability + Spam Testing Platform

**Melaj** is a full-stack, white-label email platform that combines what **MailVerifier 100K**
was (bulk verification) with the missing half: **pre-send deliverability analysis** and
**real inbox placement testing** — inspired by [happyDomain/happydeliver](https://github.com/happyDomain/happydeliver)
and powered by SMTP verification from [reacherhq/check-if-email-exists](https://github.com/reacherhq/check-if-email-exists).

```
┌────────────────────────────────────────────────────────────────────┐
│  Next.js Dashboard  (auth · contacts · campaigns · builder · A/B)  │
│  REST API           (verify · reports · inbox-lab · track · ...)   │
├───────────────┬───────────────┬───────────────┬────────────────────┤
│ Reacher       │ DNS Engine    │ Spam engines  │ EML / SMTP         │
│ SMTP verify   │ SPF·DKIM·DMARC│ Rspamd /      │ header parsing ·   │
│ MX·catch-all  │ MX·NS·black-  │ SpamAssassin  │ ARC/DMARC checks · │
│ disposable    │ lists·DNSBL   │ (+16-rule     │ LMTP-style receive │
│ role · risky  │               │  fallback)    │ from seed inboxes  │
├───────────────┴───────────────┴───────────────┴────────────────────┤
│  Redis + BullMQ (queues)   ·   D1 / PostgreSQL / SQLite (data)    │
└────────────────────────────────────────────────────────────────────┘
```

---

## Two analysis modes

### 1. Pre-send — *“will this campaign survive?”*
Gate any campaign behind an analysis run before it sends:

| Check | Source |
|---|---|
| Syntax · disposable · role · risky/undeliverable · catch-all · MX | **Reacher** (`REACHER_URL`) with builtin fallback |
| SPF / DKIM / DMARC / MX / NS records + reverse DNS | **DNS engine** (real DNS lookups) |
| Blacklists (Spamhaus ZEN, SpamCop, Barracuda, SORBS) | `zen.spamhaus.org` / `bl.spamcop.net` … |
| Spam score from the **actual rendered campaign** (pixel + click wrapping) | **Rspamd** → **SpamAssassin** → 16-rule heuristic fallback |
| Content analysis: subject length, links/images ratio, all-caps, spam phrases, missing unsubscribe | builtin |
| Headers: Authentication-Results parsing, ARC chain | builtin (mirrors happydeliver) |

Every run produces an **A–F deliverability report** (0–100, letter grades with per-factor
breakdown) — the same weighted grading model as happydeliver: `dns · authentication ·
spam · blacklists · content · headers`.

### 2. Inbox testing — *“where does it actually land?”*
Send a copy of your campaign to your **own seed accounts** (Gmail, Outlook, Yahoo, AOL …),
then upload the received `.eml` from each mailbox → headers, authentication results and
spam-assassin/rspamd verdicts are extracted and combined into the same A–F report with a
placement verdict (`inbox / promo / spam / junk`).

> Rspamd/SpamAssassin alone can only detect spam signals — they cannot guarantee what
> Gmail or Microsoft will do. Real seed tests + reputation data close that gap.

---

## Monorepo layout

```
melaj-monorepo/
├── apps/web/               @melaj/web — Next.js 15 App Router dashboard + REST API
│   ├── app/(app)/          verify · inbox-lab · reports · campaigns(+builder) …
│   ├── components/         drag-drop email builder, report cards, pre-send gate …
│   └── lib/                db drivers, auth, SMTP send + tracking, queue adapters
├── packages/db/            @melaj/db — portable schema (schema.sql = D1 + SQLite,
│   └── scripts/gen-schema.cjs   schema.postgres.sql = PostgreSQL) + driver layer
├── packages/engines/       @melaj/engines — verify · dns · spam · eml · report ·
│   └── src/                smtp · tracking (zero Next.js dependencies)
├── services/worker/        @melaj/worker — BullMQ consumers (webhooks, send, verify,
│   └── src/                inbox analysis) + CLI entry
├── Dockerfile              multi-stage node:20-slim build
├── docker-compose.yml      web · worker · redis · reacher · rspamd · spamassassin
│                           · mailpit · (postgres profile)
└── apps/web/wrangler.toml  Cloudflare Workers config (@opennextjs/cloudflare)
```

---

## Quick start

### A. Local, zero infrastructure (SQLite + built-in engines)
```bash
npm install
npm run dev            # → http://localhost:3000
# login: demo@melaj.app / demo1234
```
Boots with **graceful fallbacks**: no Reacher → builtin verifier · no Rspamd/SpamAssassin →
16-rule heuristic · no Redis → inline jobs table. First boot creates the SQLite database,
seeds demo data (4 lists / 1,600 contacts / 8 campaigns …) and runs schema migrations.

### B. Full stack with real engines (Docker)
```bash
docker compose up -d --build
# web on :3000 · Mailpit UI on :8025 (real SMTP flow + open/click tracking)
# reacher :8080 · rspamd :11334 · spamassassin :783 · redis internal
docker compose --profile postgres up -d   # + set DATABASE_URL / DB_DRIVER=postgres
```

### C. Cloudflare Workers + D1  *(the `wrangler.toml` in `apps/web/` has the same steps)*

> **Requirements:** Node **≥ 22.19** (wrangler 4.x needs it) and ≥ 4 GB RAM for the
> worker-bundling step. Your D1 database **melaj** (lowercase) is already wired in `wrangler.toml`
> (`e6331155-19be-4afc-a3f9-cc52ec7c65a5` — name always lowercase `melaj`).

```bash
cd apps/web

# 1. create the schema (packages/db/schema.sql — written for D1; verified against
#    the local D1 engine with `wrangler d1 execute melaj --local`)
npx wrangler d1 execute melaj --remote --file=../../packages/db/schema.sql

# 2. R2 bucket for white-label logo uploads
npx wrangler r2 bucket create melaj-assets

# 3. session secret (generate: openssl rand -base64 32)
npx wrangler secret put MELAJ_SECRET

# 4. build & deploy (scripts are already in apps/web/package.json)
npm run deploy

# 5. bind your domain
npx wrangler custom-domain add melaj.example.com
```

Local Workers preview (uses `.dev.vars`, local D1 state under `.wrangler/`):
```bash
npx wrangler d1 execute melaj --local --file=../../packages/db/schema.sql
npm run preview      # → http://localhost:8787
```
**What runs where:** the Next.js app (dashboard + REST API) deploys to Workers via
`@opennextjs/cloudflare`. The **@melaj/db driver detects the D1 binding automatically**
(`getCloudflareContext()` → `env.DB` → `DB_DRIVER=d1`) — the code is identical to the
Docker build. `QUEUE_MODE=inline` is the serverless default (jobs run in-request);
switch to Cloudflare Queues when you need heavy batching (see roadmap).

**Cloudflare-native features that map directly onto Melaj:**

| Melaj concept | Cloudflare primitive |
|---|---|
| Data (D1) | `[[d1_databases]]` — zero-connection SQLite, free tier is generous |
| Jobs / queues | Cloudflare Queues (`melaj-jobs`) — replaces Redis+BullMQ |
| Cron (automations, list hygiene) | `wrangler cron triggers` → `/api/cron/*` |
| File uploads (logos, .eml) | R2 bucket + presigned URLs |
| Seed inbox mailbox (IMAP) | Workers Email / a tiny IMAP poller Worker |
| Analytics (opens/clicks) | Analytics Engine or D1 rollups (the UI reads daily rollups) |

### Workers Free plan — handled in code (don't "fix" these away)

Cloudflare Workers **Free = 10 ms CPU per request, 50 subrequests per request**
(every D1 query counts), and `crypto.subtle` **hard-caps PBKDF2 at 100,000
iterations in production** (workerd#1346 — local dev does not enforce it, which
is why an over-limit build can pass locally and crash on every page after
deploy). The code is budgeted for all three:

- **Passwords** — PBKDF2 defaults to **30,000 iterations** (≈6–8 ms; override
  with `PBKDF2_ITERATIONS`, clamped to the 100k cap). The count is stored in
  each hash, so existing passwords always verify.
- **First boot** — the schema is split into statements and applied with
  **one D1 `batch()` call**. This is deliberate: D1's `exec()` splits its
  input **per newline** (one query per line, statements may not span lines),
  so passing the schema file straight to `exec()` throws
  `D1_EXEC_ERROR … incomplete input` on the leading `--` comment — on
  production only, while Node's `exec` accepts the same file silently.
  `batch()` counts as **a single query** against the Free plan's
  50-per-invocation limit and runs in one transaction. Metadata checks are
  one query, and the demo seed uses bulk inserts **chunked to D1's 100
  bound-parameters-per-statement cap**, sent as one batch per table (~10
  queries total instead of ~1,700). Each seed section is isolated: a
  failure logs `[seed] …` and the app still boots.
- **Verification runs** — processed in **batches of 5** per request; the verify
  page's existing poll of `GET /api/verify/run/[id]` drives continuation, so
  runs of any size complete without background timers (which Workers never
  fire after a response) and without blowing the subrequest cap.
- **Inline jobs** — `enqueue()` now **awaits** the job instead of
  `setTimeout(...)` (fire-and-forget silently never runs on Workers).
- **Tracking URLs are HMAC-signed** (`signCid`): pixels/clicks are
  `/api/track/open/<id>.<sig>.gif` and `/api/track/click/<id>.<sig>?u=…`.
  Secrets are read **`TRACKING_SECRET` first** (already set on the Worker —
  survives deploys and session-key rotation), then `MELAJ_SECRET`. Invalid or
  missing signatures fail closed: the pixel/redirect still works, but **no
  event is recorded**, so stats can't be forged.
- **`MELAJ_SECRET` is required on Workers** — if it's missing the request
  fails with instructions instead of silently signing sessions with the
  public dev key. Local dev keeps the zero-setup fallback.

### Scheduled campaigns — how they actually fire

The OpenNext Cloudflare adapter has no `scheduled()`/cron support, so Melaj
runs due campaigns **lazily**: every dashboard/campaigns page load processes
`status='scheduled'` campaigns whose time has passed (throttled to once per
60 s per isolate — one SELECT otherwise). Timestamps are UTC end-to-end
(the form converts the browser's `datetime-local` to an ISO instant, the API
stores `YYYY-MM-DD HH:MM:SS` UTC, and comparisons use UTC now).

For exact timing, point any external pinger at the idempotent, due-only
endpoint once a minute — it can never fire a campaign early:

```bash
curl https://<your-worker>/api/cron/scheduled
# → {"ok":true,"due":0,"results":[]}   when nothing is due
```

---

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_PATH` | `apps/web/data/melaj.db` | SQLite file (local / Docker) |
| `DATABASE_URL` | — | `postgres://…` → **PostgreSQL** driver |
| `DB_DRIVER` | auto | `d1` · `postgres` · `sqlite` (auto-detect otherwise) |
| `MELAJ_SECRET` | dev key locally · **required on Workers** (`wrangler secret put MELAJ_SECRET`) | auth cookie signing; tracking fallback |
| `TRACKING_SECRET` | falls back to `MELAJ_SECRET` | HMAC key for signed pixel/click URLs (set as a Worker secret so rotating the session key never invalidates already-sent links) |
| `PBKDF2_ITERATIONS` | `30000` (max `100000`) | password hash cost — workerd rejects >100k in production |
| `PUBLIC_BASE_URL` | `http://localhost:3000` | absolute links (tracking, redirects) |
| `QUEUE_MODE` | `inline` | `inline` (jobs table) · `queue` (BullMQ) |
| `REDIS_URL` | `redis://localhost:6379` | BullMQ transport (auto-reverts to inline if down) |
| `REACHER_URL` | — | Reacher HTTP API (Docker: `http://reacher:8080`) |
| `RSPAMD_URL` | — | Rspamd HTTP (`:11334`) |
| `SPAMASSASSIN_URL` | — | spamd protocol (`:783`) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | — / 587 / false | real relay (compose points at Mailpit `1025`) |
| `SMTP_USER` / `SMTP_PASS` | — | relay auth |
| `TRACK_CLICKS` | `true` | wrap links with `/api/track/click` |

---

## Feature tour

- **Verify** (`/verify`) — paste addresses, pick a contact list, or pull the recipients of a
  campaign; live progress, per-check chips (syntax/disposable/role/catch-all/MX/SMTP…),
  CSV export, auto-deduping of the current list. Inline mode returns instantly; queued mode
  uses BullMQ/Cloudflare Queues.
- **Inbox Lab** (`/inbox-lab`) — seed mailboxes per provider, one-click test send (real SMTP
  via relay, EML landing in Mailpit locally), `.eml` upload → parse → verdicts
  (`inbox/promo/spam/junk`) with placement history.
- **Reports** (`/reports`) — every pre-send and inbox test result: letter grade, factor
  bars (dns / authentication / spam / blacklists / content / headers), raw SpamAssassin +
  Rspamd verdicts, check details, and the failing checks called out first.
- **Campaigns** — drag-and-drop **email builder** (text/image/button/divider/placeholder
  blocks, HTML mode, live preview), **A/B testing** with automatic 50/50 split + winner by
  opens, **pre-send gate** (an analysis modal that must pass before `Send` unlocks),
  **real SMTP send** with open tracking (1×1 pixel) and click tracking (302 redirect).
- **White-label** — multi-tenant **brands** (create/switch in Settings): per-brand logo,
  accent theme (live CSS-variable re-skin), tagline, **sender identity**, all routed by the
  `melaj_brand` cookie. Nav, charts, buttons, badges follow the brand gradient.
- **Contacts** — lists, tags, CSV import (`email,name`), search/filter/selection.
- **Domains** — SPF/DKIM/DMARC/MX/NS/`_dmarc`/DKIM key detection + blacklist checks.

---

## Engine fallback matrix (never fails to boot)

| Feature | 1st choice | 2nd choice | Fallback |
|---|---|---|---|
| Address verification | Reacher HTTP | — | builtin (syntax/disposable/role/MX + SMTP probe) |
| Spam score | Rspamd `/checkv2` | SpamAssassin `spamc` | 16-rule heuristic (≥5 → spam, ≥3 → suspicious) |
| Database | D1 (Workers) | PostgreSQL | SQLite file (zero-dep, auto-created) |
| Queue | BullMQ (Redis) | — | `jobs` table + inline execution |
| SMTP | real relay (env) | — | simulated delivery → `.eml` for Inbox Lab |

## Roadmap
- [ ] Cloudflare Queues wiring for 100K-scale verify batches (the interface exists in
      `@melaj/web/lib/queue.js`)
- [ ] IMAP seed-poller Worker (auto-download `.eml` from seed inboxes → `/api/inbox/tests/[id]/eml`)
- [ ] Analytics Engine rollups for opens/clicks at Workers scale
- [ ] Reputation API data (Google Postmaster, Microsoft SNDS) in the report factors
- [ ] R2-backed uploads for logos and `.eml` archives

## License
MIT — bring your own SMTP relay, DNS and seed accounts.
