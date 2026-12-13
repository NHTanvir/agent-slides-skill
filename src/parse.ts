// deck.md to slides. `---` splits slides, but not inside a code fence or a comment.

export const LAYOUTS = ["title", "section", "bullets", "two-col", "image-left", "image-right", "quote", "big-number"] as const;
export type Layout = (typeof LAYOUTS)[number];

/** Wrong input from the user. The CLI prints the message without a stack trace and exits with 2. */
export class DeckError extends Error {}

export interface Slide {
  /** Line in deck.md where the slide starts. */
  line: number;
  layout: Layout;
  /** Markdown of the slide, or of its left column. */
  markdown: string;
  /** Markdown of the right column, for two-col. */
  right?: string;
  notes: string;
}

export interface Deck {
  meta: Map<string, string>;
  slides: Slide[];
  /** Line of a code fence that is never closed. */
  openFence?: number;
}

interface Line { text: string; line: number; plain: boolean }

/** Reads `key: value` lines between two `---` lines at the very top. Returns the number of lines used. */
function frontmatter(lines: string[], meta: Map<string, string>): number {
  if (lines[0]?.trimEnd() !== "---") return 0;
  const end = lines.findIndex((line, index) => index > 0 && line.trimEnd() === "---");
  const inner = lines.slice(1, end);
  // Without this check, a deck that starts with a slide break would lose its first slide.
  if (end < 0 || !inner.every((line) => line.trim() === "" || /^[a-z][\w-]*:(\s|$)/i.test(line))) return 0;
  for (const line of inner.filter((item) => item.trim() !== "")) {
    const colon = line.indexOf(":");
    meta.set(line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim().replace(/^(["'])(.*)\1$/, "$2"));
  }
  return end + 1;
}

/** Marks which lines are normal Markdown, and which belong to a code fence or a multi-line comment. */
function scan(lines: string[], offset: number): { lines: Line[]; openFence?: number } {
  let fence: { marker: string; line: number } | undefined;
  let comment = false;
  const result = lines.map((text, index): Line => {
    const line = offset + index + 1;
    if (fence) {
      const close = /^[\s>]*(`{3,}|~{3,})\s*$/.exec(text)?.[1];
      if (close?.startsWith(fence.marker)) fence = undefined;
      return { text, line, plain: false };
    }
    if (comment) {
      if (text.includes("-->")) comment = false;
      return { text, line, plain: false };
    }
    const open = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(?:(`{3,})[^`]*|(~{3,}).*)$/.exec(text);
    if (open) {
      fence = { marker: (open[1] ?? open[2])!, line };
      return { text, line, plain: false };
    }
    if (/^\s*<!--/.test(text) && !text.includes("-->")) {
      comment = true;
      return { text, line, plain: false };
    }
    return { text, line, plain: true };
  });
  return { lines: result, openFence: fence?.line };
}

function toSlide(lines: Line[], file: string): Slide {
  const left: string[] = [];
  const right: string[] = [];
  const notes: string[] = [];
  let target = left;
  let layout: Layout | undefined;
  for (const { text, line, plain } of lines) {
    const directive = plain ? /^\s*<!--\s*(layout|column)\b\s*:?\s*(.*?)\s*-->\s*$/i.exec(text) : null;
    const note = plain && target !== notes ? /^notes?:\s?(.*)$/i.exec(text) : null;
    if (directive?.[1]?.toLowerCase() === "layout") {
      layout = LAYOUTS.find((name) => name === directive[2]);
      if (!layout) throw new DeckError(`${file}:${line}: unknown layout "${directive[2]}". Use one of: ${LAYOUTS.join(", ")}`);
    } else if (directive) {
      target = right;
    } else if (note) {
      target = notes;
      notes.push(note[1] ?? "");
    } else {
      target.push(text);
    }
  }
  const first = lines.find((line) => line.text.trim() !== "") ?? lines[0];
  const slide: Slide = { line: first?.line ?? 1, layout: layout ?? "bullets", markdown: left.join("\n").trim(), notes: notes.join("\n").trim() };
  if (right.length > 0) slide.right = right.join("\n").trim();
  if (layout === undefined) {
    if (right.length > 0) slide.layout = "two-col";
    else if (/^# .+$/m.test(slide.markdown) && slide.markdown.startsWith("# ")) slide.layout = "title";
  }
  return slide;
}

export function parseDeck(source: string, file = "deck.md"): Deck {
  const all = source.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const meta = new Map<string, string>();
  const skip = frontmatter(all, meta);
  const { lines, openFence } = scan(all.slice(skip), skip);
  const groups: Line[][] = [[]];
  for (const line of lines) {
    if (line.plain && /^ {0,3}-{3,}\s*$/.test(line.text)) groups.push([]);
    else groups.at(-1)?.push(line);
  }
  // Empty slides come from a break at the start or end of the file. They are never wanted.
  const slides = groups.filter((group) => group.some((line) => line.text.trim() !== "")).map((group) => toSlide(group, file));
  if (slides.length === 0) throw new DeckError(`${file}: there are no slides. Write Markdown and put --- between slides`);
  return openFence === undefined ? { meta, slides } : { meta, slides, openFence };
}
