// Finds slides that will look bad or lose content, before anybody opens the deck.
import type { Token, Tokens } from "marked";
import { safeUrl } from "./html.ts";
import { embedImage } from "./images.ts";
import { parseMarkdown, walk } from "./markdown.ts";
import { type Deck, DeckError, type Slide } from "./parse.ts";
import { COLORS, contrast, resolveTheme, TEXT_PAIRS } from "./themes.ts";

export interface Finding { rule: string; line: number; slide?: number; message: string }

export const LIMITS = { words: 70, shortWords: 40, bullets: 6, codeLines: 12, codeWidth: 80, narrowCodeWidth: 36, rows: 7, columns: 6 };

const KEYS = new Set<string>(["title", "theme", "lang", ...COLORS]);
const SHORT_LAYOUTS = new Set(["title", "section", "quote", "big-number"]);

/** Counts words that a person reads. Scripts without spaces, like Chinese, count two characters as one word. */
function countWords(text: string): number {
  const dense = text.match(/[぀-ヿ㐀-鿿가-힯]/g)?.length ?? 0;
  const spaced = text.replace(/[぀-ヿ㐀-鿿가-힯]/g, " ").match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’.,-]*/gu)?.length ?? 0;
  return spaced + Math.ceil(dense / 2);
}

function lintSlide(slide: Slide, folder: string, add: (rule: string, message: string) => void): void {
  const parts = [parseMarkdown(slide.markdown), ...(slide.right === undefined ? [] : [parseMarkdown(slide.right)])];
  const narrow = slide.layout === "two-col" || slide.layout.startsWith("image-");
  let words = 0;
  let headings = 0;
  let images = 0;
  let content = false;
  for (const part of parts) {
    let bullets = 0;
    walk(part, (token: Token) => {
      if (token.type !== "space" && token.type !== "def" && !token.raw.trim().startsWith("<!--")) content = true;
      if (token.type === "text" && !("tokens" in token && token.tokens)) words += countWords(token.text);
      if (token.type === "codespan") words += countWords(token.text);
      if (token.type === "heading") headings += 1;
      if (token.type === "list_item") bullets += 1;
      if (token.type === "html" && !/^\s*(<!--|<br\s*\/?>)/i.test(token.raw)) add("html", `raw HTML is shown as text, not as HTML: ${token.raw.trim().slice(0, 40)}`);
      if (token.type === "link" && safeUrl(token.href) === undefined) add("link", `the link to "${token.href.slice(0, 40)}" is removed. Use http, https, mailto or tel`);
      if (token.type === "image") {
        images += 1;
        if (token.text.trim() === "") add("missing-alt", `image "${token.href}" has no alt text. Write ![what it shows](${token.href})`);
        try {
          embedImage(token.href, folder);
        } catch (error) {
          if (!(error instanceof DeckError)) throw error;
          add("image", error.message);
        }
      }
      if (token.type === "code") {
        const lines = token.text.split("\n");
        const width = Math.max(...lines.map((line: string) => line.length));
        const limit = narrow ? LIMITS.narrowCodeWidth : LIMITS.codeWidth;
        if (lines.length > LIMITS.codeLines) add("crowded", `${lines.length} lines of code, the limit is ${LIMITS.codeLines}. Show only the lines you talk about`);
        if (width > limit) add("crowded", `a code line has ${width} characters, the limit here is ${limit}`);
      }
      if (token.type === "table") {
        const table = token as Tokens.Table;
        if (table.rows.length > LIMITS.rows) add("crowded", `a table with ${table.rows.length} rows, the limit is ${LIMITS.rows}`);
        if (table.header.length > LIMITS.columns) add("crowded", `a table with ${table.header.length} columns, the limit is ${LIMITS.columns}`);
      }
    });
    if (bullets > LIMITS.bullets) add("crowded", `${bullets} bullets${parts.length > 1 ? " in one column" : ""}, the limit is ${LIMITS.bullets}. Split the slide`);
  }
  const limit = SHORT_LAYOUTS.has(slide.layout) ? LIMITS.shortWords : LIMITS.words;
  if (words > limit) add("crowded", `${words} words, the limit for ${slide.layout} is ${limit}. Split the slide or move detail to Note:`);
  if (!content) add("empty", "the slide has no visible content");
  else if (headings === 0 && slide.layout !== "quote") add("missing-title", "the slide has no heading. Start it with ## and a short title");
  if (slide.layout === "two-col" && slide.right === undefined) add("layout", "two-col needs a <!-- column --> line between the columns");
  if (slide.layout !== "two-col" && slide.right !== undefined) add("layout", `<!-- column --> works with two-col, not with ${slide.layout}`);
  if (slide.layout.startsWith("image-") && images === 0) add("layout", `${slide.layout} needs an image`);
}

export function lintDeck(deck: Deck, folder: string, themeName?: string, file = "deck.md"): Finding[] {
  const findings: Finding[] = [];
  const top = (rule: string, message: string, line = 1): void => void findings.push({ rule, line, message });
  if (!deck.meta.get("title")) top("missing-title", 'the deck has no title. Add "title: ..." between --- lines at the top');
  for (const key of deck.meta.keys()) if (!KEYS.has(key)) top("unknown-key", `"${key}" is not a known setting. Use ${[...KEYS].join(", ")}`);
  if (deck.openFence !== undefined) top("open-fence", "this code fence is never closed, so the rest of the deck is code", deck.openFence);
  const { theme } = resolveTheme(deck.meta, themeName, file);
  for (const [front, back] of TEXT_PAIRS) {
    const ratio = contrast(theme.colors[front], theme.colors[back]);
    if (ratio < 4.5) top("contrast", `${front} on ${back} has a contrast of ${ratio.toFixed(1)}:1, text needs 4.5:1`);
  }
  deck.slides.forEach((slide, index) => {
    lintSlide(slide, folder, (rule, message) => findings.push({ rule, line: slide.line, slide: index + 1, message }));
  });
  return findings;
}
