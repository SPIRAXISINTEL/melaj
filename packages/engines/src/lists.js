/* Small embedded lists — no network needed for the offline fallback. */

export const ROLE_ACCOUNTS = new Set([
  "admin", "administrator", "info", "support", "sales", "contact", "postmaster",
  "abuse", "webmaster", "hostmaster", "noreply", "no-reply", "marketing",
  "billing", "help", "office", "team", "hr", "jobs", "press", "security",
]);

export const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "10minutemail.com",
  "tempmail.com", "temp-mail.org", "yopmail.com", "trashmail.com", "sharklasers.com",
  "guerrillamailblock.com", "grr.la", "discard.email", "discardmail.com",
  "maildrop.cc", "harakirimail.com", "tempr.email", "templist.com", "fakeinbox.com",
  "throwawaymail.com", "getnada.com", "nada.email", "dropmail.me", "tmewa.com",
  "mohmal.com", "burnermail.io", "harakirimail.com", "mailnesia.com", "mailcatch.com",
  "spybox.de", "spam4.me", "boun.cr", "bouncr.com", "cool.fr.nf", "courriel.fr.nf",
  "moncourrier.fr.nf", "emailondeck.com", "33mail.com", "byom.de", "wegwerfemail.de",
  "jetable.org", "jetable.fr.nf", "nospam.ze.tc", "tmail.ws", "tmailinator.com",
  "reallymymail.com", "recode.me", "spinemail.com", "spamgourmet.com", "speed.1s.fr",
  "superrito.com", "tafmail.com", "teleworm.us", "thisisnotmyrealemail.com",
  "tmail.eu.org", "tradermail.info", "veryrealemail.com", "wegwerfemail.net",
]);

export const SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "goo.gl", "t.co", "ow.ly", "is.gd", "buff.ly",
  "rebrand.ly", "cutt.ly", "shorturl.at", "rb.gy", "t.ly", "lnkd.in", "youtu.be",
]);

export const TRACKING_HOST_HINTS = [
  "track.", "click.", "open.", "pixel.", "mailchimp", "list-manage", "sendgrid.net",
  "sparkpost", "marketo", "hubspot", "salesforce", "intercom-mail", "substack",
  "convertkit", "klaviyo", "braze", "customerio",
];
