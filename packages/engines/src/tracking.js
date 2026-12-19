/* Open pixel + click wrapping for real campaign tracking. */

export const PIXEL_PATH = "/api/track/open";

function baseUrl() {
  return (process.env.PUBLIC_BASE_URL || globalThis.__MELAJ_ENV?.PUBLIC_BASE_URL || "").replace(
    /\/$/,
    ""
  );
}

/** Inject a 1×1 open pixel and wrap http(s) links with the click tracker. */
export function injectTracking(html, campaignId, { clicks = true } = {}) {
  if (!html || !campaignId) return html;
  let out = html;

  if (clicks && process.env.TRACK_CLICKS !== "false") {
    out = out.replace(
      /href\s*=\s*["'](https?:\/\/[^"']+)["']/gi,
      (match, url) => `href="/api/track/click/${campaignId}?u=${encodeURIComponent(url)}"`
    );
  }

  const base = baseUrl();
  const pixel = `<img src="${base}${PIXEL_PATH}/${campaignId}.gif" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0" />`;
  if (/<\/body>/i.test(out)) out = out.replace(/<\/body>/i, `${pixel}</body>`);
  else out += pixel;

  return out;
}

/** 1×1 transparent GIF. */
export const PIXEL_GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);
