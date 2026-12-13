// The one place where text becomes HTML. Every other file calls these functions.

const CHARS: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escapes text for HTML content and for quoted attributes. */
export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (char) => CHARS[char] ?? char);

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", colon: ":", copy: "©", reg: "®",
  trade: "™", ndash: "–", mdash: "—", hellip: "…", middot: "·", times: "×",
  larr: "←", rarr: "→", deg: "°", euro: "€",
};

/** Markdown text may hold HTML entities. Decode them first, so that escaping is always the last step. */
export function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (whole, dec, hex, name) => {
    if (name) return ENTITIES[name] ?? whole;
    const code = dec ? Number(dec) : Number.parseInt(hex, 16);
    const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
    return valid ? String.fromCodePoint(code) : "�";
  });
}

const SCHEMES = new Set(["http", "https", "mailto", "tel"]);

/** The scheme of a URL as a browser would read it, in lower case, or "" for a relative URL. */
export function schemeOf(url: string): string {
  return /^([a-z][a-z0-9+.-]*):/i.exec(url)?.[1]?.toLowerCase() ?? "";
}

/** Returns a link target that is safe to click, or undefined (javascript:, data:, file: and so on). */
export function safeUrl(raw: string): string | undefined {
  // Browsers ignore control characters inside a URL: "java\tscript:" is javascript:.
  const url = decodeEntities(raw).replace(/[\u0000-\u001f\u007f]/g, "").trim().replace(/ /g, "%20");
  const scheme = schemeOf(url);
  return scheme === "" || SCHEMES.has(scheme) ? url : undefined;
}
