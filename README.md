# Melaj — white-label email suite

**Melaj** is a self-hosted, white-label mail + newsletter + email marketing
studio — your own branded take on the [BillionMail](https://github.com/Billionmail/BillionMail)
concept (open-source mail server, newsletters, campaigns, no monthly fees),
rebuilt with a modern UI/UX.

> Live app: sign in with **demo@melaj.app / demo1234** (or *Explore the demo
> workspace* on the login screen). Use **Create workspace** to make your own.

---

## Quick start

```bash
npm install
npm run dev            # http://localhost:3000
# or production:
npm run build && npm start
```

Reset the demo data any time: delete `data/melaj.db` and restart — the schema
and seed data are recreated automatically.

## What's inside

| Area | What works |
|---|---|
| **Dashboard** | KPI cards with sparklines (sent · open rate · new subscribers), interactive 14-day performance chart with hover tooltips, quick actions, active automations, reputation gauge, deliverability score, send schedule |
| **Campaigns** | Create (draft / schedule / send-now), HTML body + template starter, audience lists, live iframe preview, per-campaign stats (delivered, opens, clicks, unsubs, bounces), delete |
| **Contacts** | Lists rail with counts, search, add single / import CSV / bulk delete, status transitions (subscribed · unsubscribed · bounced), tags, CSV export |
| **Automations** | Journey cards with activate/pause switches, enrolled & open-rate stats, create/delete |
| **Analytics** | 7 / 30 / 90-day ranges, sends-vs-opens-vs-clicks chart, KPI strip, top campaigns bars, email-client donut, full campaign breakdown table |
| **Templates** | Six ready-made HTML templates with live previews — one click drops them into a new campaign |
| **Domains** | Add sending domains, SPF / DKIM / DMARC records with copy buttons, verify flow |
| **Settings** | **White-label branding** (name, tagline, logo upload, 5 accent themes applied app-wide), sender identity, account & password |

## White-label guide

Everything brand-related lives in **Settings → Branding**:

- **Brand name & tagline** — nav, page titles, footer, login screen
- **Logo** — upload PNG/JPG/SVG/WebP (≤ 2 MB); reset returns to the bird-and-key mark
- **Accent theme** — the logo's magenta→blue-violet gradient is the default
  *Orchid*; four more presets re-tint buttons, charts, badges, switches and
  gradients everywhere instantly

## Architecture

```
melaj/
├── app/                  # Next.js 15 App Router
│   ├── (app)/            #   authenticated pages (dashboard, campaigns, …)
│   ├── api/              #   REST route handlers (auth, CRUD, send, verify)
│   ├── login, signup
│   └── globals.css       #   design system (Tailwind v4 + component layer)
├── components/           # UI: top-nav, charts, tables, modals, forms
├── lib/                  # db (SQLite), auth (scrypt + HMAC cookies), seed,
│                         # send engine, email templates, formatting
├── data/melaj.db         # SQLite database (auto-created + seeded)
└── public/logo.png       # your logo
```

- **Stack:** Next.js 15 · React 19 · Tailwind CSS 4 · better-sqlite3
- **Auth:** scrypt-hashed passwords, HMAC-signed httpOnly session cookies
  (7 days), every API route guarded
- **Fonts:** self-hosted DM Sans (no CDN needed)
- **Zero external services** — runs fully offline on your own machine/server

## Where the real mail stack plugs in

Campaign *sending*, *DNS verification* and *engagement numbers* are simulated
so the product is fully demoable without a mail server. To wire up a real
BillionMail-style backend, replace these seams:

| Simulated today | Swap for |
|---|---|
| `lib/send.js → sendCampaign()` | POST to your mail server's SMTP/API; keep the stats bookkeeping |
| `app/api/domains/[id]/verify` | Real DNS lookup (SPF/DKIM/DMARC records) |
| Seeded `stats` table + random open rates | Webhook/tracking-pixel events (opens, clicks, bounces) |
| `lists` / `contacts` tables | Keep as-is — they're already your source of truth |

## Roadmap ideas

- Drag-and-drop email builder (currently raw HTML + templates)
- Real SMTP relay + open/click tracking pixels
- Multi-tenant workspaces (one install, many white-label brands)
- Webmail inbox (Roundcube-style), A/B testing, segmentation rules
