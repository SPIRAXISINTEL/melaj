import { hashPassword, createSalt } from "./password";

/* deterministic PRNG so the demo data looks the same on every fresh install */
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  "Amine","Yassine","Salma","Khadija","Omar","Leila","Mehdi","Nora","Tariq","Imane","Karim","Sofia",
  "Lucas","Emma","Noah","Olivia","Liam","Ava","Ethan","Mia","Arjun","Priya","Kenji","Yuki","Chen","Wei",
  "Fatima","Hassan","Zara","Ali","Aya","Youssef","Meryem","Rachid","Clara","Tom","Ines","Jonas","Elena",
  "Marco","Giulia","Hugo","Chloé","Léa","Paul","Ana","Diego","Valentina","Rafael","Beatriz","Santiago",
];
const LAST = [
  "El Amrani","Bennani","Alaoui","Idrissi","Smith","Johnson","Garcia","Müller","Rossi","Silva","Sato",
  "Tanaka","Chen","Patel","Khan","Hassan","Ali","Martin","Bernard","Dubois","Moreau","Costa","Ferreira",
  "Novak","Popov","Ivanov","Kowalski","Andersson","Larsen","Virtanen","Demir","Yilmaz","Cohen","Levi",
];
const DOMAINS = [
  "acme.io","northwind.co","globex.ma","initech.com","umbrella.org","hooli.com","soylent.io",
  "stark.industries","wayne.enterprises","dewinn.email","atlas.dev","brightlabs.io","kite.ma",
];
const TAGS = ["vip", "beta", "morocco", "eu", "customer", "trial", "webinar", "press"];

const iso = (d) => new Date(d).toISOString().slice(0, 10);
const isoFull = (d) => new Date(d).toISOString().slice(0, 19).replace("T", " ");

/* Workers Free allows only ~50 D1 queries per invocation (a db.batch() call
 * counts as ONE) — every seed section below is a handful of BULK statements
 * sent in a single batch instead of one query per row (the old per-row loop
 * was ~1,700 queries and could never finish). Each statement is also capped
 * at D1's 100 bound parameters. Sections are guarded so one failure still
 * leaves a bootable app. */

async function bulkInsert(db, sql, columns, rows) {
  const oneRow = `(${Array.from({ length: columns }, () => "?").join(",")})`;
  // D1 caps bound parameters at 100 PER STATEMENT (each statement inside a
  // batch counts individually) → rows per statement = floor(100 / columns).
  const per = Math.max(1, Math.floor(100 / columns));
  const items = [];
  for (let i = 0; i < rows.length; i += per) {
    const slice = rows.slice(i, i + per);
    const params = [];
    for (const r of slice) params.push(...r);
    items.push({ sql: `${sql} VALUES ${slice.map(() => oneRow).join(",")}`, params });
  }
  if (typeof db.batch === "function") {
    // ONE batch call for the whole table — counts as a single D1 query
    // against the Free plan's 50-per-invocation limit.
    await db.batch(items);
  } else {
    for (const it of items) await db.run(it.sql, it.params);
  }
}

async function section(name, fn) {
  try {
    await fn();
  } catch (e) {
    console.warn(`[seed] ${name} section failed:`, e.message);
  }
}

