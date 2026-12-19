import { cookies } from "next/headers";
import { getClient, ensureSchema, ensureColumns } from "@melaj/db";
import { seedIfEmpty } from "./seed";

/* ------------------------------------------------------------------
   Bootstrap: schema → column upgrades → legacy settings migration →
   demo seed. Idempotent and concurrency-safe (single shared promise).
------------------------------------------------------------------ */
let boot;

async function migrateBrands(client) {
  const { n } = (await client.get("SELECT COUNT(*) AS n FROM brands")) || { n: 0 };
  if (n > 0) return;
  const rows = await client.all("SELECT key, value FROM settings");
  // fresh installs have no legacy settings — seedIfEmpty() creates the brand
  if (!rows.length) return;
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const now = isoNow();
  await client.run(
    `INSERT INTO brands (name, tagline, accent, logo_path, sender_name, sender_email, reply_to, support_email, is_default, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [
      s.brand_name || "Melaj",
      s.tagline || "Email marketing & mail — fully self-hosted.",
      s.accent || "orchid",
      s.logo_path || "/logo.png",
      s.sender_name || "Melaj Team",
      s.sender_email || "news@melaj.app",
      s.reply_to || "support@melaj.app",
      s.support_email || "support@melaj.app",
      now,
    ]
  );
}

export function isoNow() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

export function isoDaysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 19).replace("T", " ");
}

export function isoDateDaysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

export async function getDb() {
  if (!boot) {
    boot = (async () => {
      const client = await ensureSchema();
      await ensureColumns("campaigns", {
        brand_id: "INTEGER DEFAULT 0",
        variants: "TEXT",
        variant_stats: "TEXT",
      });
      await ensureColumns("inbox_tests", { eml_raw: "TEXT" });
      await ensureColumns("domains", { report: "TEXT", checked_at: "TEXT" });
      await migrateBrands(client);
      await seedIfEmpty(client);
      return client;
    })().catch((e) => {
      boot = null;
      throw e;
    });
  }
  return boot;
}

/* ------------------------------------------------------------------
   White-label brands (multi-tenant). Active brand is chosen with the
   `melaj_brand` cookie (brand switcher in the top nav).
------------------------------------------------------------------ */
export async function getBrands() {
  const db = await getDb();
  return db.all("SELECT * FROM brands ORDER BY is_default DESC, id");
}

export async function getActiveBrand() {
  const db = await getDb();
  let id = null;
  try {
    const store = await cookies();
    id = Number(store.get("melaj_brand")?.value) || null;
  } catch {
    /* outside a request (worker/scripts) */
  }
  let brand = id ? await db.get("SELECT * FROM brands WHERE id = ?", [id]) : null;
  if (!brand) brand = await db.get("SELECT * FROM brands ORDER BY is_default DESC, id LIMIT 1");
  if (!brand) {
    await migrateBrands(db);
    brand = await db.get("SELECT * FROM brands ORDER BY is_default DESC, id LIMIT 1");
  }
  return brand || defaultBrand();
}

function defaultBrand() {
  return {
    id: 0,
    name: "Melaj",
    tagline: "Email marketing & mail — fully self-hosted.",
    accent: "orchid",
    logo_path: "/logo.png",
    sender_name: "Melaj Team",
    sender_email: "news@melaj.app",
    reply_to: "support@melaj.app",
    support_email: "support@melaj.app",
  };
}

/** Back-compat: every page used getSettings() — returns the active brand
 *  with the legacy `brand_name` key kept alongside `name`. */
export async function getSettings() {
  const brand = await getActiveBrand();
  return { ...brand, brand_name: brand.name };
}

/* ------------------------------------------------------------------ */
/* Core queries (portable SQL — no dialect-specific functions)        */
/* ------------------------------------------------------------------ */

export async function getLists() {
  const db = await getDb();
  return db.all(
    `SELECT l.*, COUNT(c.id) AS contact_count
     FROM lists l LEFT JOIN contacts c ON c.list_id = l.id AND c.status = 'subscribed'
     GROUP BY l.id, l.name, l.description, l.created_at ORDER BY l.name`
  );
}

export async function getContacts({ listId, search = "", limit = 500 } = {}) {
  const db = await getDb();
  const where = [];
  const args = [];
  if (listId) {
    where.push("c.list_id = ?");
    args.push(listId);
  }
  if (search) {
    where.push("(LOWER(c.email) LIKE LOWER(?) OR LOWER(c.name) LIKE LOWER(?) OR LOWER(c.tags) LIKE LOWER(?))");
    const q = `%${search}%`;
    args.push(q, q, q);
  }
  const sql = `SELECT c.*, l.name AS list_name FROM contacts c
    LEFT JOIN lists l ON l.id = c.list_id
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY c.created_at DESC, c.id DESC LIMIT ?`;
  return db.all(sql, [...args, limit]);
}

export async function getCampaigns() {
  const db = await getDb();
  const rows = await db.all(
    `SELECT ca.*, l.name AS list_name FROM campaigns ca
     LEFT JOIN lists l ON l.id = ca.list_id
     ORDER BY COALESCE(ca.sent_at, ca.scheduled_at, ca.created_at) DESC`
  );
  return rows.map(withRates);
}

function withRates(c) {
  const sent = c.sent_count || 0;
  return {
    ...c,
    open_rate: sent ? Math.round((1000 * (c.open_count || 0)) / sent) / 10 : 0,
    click_rate: sent ? Math.round((1000 * (c.click_count || 0)) / sent) / 10 : 0,
  };
}

export async function getCampaign(id) {
  const db = await getDb();
  const row = await db.get(
    `SELECT ca.*, l.name AS list_name FROM campaigns ca
     LEFT JOIN lists l ON l.id = ca.list_id WHERE ca.id = ?`,
    [id]
  );
  return row ? withRates(row) : undefined;
}

export async function getAutomations() {
  const db = await getDb();
  return db.all("SELECT * FROM automations ORDER BY id");
}

export async function getDomains() {
  const db = await getDb();
  return db.all("SELECT * FROM domains ORDER BY verified_at DESC, id");
}

export async function getStats(days = 30) {
  const db = await getDb();
  return db.all("SELECT * FROM stats WHERE date >= ? ORDER BY date ASC", [
    isoDateDaysAgo(days - 1),
  ]);
}
