/* Ready-to-use email templates — each renders as a mini preview in the gallery
   and can seed a new campaign's body. */

const wrap = (inner, footer = "You are receiving this because you subscribed at melaj.app.") =>
  `<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#17161f">${inner}
   <p style="color:#8b899b;font-size:12px;text-align:center;padding:24px 0">${footer} <a href="#" style="color:#7c3af6">Unsubscribe</a></p></div>`;

export const TEMPLATES = [
  {
    id: "digest",
    name: "Monthly Digest",
    category: "Newsletter",
    from: "Gradient header + article blocks",
    accent: "#7c3af6",
    body: wrap(`
      <div style="background:linear-gradient(135deg,#e93bf5,#7c3af6 55%,#4b4bf6);padding:36px 32px;border-radius:16px 16px 0 0">
        <h1 style="color:#fff;margin:0;font-size:26px">Your monthly digest ✨</h1>
        <p style="color:rgba(255,255,255,.85);margin:8px 0 0">The best of this month, in a 3-minute read.</p>
      </div>
      <div style="padding:28px 32px;background:#fff;border:1px solid #ececf3;border-top:0;border-radius:0 0 16px 16px">
        <p>Hi there,</p><p>Here are the highlights, a few numbers, and one thing you should try this week.</p>
        <a href="#" style="display:inline-block;background:#17161f;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Read more</a>
      </div>`),
  },
  {
    id: "welcome",
    name: "Welcome Email",
    category: "Lifecycle",
    from: "Confirm address + first steps",
    accent: "#e93bf5",
    body: wrap(`
      <div style="padding:36px 8px">
        <h1 style="font-size:26px">Welcome aboard 👋</h1>
        <p>Thanks for joining. Confirm your email to activate your account — it takes one click.</p>
        <a href="#" style="display:inline-block;background:linear-gradient(135deg,#e93bf5,#4b4bf6);color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:600">Confirm email</a>
        <p style="margin-top:24px">Then: connect your domain, import a list, and send your first campaign.</p>
      </div>`),
  },
  {
    id: "promo",
    name: "Flash Sale",
    category: "Promotional",
    from: "Bold dark hero + offer",
    accent: "#f43fb5",
    body: wrap(`
      <div style="padding:36px 32px;background:#17161f;border-radius:16px">
        <h1 style="color:#fff;margin:0;font-size:26px">48 hours only ⚡</h1>
        <p style="color:#c9c7d6">Everything is <strong style="color:#ff7af5">-40%</strong> until Sunday midnight.</p>
        <a href="#" style="display:inline-block;background:linear-gradient(135deg,#e93bf5,#4b4bf6);color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:600">Shop the sale</a>
      </div>`),
  },
  {
    id: "product",
    name: "Product Update",
    category: "Product",
    from: "Feature list + changelog style",
    accent: "#4b4bf6",
    body: wrap(`
      <div style="padding:36px 8px">
        <span style="background:#eef0ff;color:#4b4bf6;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px">WHAT'S NEW</span>
        <h1 style="font-size:26px">Automations 2.0 is live</h1>
        <ul style="padding-left:20px;line-height:2"><li>Visual journey builder</li><li>Time-window triggers</li><li>Better deliverability scoring</li></ul>
        <a href="#" style="display:inline-block;background:#17161f;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">See what's new</a>
      </div>`),
  },
  {
    id: "event",
    name: "Event Invite",
    category: "Invitation",
    from: "Date card + RSVP button",
    accent: "#0ea5e9",
    body: wrap(`
      <div style="padding:36px 32px;border:2px dashed #d8d7e6;border-radius:16px;text-align:center">
        <p style="margin:0;color:#8b899b;font-size:13px;letter-spacing:2px">YOU'RE INVITED</p>
        <h1 style="font-size:26px;margin:6px 0">Deliverability Masterclass</h1>
        <p style="color:#4a4857">Thursday · 18:00 GMT · Online</p>
        <a href="#" style="display:inline-block;background:linear-gradient(135deg,#06b6d4,#3b82f6);color:#fff;padding:12px 26px;border-radius:999px;text-decoration:none;font-weight:600">Save my seat</a>
      </div>`),
  },
  {
    id: "plain",
    name: "Simple Note",
    category: "Transactional",
    from: "Minimal single-column text",
    accent: "#64748b",
    body: wrap(`
      <div style="padding:36px 8px">
        <h1 style="font-size:22px">A quick note from the team</h1>
        <p>Hi — we wanted to personally thank you for being with us. If there is anything we can do better, just reply to this email. A real human reads every message.</p>
        <p>— The Melaj team</p>
      </div>`),
  },
];
