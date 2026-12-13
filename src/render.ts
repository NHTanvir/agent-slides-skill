// Slides to one HTML file: no external resource, and a policy that allows only our own style and script.
import { createHash } from "node:crypto";
import type { Token } from "marked";
import { CSS, SCRIPT } from "./assets.ts";
import { decodeEntities, escapeHtml } from "./html.ts";
import { embedImage } from "./images.ts";
import { blocks, parseMarkdown } from "./markdown.ts";
import { type Deck, DeckError, type Slide } from "./parse.ts";
import { COLORS, readableOn, resolveTheme, type Theme } from "./themes.ts";

/** Marks a file as ours, so that a build never overwrites a page that somebody else wrote. */
export const GENERATOR = '<meta name="generator" content="agent-slides">';

const hash = (text: string): string => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

function tokens(theme: Theme): string {
  const colors = COLORS.map((name) => `--${name}: ${theme.colors[name]};`).join(" ");
  return `:root { ${colors} --on-accent: ${readableOn(theme.colors.accent)}; --heading: ${theme.heading}; --body: ${theme.body}; }`;
}

/** Takes the first image out of the tokens, for the two image layouts. */
function takeImage(list: Token[]): Token | undefined {
  for (const token of list) {
    if (token.type !== "paragraph" || !token.tokens) continue;
    const at = token.tokens.findIndex((item) => item.type === "image");
    if (at < 0) continue;
    const [image] = token.tokens.splice(at, 1);
    if (token.tokens.every((item) => item.raw.trim() === "")) list.splice(list.indexOf(token), 1);
    return image;
  }
  return undefined;
}

function slideHtml(slide: Slide, index: number, count: number, image: (src: string, alt: string) => string): string {
  const list = parseMarkdown(slide.markdown);
  let figure = "";
  let body: string;
  if (slide.right !== undefined) {
    const first = list.findIndex((token) => token.type !== "heading" && token.type !== "space");
    const split = first < 0 ? list.length : first;
    const columns = [list.slice(split), parseMarkdown(slide.right)].map((part) => `<div>${blocks(part, image)}</div>`);
    body = `${blocks(list.slice(0, split), image)}\n<div class="cols">${columns.join("\n")}</div>`;
  } else {
    if (slide.layout === "image-left" || slide.layout === "image-right") {
      const token = takeImage(list);
      if (token?.type === "image") figure = `<div class="half">${image(token.href, decodeEntities(token.text))}</div>\n`;
    }
    body = blocks(list, image);
  }
  const label = `Slide ${index + 1} of ${count}`;
  return `<section class="slide ${slide.layout}" data-n="${index + 1}" aria-roledescription="slide" aria-label="${label}">\n${figure}<div class="body">\n${body}\n</div>\n</section>`;
}

/** Builds the page. `folder` is where the deck's images live. The same input always gives the same bytes. */
export function renderDeck(deck: Deck, folder: string, themeName?: string, file = "deck.md"): string {
  const { theme } = resolveTheme(deck.meta, themeName, file);
  const lang = deck.meta.get("lang") ?? "en";
  if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(lang)) throw new DeckError(`${file}: lang must be a language code like "en", not "${lang}"`);
  const pages = deck.slides.map((slide, index) => slideHtml(slide, index, deck.slides.length, (src, alt) => {
    try {
      return `<img src="${embedImage(src, folder)}" alt="${escapeHtml(alt)}">`;
    } catch (error) {
      throw error instanceof DeckError ? new DeckError(`${file}:${slide.line}: slide ${index + 1}: ${error.message}`) : error;
    }
  }));
  const notes = deck.slides.map((slide) => `<aside class="notes" aria-label="Notes" hidden>${blocks(parseMarkdown(slide.notes || "No notes for this slide."), (_, alt) => escapeHtml(alt))}</aside>`);
  const style = `${tokens(theme)}\n${CSS}`;
  const policy = `default-src 'none'; img-src data:; style-src ${hash(style)}; script-src ${hash(SCRIPT)}; base-uri 'none'; form-action 'none'`;
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
${GENERATOR}
<title>${escapeHtml(deck.meta.get("title") ?? "Slides")}</title>
<style>${style}</style>
</head>
<body>
<main>
${pages.join("\n")}
</main>
${notes.join("\n")}
<div class="progress"></div>
<nav class="controls" aria-label="Slides"><button type="button" class="prev" aria-label="Previous slide">&#8249;</button><span class="status" aria-live="polite"></span><button type="button" class="next" aria-label="Next slide">&#8250;</button></nav>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
