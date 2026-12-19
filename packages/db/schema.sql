-- Melaj schema — SQLite / Cloudflare D1 dialect
-- Statements are separated by ";\n" (no ';' appears inside any statement).
-- PostgreSQL version: schema.postgres.sql

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Multi-tenant white-label brands (one install → many brands)
CREATE TABLE IF NOT EXISTS brands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  tagline TEXT DEFAULT '',
  accent TEXT DEFAULT 'orchid',
  logo_path TEXT DEFAULT '/logo.png',
  sender_name TEXT DEFAULT '',
  sender_email TEXT DEFAULT '',
  reply_to TEXT DEFAULT '',
  support_email TEXT DEFAULT '',
  is_default INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

-- Legacy single-tenant settings (migrated into brands on first boot)
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  list_id INTEGER REFERENCES lists(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  name TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'subscribed',
  tags TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER DEFAULT 0,
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  from_name TEXT DEFAULT '',
  from_email TEXT DEFAULT '',
  list_id INTEGER REFERENCES lists(id) ON DELETE SET NULL,
  body TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  scheduled_at TEXT,
  sent_at TEXT,
  sent_count INTEGER DEFAULT 0,
  open_count INTEGER DEFAULT 0,
  click_count INTEGER DEFAULT 0,
  unsub_count INTEGER DEFAULT 0,
  bounce_count INTEGER DEFAULT 0,
  variants TEXT,
  variant_stats TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  trigger TEXT NOT NULL,
  steps INTEGER DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'paused',
  enrolled INTEGER DEFAULT 0,
  open_rate REAL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS domains (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  domain TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  spf TEXT DEFAULT '',
  dkim TEXT DEFAULT '',
  dmarc TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  verified_at TEXT
);

CREATE TABLE IF NOT EXISTS stats (
  date TEXT PRIMARY KEY,
  sent INTEGER NOT NULL DEFAULT 0,
  opened INTEGER NOT NULL DEFAULT 0,
  clicked INTEGER NOT NULL DEFAULT 0,
  unsubscribed INTEGER NOT NULL DEFAULT 0,
  bounced INTEGER NOT NULL DEFAULT 0
);

-- ===== MailVerifier: pre-send verification runs =====
CREATE TABLE IF NOT EXISTS verification_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'pre-send',
  source TEXT DEFAULT '',
  list_id INTEGER,
  campaign_id INTEGER,
  total INTEGER DEFAULT 0,
  processed INTEGER DEFAULT 0,
  deliverable INTEGER DEFAULT 0,
  risky INTEGER DEFAULT 0,
  invalid INTEGER DEFAULT 0,
  unknown INTEGER DEFAULT 0,
  avg_spam REAL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'queued',
  engine TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS verification_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL,
  score INTEGER DEFAULT 0,
  checks TEXT DEFAULT '[]',
  spam_score REAL DEFAULT 0,
  spam_verdict TEXT DEFAULT '',
  details TEXT DEFAULT '{}',
  created_at TEXT NOT NULL
);

-- ===== Inbox Lab: seed accounts + tests =====
CREATE TABLE IF NOT EXISTS inbox_seeds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'custom',
  email TEXT NOT NULL,
  note TEXT DEFAULT '',
  active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inbox_tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seed_id INTEGER,
  subject TEXT DEFAULT '',
  from_domain TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  placement TEXT DEFAULT '',
  report_id INTEGER,
  eml_name TEXT DEFAULT '',
  error TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  analyzed_at TEXT
);

-- ===== HappyDeliver-style deliverability reports (A–F) =====
CREATE TABLE IF NOT EXISTS deliverability_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER,
  name TEXT DEFAULT '',
  grade TEXT DEFAULT '',
  score REAL DEFAULT 0,
  factors TEXT DEFAULT '{}',
  summary TEXT DEFAULT '',
  headers TEXT DEFAULT '{}',
  mime TEXT DEFAULT '{}',
  links TEXT DEFAULT '[]',
  spam_engine TEXT DEFAULT '',
  spam_score REAL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- ===== Open / click tracking =====
CREATE TABLE IF NOT EXISTS tracking_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  url TEXT DEFAULT '',
  subscriber TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

-- ===== Jobs (BullMQ payload mirror / DB-poll fallback queue) =====
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  payload TEXT DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER DEFAULT 0,
  error TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contacts_list ON contacts(list_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_vresults_run ON verification_results(run_id);
CREATE INDEX IF NOT EXISTS idx_tracking_campaign ON tracking_events(campaign_id, type);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
