import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { seedIfEmpty } from "./seed";

function createDb() {
  const dir = path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  const db = new Database(path.join(dir, "melaj.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_id INTEGER REFERENCES lists(id) ON DELETE SET NULL,
      email TEXT NOT NULL,
      name TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'subscribed',
      tags TEXT DEFAULT '',
      source TEXT DEFAULT 'manual',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS automations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      trigger TEXT NOT NULL,
      steps INTEGER DEFAULT 3,
      status TEXT NOT NULL DEFAULT 'paused',
      enrolled INTEGER DEFAULT 0,
      open_rate REAL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS domains (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      spf TEXT DEFAULT '',
      dkim TEXT DEFAULT '',
      dmarc TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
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

    CREATE INDEX IF NOT EXISTS idx_contacts_list ON contacts(list_id);
    CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
  `);

  seedIfEmpty(db);
  return db;
}

export function getDb() {
  const g = globalThis;
  if (!g.__melajDb) g.__melajDb = createDb();
  return g.__melajDb;
}

/* ---------- queries used across the app ---------- */

export function getSettings() {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    brand_name: s.brand_name || "Melaj",
    tagline: s.tagline || "Email marketing & mail — fully self-hosted.",
    accent: s.accent || "orchid",
    logo_path: s.logo_path || "/logo.png",
    sender_name: s.sender_name || "Melaj Team",
    sender_email: s.sender_email || "news@melaj.app",
    reply_to: s.reply_to || "support@melaj.app",
    support_email: s.support_email || "support@melaj.app",
    ...s,
  };
}

export function setSetting(key, value) {
  getDb()
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
    .run(key, String(value));
}

export function getLists() {
  return getDb()
    .prepare(
      `SELECT l.*, COUNT(c.id) AS contact_count
       FROM lists l LEFT JOIN contacts c ON c.list_id = l.id AND c.status = 'subscribed'
       GROUP BY l.id ORDER BY l.name`
    )
    .all();
}

export function getContacts({ listId, search = "", limit = 200 } = {}) {
  const db = getDb();
  const where = [];
  const args = [];
  if (listId) {
    where.push("c.list_id = ?");
    args.push(listId);
  }
  if (search) {
    where.push("(c.email LIKE ? OR c.name LIKE ?)");
    args.push(`%${search}%`, `%${search}%`);
  }
  const sql = `SELECT c.*, l.name AS list_name FROM contacts c
    LEFT JOIN lists l ON l.id = c.list_id
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY c.created_at DESC, c.id DESC LIMIT ?`;
  return db.prepare(sql).all(...args, limit);
}

export function getCampaigns() {
  return getDb()
    .prepare(
      `SELECT ca.*, l.name AS list_name,
        CASE WHEN ca.sent_count > 0 THEN ROUND(100.0 * ca.open_count / ca.sent_count, 1) ELSE 0 END AS open_rate
       FROM campaigns ca LEFT JOIN lists l ON l.id = ca.list_id
       ORDER BY COALESCE(ca.sent_at, ca.scheduled_at, ca.created_at) DESC`
    )
    .all();
}

export function getCampaign(id) {
  return getDb()
    .prepare(
      `SELECT ca.*, l.name AS list_name,
        CASE WHEN ca.sent_count > 0 THEN ROUND(100.0 * ca.open_count / ca.sent_count, 1) ELSE 0 END AS open_rate,
        CASE WHEN ca.sent_count > 0 THEN ROUND(100.0 * ca.click_count / ca.sent_count, 1) ELSE 0 END AS click_rate
       FROM campaigns ca LEFT JOIN lists l ON l.id = ca.list_id WHERE ca.id = ?`
    )
    .get(id);
}

export function getAutomations() {
  return getDb().prepare("SELECT * FROM automations ORDER BY id").all();
}

export function getDomains() {
  return getDb().prepare("SELECT * FROM domains ORDER BY verified_at DESC, id").all();
}

export function getStats(days = 30) {
  return getDb()
    .prepare(
      `SELECT * FROM stats WHERE date >= date('now', ?) ORDER BY date ASC`
    )
    .all(`-${days} days`);
}