export async function seedIfEmpty(db) {
  const userCount = (await db.get("SELECT COUNT(*) AS n FROM users"))?.n || 0;
  if (userCount > 0) return;

  const rand = mulberry32(20261219);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const now = Date.now();
  const dayMs = 86400000;

  try {
    /* --- demo user (not guarded: the app is unusable without a login) --- */
    const salt = createSalt();
    const demoHash = await hashPassword("demo1234", salt);
    await db.run(
      "INSERT INTO users (email, name, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)",
      ["demo@melaj.app", "Demo User", demoHash, salt, isoFull(now)]
    );

    await section("brand", async () => {
      await db.run(
        `INSERT INTO brands (name, tagline, accent, logo_path, sender_name, sender_email, reply_to, support_email, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          "Melaj",
          "Email marketing & mail — fully self-hosted.",
          "orchid",
          "/logo.png",
          "Melaj Team",
          "news@melaj.app",
          "support@melaj.app",
          "support@melaj.app",
          isoFull(now),
        ]
      );
    });

    /* --- lists --- */
    const listIds = [];
    await section("lists", async () => {
      const lists = [
        ["Newsletter Subscribers", "Everyone who opted into the monthly digest"],
        ["Product Updates", "Users who want release notes and feature news"],
        ["Customers", "Paying customers on any plan"],
        ["Trial Users", "Started a trial in the last 30 days"],
      ];
      for (let i = 0; i < lists.length; i++) {
        const info = await db.insert(
          "INSERT INTO lists (name, description, created_at) VALUES (?, ?, ?)",
          [lists[i][0], lists[i][1], isoFull(now - (120 - i * 10) * dayMs)]
        );
        listIds.push(info.lastInsertRowid);
      }
    });

    /* --- contacts (~1600 across lists) — one bulk INSERT per 100 rows --- */
    if (listIds.length) {
      await section("contacts", async () => {
        const usedEmails = new Set();
        const sources = ["manual", "import", "signup form", "webinar", "api"];
        const rows = [];
        for (let i = 0; i < 1600; i++) {
          const first = pick(FIRST);
          const last = pick(LAST);
          let email;
          do {
            email = `${first.toLowerCase().replace(/[^a-z]/g, "")}.${last
              .toLowerCase()
              .replace(/[^a-z]/g, "")}${Math.floor(rand() * 900) + 100}@${pick(DOMAINS)}`;
          } while (usedEmails.has(email));
          usedEmails.add(email);
          const r = rand();
          const status = r > 0.955 ? "bounced" : r > 0.92 ? "unsubscribed" : "subscribed";
          const tags = rand() > 0.55 ? pick(TAGS) : "";
          const daysAgo = rand() < 0.3 ? Math.floor(rand() * 14) : 14 + Math.floor(rand() * 71);
          rows.push([
            pick(listIds), email, `${first} ${last}`, status, tags, pick(sources),
            isoFull(now - daysAgo * dayMs),
          ]);
        }
        await bulkInsert(
          db,
          "INSERT INTO contacts (list_id, email, name, status, tags, source, created_at)",
          7,
          rows
        );
      });
    }

    /* --- email bodies used by campaigns --- */
    const bodyA = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#17161f">
      <div style="background:linear-gradient(135deg,#e93bf5,#7c3af6 55%,#4b4bf6);padding:36px 32px;border-radius:16px 16px 0 0">
        <h1 style="color:#fff;margin:0;font-size:26px">Your December digest ✨</h1>
        <p style="color:rgba(255,255,255,.85);margin:8px 0 0">Everything that happened at Melaj this month.</p>
      </div>
      <div style="padding:28px 32px;background:#fff;border:1px solid #ececf3;border-top:0;border-radius:0 0 16px 16px">
        <p>Hi there,</p>
        <p>We shipped <strong>automations 2.0</strong>, improved deliverability scoring, and added 14 new templates. Here are the highlights.</p>
        <a href="#" style="display:inline-block;background:#17161f;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Read the highlights</a>
        <p style="color:#8b899b;font-size:13px;margin-top:28px">You are receiving this because you subscribed at melaj.app. <a href="#">Unsubscribe</a></p>
      </div></div>`;
    const bodyB = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#17161f">
      <div style="padding:36px 32px;background:#17161f;border-radius:16px">
        <h1 style="color:#fff;margin:0;font-size:24px">48 hours only ⚡</h1>
        <p style="color:#c9c7d6">Everything is <strong style="color:#ff7af5">-40%</strong> until Sunday midnight.</p>
        <a href="#" style="display:inline-block;background:linear-gradient(135deg,#e93bf5,#4b4bf6);color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Shop the sale</a>
      </div>
      <p style="color:#8b899b;font-size:13px;padding:0 8px">Offer valid while stock lasts. <a href="#">Unsubscribe</a></p></div>`;
    const bodyC = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#17161f">
      <h1 style="font-size:24px">Welcome aboard 👋</h1>
      <p>Thanks for joining. Confirm your email address to activate your account.</p>
      <a href="#" style="display:inline-block;background:linear-gradient(135deg,#e93bf5,#4b4bf6);color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Confirm email</a>
      <p style="color:#8b899b;font-size:13px">Need help? Just reply to this email.</p></div>`;

    /* --- campaigns (one bulk INSERT) --- */
    await section("campaigns", async () => {
      const c = (daysAgo) => isoFull(now - daysAgo * dayMs);
      const campaigns = [
        ["December Newsletter — Year in Review", "The 2026 Melaj year in review 🎉", listIds[0], "sent", c(4), c(4), 4812, 38.4, 6.2, 0.4, 0.5, bodyA],
        ["Black Friday Flash Sale", "48 hours only: -40% everything", listIds[2], "sent", c(11), c(11), 6240, 42.1, 9.8, 0.6, 0.7, bodyB],
        ["Product Update: Automations 2.0", "New: visual automation builder is live", listIds[1], "sent", c(18), c(18), 3156, 36.9, 5.4, 0.3, 0.4, bodyA],
        ["Welcome to Melaj 👋", "Confirm your email to get started", listIds[3], "sent", c(25), c(25), 2984, 51.2, 14.6, 0.8, 0.9, bodyC],
        ["Webinar: Deliverability Masterclass", "Live Thursday — seats are limited", listIds[0], "scheduled", isoFull(now + 2 * dayMs), null, 0, 0, 0, 0, 0, bodyA],
        ["Q1 Feature Roadmap", "What we're building next quarter", listIds[1], "scheduled", isoFull(now + 5 * dayMs), null, 0, 0, 0, 0, 0, bodyA],
        ["Re-engagement: We miss you", "It's been a while — here's 20% off", listIds[0], "draft", null, null, 0, 0, 0, 0, 0, bodyB],
        ["Customer Stories: How Acme grew 3×", "Case study — from 0 to 40k subscribers", listIds[2], "draft", null, null, 0, 0, 0, 0, 0, bodyA],
      ];
      const rows = campaigns.map(
        ([name, subject, listId, status, sched, sentAt, sent, openPct, clickPct, unsubPct, bouncePct, body]) => [
          1, name, subject, "Melaj Team", "news@melaj.app", listId, body, status,
          status === "scheduled" ? sched : null,
          status === "sent" ? sentAt : null,
          sent,
          Math.round((sent * openPct) / 100),
          Math.round((sent * clickPct) / 100),
          Math.round((sent * unsubPct) / 100),
          Math.round((sent * bouncePct) / 100),
          c(30),
        ]
      );
      await bulkInsert(
        db,
        `INSERT INTO campaigns (brand_id, name, subject, from_name, from_email, list_id, body, status, scheduled_at, sent_at,
          sent_count, open_count, click_count, unsub_count, bounce_count, created_at)`,
        16,
        rows
      );
    });

    /* --- automations --- */
    await section("automations", async () => {
      const c = (daysAgo) => isoFull(now - daysAgo * dayMs);
      const rows = [
        ["Welcome Series", "New subscriber", 5, "active", 1248, 54.3, c(90)],
        ["Re-Engagement Flow", "No open in 60 days", 3, "active", 412, 27.1, c(75)],
        ["Onboarding Drip", "Signed up for trial", 4, "paused", 318, 41.6, c(60)],
        ["Win-Back Lapsed", "No purchase in 90 days", 3, "paused", 96, 18.2, c(45)],
      ];
      await bulkInsert(
        db,
        "INSERT INTO automations (name, trigger, steps, status, enrolled, open_rate, created_at)",
        7,
        rows
      );
    });

    /* --- domains --- */
    await section("domains", async () => {
      const c = (daysAgo) => isoFull(now - daysAgo * dayMs);
      const rows = [
        [
          "melaj.app", "verified",
          "v=spf1 include:mail.melaj.app ~all",
          "melaj._domainkey TXT v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC7yZ3x8LmQv1nT4pR9wK2sJ6dF0hB3cA8eX5uN7gYqM1oP4rS9tV2wZ6bD8fH3kJ5nL7qP0rS2uW4xY6aC9eG1iK3mO5rT8vB0nQ3sD6fH9jL2pS5wX8zB1cE4gI7oM0rU3yA6dF9hK2nQ5tV8bP1xS4wZ7",
          "v=DMARC1; p=none; rua=mailto:dmarc@melaj.app",
          c(120), c(118),
        ],
        [
          "melaj.io", "pending",
          "v=spf1 include:mail.melaj.io ~all",
          "melaj._domainkey TXT v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDa4nR7wPkL2mZ8xQ1vN6bS3fH9jC5gY0uE7iO4rT1wA8sD2xP5nK9qR3bV6zM0lF4hJ7oU1pX4cS9dG2kN5rT8vB1",
          "v=DMARC1; p=none",
          c(6), null,
        ],
      ];
      await bulkInsert(
        db,
        "INSERT INTO domains (domain, status, spf, dkim, dmarc, created_at, verified_at)",
        7,
        rows
      );
    });

    /* --- seed accounts for inbox testing --- */
    await section("inbox seeds", async () => {
      const rows = [
        ["gmail", "melaj.seed@gmail.com", "Primary seed — check Inbox & Promotions tabs"],
        ["outlook", "melaj.seed@outlook.com", "Outlook.com / Microsoft365 seed"],
        ["yahoo", "melaj.seed@yahoo.com", "Yahoo Mail seed"],
        ["aol", "melaj.seed@aol.com", "AOL Mail seed"],
      ].map(([provider, email, note]) => [
        provider, email, note, isoFull(now - 30 * dayMs),
      ]);
      await bulkInsert(
        db,
        "INSERT INTO inbox_seeds (provider, email, note, active, created_at)",
        5,
        rows.map((r) => [r[0], r[1], r[2], 1, r[3]])
      );
    });

    /* --- 90 days of stats (single bulk INSERT: 90 × 6 = 540 params) --- */
    await section("stats", async () => {
      const rows = [];
      for (let i = 89; i >= 0; i--) {
        const d = new Date(now - i * dayMs);
        const dow = d.getDay();
        const weekend = dow === 0 || dow === 6 ? 0.45 : 1;
        const trend = 1 + (89 - i) / 130;
        const noise = 0.75 + rand() * 0.5;
        const sent = Math.max(0, Math.round(430 * weekend * trend * noise));
        const opened = Math.round(sent * (0.33 + rand() * 0.12));
        const clicked = Math.round(sent * (0.04 + rand() * 0.045));
        const unsubscribed = Math.round(sent * (0.002 + rand() * 0.004));
        const bounced = Math.round(sent * (0.003 + rand() * 0.005));
        rows.push([iso(d), sent, opened, clicked, unsubscribed, bounced]);
      }
      await bulkInsert(
        db,
        "INSERT INTO stats (date, sent, opened, clicked, unsubscribed, bounced)",
        6,
        rows
      );
    });
  } catch (e) {
    // A concurrent boot may have seeded already (unique email) — safe to ignore
    if (!/UNIQUE|duplicate/i.test(String(e.message))) throw e;
  }
}
