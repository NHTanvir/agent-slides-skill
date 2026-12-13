// Four themes as colour tokens and system fonts, plus the WCAG contrast check that lint and the tests use.
import { DeckError } from "./parse.ts";

export const COLORS = ["background", "text", "muted", "accent", "surface"] as const;
export type ColorName = (typeof COLORS)[number];

export interface Theme {
  about: string;
  colors: Record<ColorName, string>;
  heading: string;
  body: string;
}

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const SERIF = 'Charter, "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "DejaVu Serif", serif';

export const THEMES: Record<string, Theme> = {
  ink: {
    about: "Dark blue-black with a warm amber accent. For talks in a dim room.",
    colors: { background: "#10141f", text: "#f3f1ea", muted: "#a9b0c0", accent: "#f2b34c", surface: "#1c2233" },
    heading: SANS, body: SANS,
  },
  paper: {
    about: "Warm white with serif headings and a brick red accent. For reading and for print.",
    colors: { background: "#fbf8f1", text: "#231f1a", muted: "#665d51", accent: "#a63a22", surface: "#f0eadc" },
    heading: SERIF, body: SANS,
  },
  studio: {
    about: "Clean white with a strong blue accent. For product and status updates.",
    colors: { background: "#ffffff", text: "#12161c", muted: "#55606e", accent: "#1d4fd8", surface: "#eef2f8" },
    heading: SANS, body: SANS,
  },
  contrast: {
    about: "Black and white with yellow. For weak projectors and large rooms.",
    colors: { background: "#000000", text: "#ffffff", muted: "#d6d6d6", accent: "#ffd60a", surface: "#1f1f1f" },
    heading: SANS, body: SANS,
  },
};

export const DEFAULT_THEME = "ink";

const channels = (hex: string): number[] => {
  const long = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&") : hex;
  return [1, 3, 5].map((at) => Number.parseInt(long.slice(at, at + 2), 16) / 255);
};

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = channels(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two hex colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Black or white, whichever is easier to read on the colour. */
export const readableOn = (color: string): string => (contrast("#ffffff", color) >= contrast("#111111", color) ? "#ffffff" : "#111111");

/** Colour pairs that carry text in the slide CSS. */
export const TEXT_PAIRS: [ColorName, ColorName][] = [
  ["text", "background"], ["muted", "background"], ["accent", "background"], ["text", "surface"], ["accent", "surface"],
];

/** The theme of a deck. Only known names and plain hex colours pass, so no value can add CSS. */
export function resolveTheme(meta: Map<string, string>, override?: string, file = "deck.md"): { name: string; theme: Theme } {
  const name = override ?? meta.get("theme") ?? DEFAULT_THEME;
  const base = Object.hasOwn(THEMES, name) ? THEMES[name] : undefined;
  if (!base) throw new DeckError(`${file}: unknown theme "${name}". Use one of: ${Object.keys(THEMES).join(", ")}`);
  const colors = { ...base.colors };
  for (const key of COLORS) {
    const value = meta.get(key);
    if (value === undefined) continue;
    if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) throw new DeckError(`${file}: ${key} must be a hex colour like "#1d4fd8", not "${value}"`);
    colors[key] = value;
  }
  return { name, theme: { ...base, colors } };
}
