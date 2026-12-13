#!/usr/bin/env node

// src/cli.ts
import { existsSync as existsSync2, readFileSync as readFileSync3, statSync, writeFileSync } from "node:fs";
import { dirname, extname as extname2, relative as relative2, resolve as resolve2 } from "node:path";
import { parseArgs } from "node:util";

// src/html.ts
var CHARS = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
var escapeHtml = (text) => text.replace(/[&<>"']/g, (char) => CHARS[char] ?? char);
var ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\xA0",
  colon: ":",
  copy: "\xA9",
  reg: "\xAE",
  trade: "\u2122",
  ndash: "\u2013",
  mdash: "\u2014",
  hellip: "\u2026",
  middot: "\xB7",
  times: "\xD7",
  larr: "\u2190",
  rarr: "\u2192",
  deg: "\xB0",
  euro: "\u20AC"
};
function decodeEntities(text) {
  return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (whole, dec, hex, name) => {
    if (name) return ENTITIES[name] ?? whole;
    const code = dec ? Number(dec) : Number.parseInt(hex, 16);
    const valid = code > 0 && code <= 1114111 && !(code >= 55296 && code <= 57343);
    return valid ? String.fromCodePoint(code) : "\uFFFD";
  });
}
var SCHEMES = /* @__PURE__ */ new Set(["http", "https", "mailto", "tel"]);
function schemeOf(url) {
  return /^([a-z][a-z0-9+.-]*):/i.exec(url)?.[1]?.toLowerCase() ?? "";
}
function safeUrl(raw) {
  const url = decodeEntities(raw).replace(/[\u0000-\u001f\u007f]/g, "").trim().replace(/ /g, "%20");
  const scheme = schemeOf(url);
  return scheme === "" || SCHEMES.has(scheme) ? url : void 0;
}

// src/images.ts
import { readFileSync, realpathSync } from "node:fs";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";

// src/parse.ts
var LAYOUTS = ["title", "section", "bullets", "two-col", "image-left", "image-right", "quote", "big-number"];
var DeckError = class extends Error {
};
function frontmatter(lines, meta) {
  if (lines[0]?.trimEnd() !== "---") return 0;
  const end = lines.findIndex((line, index) => index > 0 && line.trimEnd() === "---");
  const inner = lines.slice(1, end);
  if (end < 0 || !inner.every((line) => line.trim() === "" || /^[a-z][\w-]*:(\s|$)/i.test(line))) return 0;
  for (const line of inner.filter((item) => item.trim() !== "")) {
    const colon = line.indexOf(":");
    meta.set(line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim().replace(/^(["'])(.*)\1$/, "$2"));
  }
  return end + 1;
}
function scan(lines, offset) {
  let fence;
  let comment = false;
  const result = lines.map((text, index) => {
    const line = offset + index + 1;
    if (fence) {
      const close = /^[\s>]*(`{3,}|~{3,})\s*$/.exec(text)?.[1];
      if (close?.startsWith(fence.marker)) fence = void 0;
      return { text, line, plain: false };
    }
    if (comment) {
      if (text.includes("-->")) comment = false;
      return { text, line, plain: false };
    }
    const open = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(?:(`{3,})[^`]*|(~{3,}).*)$/.exec(text);
    if (open) {
      fence = { marker: open[1] ?? open[2], line };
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
function toSlide(lines, file) {
  const left = [];
  const right = [];
  const notes = [];
  let target = left;
  let layout;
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
  const slide = { line: first?.line ?? 1, layout: layout ?? "bullets", markdown: left.join("\n").trim(), notes: notes.join("\n").trim() };
  if (right.length > 0) slide.right = right.join("\n").trim();
  if (layout === void 0) {
    if (right.length > 0) slide.layout = "two-col";
    else if (/^# .+$/m.test(slide.markdown) && slide.markdown.startsWith("# ")) slide.layout = "title";
  }
  return slide;
}
function parseDeck(source, file = "deck.md") {
  const all = source.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const meta = /* @__PURE__ */ new Map();
  const skip = frontmatter(all, meta);
  const { lines, openFence } = scan(all.slice(skip), skip);
  const groups = [[]];
  for (const line of lines) {
    if (line.plain && /^ {0,3}-{3,}\s*$/.test(line.text)) groups.push([]);
    else groups.at(-1)?.push(line);
  }
  const slides = groups.filter((group) => group.some((line) => line.text.trim() !== "")).map((group) => toSlide(group, file));
  if (slides.length === 0) throw new DeckError(`${file}: there are no slides. Write Markdown and put --- between slides`);
  return openFence === void 0 ? { meta, slides } : { meta, slides, openFence };
}

// src/images.ts
var TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml"
};
function inside(folder, path) {
  const way = relative(folder, path);
  return way !== "" && way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}
function embedImage(source, folder) {
  let name = decodeEntities(source).trim();
  if (schemeOf(name) !== "" || name.startsWith("//")) throw new DeckError(`image "${name}" is not a local file. Save it in the deck's folder and link that file`);
  try {
    name = decodeURIComponent(name);
  } catch {
  }
  const type = TYPES[extname(name).toLowerCase()];
  if (!type) throw new DeckError(`image "${name}" has no supported type. Use ${Object.keys(TYPES).join(", ")}`);
  let path;
  try {
    path = realpathSync(resolve(folder, name));
  } catch {
    throw new DeckError(`image "${name}" does not exist`);
  }
  if (isAbsolute(name) || !inside(realpathSync(folder), path)) throw new DeckError(`image "${name}" is outside the deck's folder`);
  try {
    return `data:${type};base64,${readFileSync(path).toString("base64")}`;
  } catch {
    throw new DeckError(`image "${name}" can't be read`);
  }
}

// node_modules/marked/lib/marked.esm.js
function X() {
  return { async: false, breaks: false, extensions: null, gfm: true, hooks: null, pedantic: false, renderer: null, silent: false, tokenizer: null, walkTokens: null };
}
var $ = X();
function Oe(l3) {
  $ = l3;
}
var W = { exec: () => null };
function Q(l3) {
  let e = [];
  return (t) => {
    let n = Math.max(0, Math.min(3, t - 1)), r = e[n];
    return r || (r = l3(n), e[n] = r), r;
  };
}
function h(l3, e = "") {
  let t = typeof l3 == "string" ? l3 : l3.source, n = { replace: (r, s) => {
    let i = typeof s == "string" ? s : s.source;
    return i = i.replace(x.caret, "$1"), t = t.replace(r, i), n;
  }, getRegex: () => new RegExp(t, e) };
  return n;
}
var Te = ((l3 = "") => {
  try {
    return !!new RegExp("(?<=1)(?<!1)" + l3);
  } catch {
    return false;
  }
})();
var Ge = "^ *([^\\n ].*)\\n {0,3}((?:\\| *)?:?-+:? *(?:\\| *:?-+:? *)*(?:\\| *)?)";
var x = { codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm, listInterruptsParagraph: /^ {0,3}(?:[*+-]|0{0,8}1[.)])[ \t]+[^ \t\n]/, outputLinkReplace: /\\([\[\]])/g, indentCodeCompensation: /^( {1,3})(?:`{3}|~{3})/, beginningSpace: /^[ \t]{1,3}/, endingHash: /#$/, startingSpaceChar: /^ /, endingSpaceChar: / $/, endingSpaceTabChar: /[ \t]$/, nonSpaceChar: /[^ ]/, newLineCharGlobal: /\n/g, tabCharGlobal: /\t/g, leadingSpaceTab: /^[ \t]+/, multipleSpaceGlobal: /\s+/g, multipleSpaceTabGlobal: /[ \t\r\n]+/g, blankLine: /^[ \t]*$/, doubleBlankLine: /\n[ \t]*\n[ \t]*$/, textIndentedContinuation: /^(?:\n(?: {4}| {0,3}\t)[ \t]*[^ \t\n][^\n]*)+/, blockquoteStart: /^ {0,3}>/, blockquoteSetextReplace: /\n {0,3}((?:=+|-+)[ \t]*)(?=\n|$)/g, blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm, blockquoteMarkerWhitespace: /^( {0,3}>)(\t[ \t]*)/gm, blockquoteFenceOpen: /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/, blockquoteFenceClose: /^ {0,3}(`{3,}|~{3,})[ \t]*$/, blockquoteListItemStart: /^ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)/, nestedBlockMarker: /^ {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?: |$)|> ?)/, listSetextUnderline: /^ {0,3}(?:=+|-+)[ \t]*$/, listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g, listIsTask: /^\[[ xX]\][ \t]+\S/, listReplaceTask: /^\[[ xX]\][ \t]+/, listTaskCheckbox: /\[[ xX]\]/, anyLine: /\n.*\n/, hrefBrackets: /^<(.*)>$/, tableHeader: new RegExp(Ge + "(?:\\n|$)"), tableDelimiter: /[:|]/, tableContent: /[^ \t\r\n]/, tableAlignChars: /^\||\| *$/g, tableRowBlankLine: /\n[ \t]*$/, tableAlignRight: /^ *-+: *$/, tableAlignCenter: /^ *:-+: *$/, tableAlignLeft: /^ *:-+ *$/, startATag: /^<a /i, endATag: /^<\/a>/i, startPreScriptTag: /^<(pre|code|kbd|script)(\s|>)/i, endPreScriptTag: /^<\/(pre|code|kbd|script)(\s|>)/i, startAngleBracket: /^</, endAngleBracket: />$/, pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/, unicodeAlphaNumeric: /[\p{L}\p{N}]/u, numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/, numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, escapeTest: /[&<>"']/, escapeReplace: /[&<>"']/g, escapeTestNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/, escapeReplaceNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, caret: /(^|[^\[])\^/g, percentDecode: /%25/g, findPipe: /\|/g, splitPipe: / \|/, slashPipe: /\\\|/g, carriageReturn: /\r\n|\r/g, spaceLine: /^ +$/gm, notSpaceStart: /^\S*/, endingNewline: /\n$/, listItemRegex: (l3) => new RegExp(`^( {0,3}${l3})((?:[	 ][^\\n]*)?(?:\\n|$))`), nextBulletRegex: Q((l3) => new RegExp(`^ {0,${l3}}(?:[*+-]|\\d{1,9}[.)])((?:[ 	][^\\n]*)?(?:\\n|$))`)), hrRegex: Q((l3) => new RegExp(`^ {0,${l3}}((?:-[ 	]*){3,}|(?:_[ 	]*){3,}|(?:\\*[ 	]*){3,})(?:\\n+|$)`)), fencesBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}(?:\`{3,}(?=[^\`\\n]*(?:\\n|$))|~~~)`)), headingBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}#{1,6}(?:[ \\t\\n]|$)`)), pedanticHeadingBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}#`)), htmlBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}(?:</?(?:${ye})(?:[ \\t]+|\\n|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, "i")), blockquoteBeginRegex: Q((l3) => new RegExp(`^ {0,${l3}}>`)), nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/, listTextInterrupt: /^(?:[><]|#{1,6}(?:[ \t]|$)|```|~~~|(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)|(?:=+|-+)[ \t]*$|(?:[-*_][ \t]*){3,}$)|\|/ };
var ct = /^(?:[ \t]*(?:\n|$))+/;
var ht = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
var dt = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}(?:(?=`)\1`*|(?=~)\1~*)[ \t]*(?=\n|$)|$)/;
var ie = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
var gt = /^ {0,3}(#{1,6})(?=[ \t\n]|$)(.*)(?:\n+|$)/;
var oe = / {0,3}#{1,6}(?:[ \t\n]|$)/;
var Pe = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
var ye = "address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul";
var ae = h(" {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag", ye).getRegex();
var Qe = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?![ \t]*\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
var We = (l3) => h(Qe).replace(/bull/g, Pe).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, l3).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/\|table/g, "").replace(/html/g, ae).getRegex();
var ve = We(oe);
var je = h(Qe).replace(/bull/g, Pe).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, oe).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/).replace(/html/g, ae).getRegex();
var Se = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
var kt = /^[^\n]+/;
var _e = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
var ft = h(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<(?:\\.|[^\n<>\\])*>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/).replace("label", _e).replace("title", /(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\\n]|\n(?!\n))*'|\((?:\\[\s\S]|[^()\\])*\))/).getRegex();
var xt = h(/^(bull)([ \t][^\n]*?)?(?:\n|$)/).replace(/bull/g, Pe).getRegex();
var Ce = /<!--(?:-?>|[\s\S]*?(?:-->|$))/;
var mt = h("^ {0,3}(?:<(script|pre|style|textarea)(?:[\\s>]|$)[\\s\\S]*?(?:</\\1>[^\\n]*\\n*|$)|comment[^\\n]*(\\n+|$)|<\\?[\\s\\S]*?(?:\\?>[^\\n]*\\n*|$)|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)|</?(tag)(?:[ \\t]+|\\n|/?>|$)[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*?[ \\t]*/?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|</[a-z][a-z0-9-]*\\s*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$))", "i").replace("comment", Ce).replace("tag", ye).replace("attribute", /[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?/).getRegex();
var $e = (l3, e = oe) => h(Se).replace("hr", ie).replace("heading", e).replace("|lheading", "").replace("|table", "").replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", l3).replace("html", ae).getRegex();
var bt = $e(x.listInterruptsParagraph);
var Ue = / {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|\n|$)/;
var Rt = $e(Ue);
var Ze = / {0,3}> ?(?:(?!blank)(paragraph)|[^\n]*)(?:\n|$)/;
var Ke = (l3) => h(/^(first)(?:next)*/).replace("first", h(Ze).replace("blank", /[ \t]*(?:\n|$)| {4}/).getRegex()).replace("next", h(Ze).replace("blank", /[ \t]*(?:\n|$)/).getRegex()).replace(/paragraph/g, l3).getRegex();
var Ot = Ke(Rt);
var Ie = { blockquote: Ot, code: ht, def: ft, fences: dt, heading: gt, hr: ie, html: mt, lheading: ve, lheadingAfterDef: h(ve).replace("(?: {4}| {0,3}\\t)|", "").getRegex(), list: xt, newline: ct, paragraph: bt, table: W, text: kt };
var Tt = h(Ge + "(?:\\n((?:(?! *\\n|hr|heading|blockquote|code|fences|list|html).*(?:\\n|$))*)\\n*|$)").replace("hr", ie).replace("heading", oe).replace("blockquote", " {0,3}>").replace("code", "(?: {4}| {0,3}	)[^\\n]").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", " {0,3}(?:[*+-]|0{0,8}1[.)])[ \\t]").replace("html", ae).getRegex();
var wt = { ...Ie, lheading: je, lheadingAfterDef: h(je).replace("(?: {4}| {0,3}\\t)|", "").getRegex(), table: Tt, paragraph: h(Se).replace("hr", ie).replace("heading", oe).replace("|lheading", "").replace("table", x.tableHeader).replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", x.listInterruptsParagraph).replace("html", ae).getRegex() };
var Xe = / {0,3}#{1,6}(?:\s|$)/;
var Pt = We(Xe);
var yt = { ...Ie, blockquote: Ke($e(Ue, Xe)), html: h(`^ *(?:comment(?: *\\n|\\s*$)|<(tag)[\\s\\S]+?</\\1>(?: *\\n{2,}|\\s*$)|<tag(?:"[^"]*"|'[^']*'|\\s[^'"/>\\s]*)*?/?>(?: *\\n{2,}|\\s*$))`).replace("comment", Ce).replace(/tag/g, "(?!(?:a|em|strong|small|s|cite|q|dfn|abbr|data|time|code|var|samp|kbd|sub|sup|i|b|u|mark|ruby|rt|rp|bdi|bdo|span|br|wbr|ins|del|img)\\b)\\w+(?!:|[^\\w\\s@]*@)\\b").getRegex(), def: /^ *\[([^\]]+)\]: *<?([^\s>]+)>?(?: +(["(][^\n]+[")]))? *(?:\n+|$)/, heading: /^(#{1,6})(.*)(?:\n+|$)/, fences: W, lheading: /^(.+?)\n {0,3}(=+|-+) *(?:\n+|$)/, paragraph: h(Se).replace("hr", ie).replace("heading", ` *#{1,6} *[^
]`).replace("|table", "").replace("blockquote", " {0,3}>").replace("|fences", "").replace("|list", "").replace("|html", "").replace("|tag", "").replace("lheading", Pt).getRegex() };
var St = /^\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/;
var _t = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/;
var Ve = /^( {2,}|\\)\n(?!\s*$)[ \t]*/;
var Ct = /^(`+|[^`])(?:(?= {2,}\n)|[\s\S]*?(?:(?=[\\<!\[`*_]|\b_|$)|[^ ](?= {2,}\n)))/;
var M = /[\p{P}\p{S}]/u;
var V = /[\s\p{P}\p{S}]/u;
var J = /[^\s\p{P}\p{S}]/u;
var $t = h(/^((?![*_])punctSpace)/, "u").replace(/punctSpace/g, V).getRegex();
var It = /[\p{Pi}\p{Ps}"']/u;
var Je = /(?!~)[\p{P}\p{S}]/u;
var Lt = /(?!~)[\s\p{P}\p{S}]/u;
var At = /(?:[^\s\p{P}\p{S}]|~)/u;
var Et = h(/link|precode-code|html/, "g").replace("link", /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/).replace("precode-", Te ? "(?<!`)()" : "(^^|[^`])").replace("code", /(?<b>`+)[^`]+\k<b>(?!`)/).replace("html", /<(?! )[^<>]*?>/).getRegex();
var Ye = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;
var zt = h(Ye, "u").replace(/punct/g, M).getRegex();
var Mt = h(Ye, "u").replace(/punct/g, Je).getRegex();
var Bt = /^(?:\*+(?:((?!\*)(?!openQuote)punct)|([^\s*]))?)|^_+(?:((?!_)(?!openQuote)punct)|([^\s_]))?/;
var Dt = h(Bt, "u").replace(/openQuote/g, It).replace(/punct/g, M).getRegex();
var et = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)punctSpace(\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|notPunctSpace(\\*+)(?=notPunctSpace)";
var qt = h(et, "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Ht = h(et, "gu").replace(/\(\?=\[\\s\]\|\$\)/g, "(?=~*(?:[\\s]|$))").replace(/\(\?=punctSpace\|\$\)/g, "(?=~*(?:punctSpace|$))").replace(/\(\?=notPunctSpace\)/g, `(?=~*${J.source})`).replace(/\(\?=punct\)/g, "(?=~*punct)").replace(/notPunctSpace/g, At).replace(/punctSpace/g, Lt).replace(/punct/g, Je).getRegex();
var vt = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)[\\s](\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|(?:(?!\\*)punct|notPunctSpace)(\\*+)(?!\\*)(?=notPunctSpace)";
var jt = h(vt, "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Zt = h("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)punctSpace(_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)", "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Nt = "^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)[\\s](_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)|(?:(?!_)punct|notPunctSpace)(_+)(?!_)(?=notPunctSpace)";
var Ft = h(Nt, "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Gt = h(/^~~?(?:((?!~)punct)|[^\s~])/, "u").replace(/punct/g, M).getRegex();
var Qt = "^[^~]+(?=[^~])|(?!~)punct(~~?)(?=[\\s]|$)|notPunctSpace(~~?)(?!~)(?=punctSpace|$)|(?!~)punctSpace(~~?)(?=notPunctSpace)|[\\s](~~?)(?!~)(?=punct)|(?!~)punct(~~?)(?!~)(?=punct)|notPunctSpace(~~?)(?=notPunctSpace)";
var Wt = h(Qt, "gu").replace(/notPunctSpace/g, J).replace(/punctSpace/g, V).replace(/punct/g, M).getRegex();
var Ut = h(/\\(punct)/, "gu").replace(/punct/g, M).getRegex();
var Kt = h(/(`+)(?:[^`]|[^`][\s\S]*?[^`])\1(?!`)|`+|\\(punct)/, "gu").replace(/punct/g, M).getRegex();
var Xt = h(/^<(scheme:[^ \x00-\x1f<>]*|email)>/).replace("scheme", /[a-zA-Z][a-zA-Z0-9+.-]{1,31}/).replace("email", /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/).getRegex();
var Vt = h(Ce).replace("(?:-->|$)", "-->").getRegex();
var Jt = h("^comment|^</[a-zA-Z][a-zA-Z0-9-]*\\s*>|^<[a-zA-Z][a-zA-Z0-9-]*(?:attribute)*?\\s*/?>|^<\\?[\\s\\S]*?\\?>|^<![a-zA-Z]+\\s[\\s\\S]*?>|^<!\\[CDATA\\[[\\s\\S]*?\\]\\]>").replace("comment", Vt).replace("attribute", /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/).getRegex();
var tt = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
var de = h(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\])|[^\[\]\\`])*?/).replace("brackets", tt).getRegex();
var ge = /\\[^ \t\n\x00-\x1f]|\\(?=[ \t\n])|[^ \t\n\x00-\x1f\\()]/;
var Yt = h(/\((?:char)*\)/).replace("char", ge).getRegex();
var en = h(/\((?:char|p1)*\)/).replace("char", ge).replace("p1", Yt).getRegex();
var tn = h(/\((?:char|p2)*\)/).replace("char", ge).replace("p2", en).getRegex();
var nn = h(/(?!<)(?:char|p3)+/).replace("char", ge).replace("p3", tn).getRegex();
var rn = h(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/).replace("label", de).replace("href", h(/<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))/).replace("bareHref", nn).getRegex()).replace("title", /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)/).getRegex();
var sn = h(/^!?\[(label)\]\[(ref)\]/).replace("label", de).replace("ref", _e).getRegex();
var on = h(/^!?\[(ref)\](?:\[\])?/).replace("ref", _e).getRegex();
var Ne = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\]){1,999}/;
var an = h(/(?:[^\[\]\\`]*(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\]))){0,999}?[^\[\]\\`]*?/).replace("brackets", tt).getRegex();
var ln = h("reflink|nolink(?!\\()", "g").replace("reflink", h(/^!?\[(label)\]\[(ref)\]/).replace("label", an).replace("ref", Ne).getRegex()).replace("nolink", h(/^!?\[(ref)\](?:\[\])?/).replace("ref", Ne).getRegex()).getRegex();
var Fe = /[hH][tT][tT][pP][sS]?|[fF][tT][pP]/;
var un = /[A-Za-z0-9._+-]+@[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/;
var pn = h(/(?:mailto:email|xmpp:email(?:\/[A-Za-z0-9@.]+)?)/).replace(/email/g, un).getRegex();
var Le = { _backpedal: W, anyPunctuation: Ut, anyPunctuationOutsideCode: Kt, autolink: Xt, blockSkip: Et, br: Ve, code: _t, del: W, delLDelim: W, delRDelim: W, emStrongLDelim: zt, emStrongRDelimAst: qt, emStrongRDelimUnd: Zt, escape: St, link: rn, nolink: on, punctuation: $t, reflink: sn, reflinkSearch: ln, tag: Jt, text: Ct, url: W };
var cn = { ...Le, emStrongLDelim: Dt, emStrongRDelimAst: jt, emStrongRDelimUnd: Ft, link: h(/^!?\[(label)\]\((.*?)\)/).replace("label", de).getRegex(), reflink: h(/^!?\[(label)\]\s*\[([^\]]*)\]/).replace("label", de).getRegex() };
var we = { ...Le, emStrongRDelimAst: Ht, emStrongLDelim: Mt, delLDelim: Gt, delRDelim: Wt, url: h(/^emailProtocol|^((?:protocol):\/\/|www\.)(?:[a-zA-Z0-9\-]+\.?)+[^\s<]*|^email/).replace("emailProtocol", pn).replace("protocol", Fe).replace("email", /[A-Za-z0-9._+-]+(@)[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/).getRegex(), _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/, del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/, text: h(/^(?:[A-Za-z0-9.+-]+(?=@)|[^a-zA-Z0-9](?=emailProtocol)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocolStart(?:protocol):\/\/|wwwStart|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@))))/).replace("protocolStart", Te ? "(?<![a-zA-Z])" : "").replace("protocol", Fe).replace(/emailProtocol/g, /(?:mailto|xmpp):/).replace("wwwStart", Te ? "(?<![^\\s*_~(])www\\." : "www\\.").getRegex() };
var hn = { ...we, br: h(Ve).replace("{2,}", "*").getRegex(), text: h(we.text).replace("\\b_", "\\b_| {2,}\\n").replace(/\{2,\}/g, "*").getRegex() };
var le = { normal: Ie, gfm: wt, pedantic: yt };
var Y = { normal: Le, gfm: we, breaks: hn, pedantic: cn };
var dn = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
var nt = (l3) => dn[l3];
function P(l3, e) {
  if (e) {
    if (x.escapeTest.test(l3)) return l3.replace(x.escapeReplace, nt);
  } else if (x.escapeTestNoEncode.test(l3)) return l3.replace(x.escapeReplaceNoEncode, nt);
  return l3;
}
function st(l3) {
  return x.numericCharacterReference.test(l3) ? l3.replace(x.numericCharacterReferenceOrAmpersand, (e, t, n) => {
    if (t === void 0 && n === void 0) return "&amp;";
    let r = t === void 0 ? Number.parseInt(n, 16) : Number.parseInt(t, 10);
    return r === 0 || r > 1114111 || r >= 55296 && r <= 57343 ? "\uFFFD" : r === 38 ? "&amp;" : String.fromCodePoint(r);
  }) : l3;
}
function Ae(l3) {
  try {
    l3 = encodeURI(l3).replace(x.percentDecode, "%");
  } catch {
    return null;
  }
  return l3;
}
function ke(l3, e) {
  let t = l3.replace(x.findPipe, (s, i, o) => {
    let a = false, p = i;
    for (; --p >= 0 && o[p] === "\\"; ) a = !a;
    return a ? "|" : " |";
  }), n = t.split(x.splitPipe), r = 0;
  if (x.tableContent.test(n[0]) || n.shift(), n.length > 0 && !x.tableContent.test(n[n.length - 1]) && n.pop(), e) if (n.length > e) n.splice(e);
  else for (; n.length < e; ) n.push("");
  for (; r < n.length; r++) {
    let s = n[r], i = s.search(x.tableContent);
    if (i === -1) {
      n[r] = "";
      continue;
    }
    let o = s.length;
    for (; !x.tableContent.test(s[o - 1]); ) o--;
    n[r] = s.slice(i, o).replace(x.slashPipe, "|");
  }
  return n;
}
function B(l3, e, t) {
  let n = l3.length;
  if (n === 0) return "";
  let r = 0;
  for (; r < n; ) {
    let s = l3.charAt(n - r - 1);
    if (s === e && !t) r++;
    else if (s !== e && t) r++;
    else break;
  }
  return l3.slice(0, n - r);
}
function Ee(l3) {
  let e = l3.split(`
`), t = e.length - 1;
  for (; t >= 0 && x.blankLine.test(e[t]); ) t--;
  return e.length - t <= 2 ? l3 : e.slice(0, t + 1).join(`
`);
}
function te(l3, e = false) {
  let t = e ? x.multipleSpaceGlobal : x.multipleSpaceTabGlobal;
  return l3.trim().replace(t, " ").toLowerCase().toUpperCase().toLowerCase();
}
function ze(l3, e) {
  if (l3.indexOf(e[0]) === -1 && l3.indexOf(e[1]) === -1) return -1;
  let t = 0;
  for (let n = 0; n < l3.length; n++) if (l3[n] === "\\") n++;
  else if (l3[n] === e[0]) t++;
  else if (l3[n] === e[1] && (t--, t < 0)) return n;
  return t > 0 ? -2 : -1;
}
var ee = /* @__PURE__ */ new WeakMap();
function Me(l3) {
  let e = { "*": -1, _: -1 }, t = -1, n = l3.length;
  for (let r = 0; r < n; r++) {
    let s = l3[r];
    if (s !== "*" && s !== "_" && s !== "~") continue;
    let i = r === 0 ? `
` : l3[r - 1], o = r + 1;
    for (; o < n && l3[o] === s; ) o++;
    i !== " " && i !== "	" && i !== `
` && i !== "\r" && i !== "\f" && (s === "~" ? t = r : e[s] = r), r = o - 1;
  }
  return { maskedSrc: l3, lastPossibleEmStrongCloserIndex: e, lastPossibleDelCloserIndex: t };
}
function it(l3, e) {
  let t = Me(e), n = ee.get(l3);
  n ? n.push(t) : ee.set(l3, [t]);
}
function ot(l3) {
  let e = ee.get(l3);
  e && (e.pop(), e.length === 0 && ee.delete(l3));
}
function fe(l3, e, t) {
  let n = ee.get(l3)?.at(-1);
  return n && n.maskedSrc === e ? n.lastPossibleEmStrongCloserIndex[t] : Me(e).lastPossibleEmStrongCloserIndex[t];
}
function xe(l3, e) {
  let t = ee.get(l3)?.at(-1);
  return t && t.maskedSrc === e ? t.lastPossibleDelCloserIndex : Me(e).lastPossibleDelCloserIndex;
}
function ne(l3, e = 0) {
  let t = e, n = "";
  for (let r of l3) if (r === "	") {
    let s = 4 - t % 4;
    n += " ".repeat(s), t += s;
  } else n += r, t++;
  return n;
}
function at(l3) {
  let e, t = false;
  return l3.map((n) => {
    if (t) return n;
    let { depth: r, expanded: s, keptIndent: i, content: o } = gn(n, e?.depth ?? 1 / 0);
    if (e?.depth !== r && (e = void 0), e) {
      let p = x.blockquoteFenceClose.exec(o)?.[1];
      return !p || p[0] !== e.marker[0] || p.length < e.marker.length ? i : (e = void 0, s);
    }
    if (t = x.blockquoteListItemStart.test(o), t) return n;
    let a = x.blockquoteFenceOpen.exec(o)?.[1];
    return a && (e = { marker: a, depth: r }), s;
  }).join(`
`);
}
function gn(l3, e) {
  let t = 0, n = 0, r = 0, s = 0, i = "";
  for (; r < e; ) {
    let u = t, d = n;
    for (; l3[u] === " " || l3[u] === "	"; ) d += rt(l3[u], d), u++;
    if (l3[u] !== ">" || d - s > 3) break;
    i += " ".repeat(d - n) + ">", r++, t = u + 1, n = d + 1, s = l3[t] === " " || l3[t] === "	" ? n + 1 : n;
  }
  if (r === 0) return { depth: r, expanded: l3, keptIndent: l3, content: l3 };
  let o = "", a = "";
  for (; (l3[t] === " " || l3[t] === "	") && n < s + 4; ) {
    let u = rt(l3[t], n);
    o += " ".repeat(u), a += n < s && u > 1 ? " ".repeat(u) : l3[t], n += u, t++;
  }
  let p = l3.slice(t);
  return { depth: r, expanded: i + o + p, keptIndent: i + a + p, content: " ".repeat(Math.max(0, n - s)) + p };
}
function rt(l3, e) {
  return l3 === "	" ? 4 - e % 4 : 1;
}
function kn(l3, e) {
  let t = "";
  for (let n = 0; n < l3.length; n++) {
    if (l3[n] === "`") {
      let r = e.inline.code.exec(l3.slice(n));
      if (r) {
        t += r[0], n += r[0].length - 1;
        continue;
      }
    }
    if (l3[n] === "\\" && (l3[n + 1] === "[" || l3[n + 1] === "]")) {
      t += l3[n + 1], n++;
      continue;
    }
    t += l3[n];
  }
  return t;
}
function lt(l3, e, t, n, r) {
  let s = e.href, i = e.title || null, o = kn(l3[1], r), a = l3[0].charAt(0) === "!", p = n.state.inLink, u = n.state.linkEmitted, d = n.state.inRawBlock;
  n.state.inLink = true, n.state.linkEmitted = false;
  let k = n.inlineTokens(o), g = n.state.linkEmitted;
  if (n.state.linkEmitted = u, n.state.inLink = p, !a) {
    if (g) {
      n.state.inRawBlock = d;
      return;
    }
    n.state.linkEmitted = true;
  }
  return { type: a ? "image" : "link", raw: t, href: s, title: i, text: o, tokens: k };
}
function fn(l3, e, t, n) {
  let r = l3.match(t.other.indentCodeCompensation);
  if (r === null) return e;
  let s = r[1].length;
  return e.split(`
`).map((i) => {
    let o = i.match(t.other.beginningSpace);
    if (o === null) return i;
    let [a] = o, p = a.indexOf("	");
    if (p !== -1 && p < s) {
      if (n) return " ".repeat(4 - s) + i.slice(p + 1);
      if (l3[s] === "~") return i;
    }
    return i.slice(Math.min(a.length, s));
  }).join(`
`);
}
function ut(l3, e, t) {
  let n = l3, r;
  for (; !e.test(n) && (r = t.other.nestedBlockMarker.exec(n)); ) n = n.slice(r[0].length);
  return n;
}
function pt(l3, e, t, n) {
  if (!e.includes("<")) return false;
  for (let r = 0; r < e.length; r++) {
    if (e[r] === "\\") {
      r++;
      continue;
    }
    if (e[r] === "`") {
      let o = n.inline.code.exec(e.slice(r));
      if (o) {
        r += o[0].length - 1;
        continue;
      }
    }
    if (e[r] !== "<") continue;
    let s = l3.slice(t + r), i = n.inline.tag.exec(s) || n.inline.autolink.exec(s);
    if (i) {
      if (i[0].length > e.length - r) return true;
      r += i[0].length - 1;
    }
  }
  return false;
}
var I = class {
  options;
  rules;
  lexer;
  constructor(e) {
    this.options = e || $;
  }
  space(e) {
    let t = this.rules.block.newline.exec(e);
    if (t && t[0].length > 0) return { type: "space", raw: t[0] };
  }
  code(e) {
    if (!this.options.pedantic && this.lexer?.state.lastToken?.type === "def") return;
    let t = this.rules.block.code.exec(e);
    if (t) {
      let n = this.options.pedantic ? t[0] : Ee(t[0]), r = n.replace(this.rules.other.codeRemoveIndent, "");
      return { type: "code", raw: n, codeBlockStyle: "indented", text: r };
    }
  }
  fences(e) {
    let t = this.rules.block.fences.exec(e);
    if (t) {
      let n = t[0], r = fn(n, t[3] || "", this.rules, this.lexer.state.top && !this.lexer.state.inBlockquote);
      t[3] !== void 0 && (r === "" || r.endsWith(`
`)) && (r += `
`);
      let s = t[2];
      if (s) {
        let i = 0, o = s.length;
        for (; i < o && (s[i] === " " || s[i] === "	"); ) i++;
        for (; o > i && (s[o - 1] === " " || s[o - 1] === "	"); ) o--;
        s = s.slice(i, o).replace(this.rules.inline.anyPunctuation, "$1");
      }
      return { type: "code", raw: n, lang: s, text: r };
    }
  }
  heading(e) {
    let t = this.rules.block.heading.exec(e);
    if (t) {
      let n = t[2].trim();
      if (this.rules.other.endingHash.test(n)) {
        let r = B(n, "#");
        (this.options.pedantic || !r || this.rules.other.endingSpaceTabChar.test(r)) && (n = r.trim());
      }
      return { type: "heading", raw: B(t[0], `
`), depth: t[1].length, text: n, tokens: this.lexer.inline(n) };
    }
  }
  hr(e) {
    let t = this.rules.block.hr.exec(e);
    if (t) return { type: "hr", raw: B(t[0], `
`) };
  }
  blockquote(e) {
    let t = this.rules.block.blockquote.exec(e);
    if (t) {
      let n = B(t[0], `
`).split(`
`), r = "", s = "", i = [];
      for (; n.length > 0; ) {
        let o = false, a = [], p;
        for (p = 0; p < n.length; p++) if (this.rules.other.blockquoteStart.test(n[p])) a.push(n[p]), o = true;
        else if (!o) a.push(n[p]);
        else break;
        n = n.slice(p);
        let u = a.join(`
`), k = (this.lexer.state.top && !this.lexer.state.inBlockquote && u.includes("	") ? at(a) : u).replace(this.rules.other.blockquoteMarkerWhitespace, (R, _, b) => b.startsWith(" ") ? _ + " " + b.slice(1) : _ + ne(b, _.length)).replace(this.rules.other.blockquoteSetextReplace, `
    $1`).replace(this.rules.other.blockquoteSetextReplace2, "");
        r = r ? `${r}
${u}` : u, s = s ? `${s}
${k}` : k;
        let g = this.lexer.state.top, c = this.lexer.state.inBlockquote, O = this.lexer.state.lastToken;
        if (this.lexer.state.top = true, this.lexer.state.inBlockquote = true, this.lexer.blockTokens(k, i, true), this.lexer.state.top = g, this.lexer.state.inBlockquote = c, n.length === 0) break;
        let m = i.length - 1;
        for (; !this.options.pedantic && m >= 0 && i[m].type === "space"; ) m--;
        let w = i[m], f = i.slice(m + 1).map((R) => R.raw).join("");
        if (w?.type === "code" || w?.type === "heading" || w?.type === "hr" || w?.type === "html" || w?.type === "table") break;
        if (w?.type === "blockquote") {
          let R = w, _ = n.join(`
`), b = R.raw + f + `
` + _.replace(this.rules.other.blockquoteSetextReplace2, "");
          this.lexer.state.inBlockquote = true, this.lexer.state.lastToken = i[m - 1];
          let L = this.blockquote(b);
          this.lexer.state.inBlockquote = c, this.lexer.state.lastToken = O, i.splice(m, i.length - m, L);
          let A = b.substring(L.raw.length).replace(/^\n/, ""), E = A ? A.split(`
`).length : 0, Z = E ? n.slice(0, -E) : n;
          if (Z.length > 0 && (r = `${r}
${Z.join(`
`)}`), s = s.substring(0, s.length - f.length - R.text.length) + L.text, n = n.slice(Z.length), n.length > 0 && this.rules.other.blockquoteStart.test(n[0])) continue;
          break;
        } else if (w?.type === "list") {
          let R = w, _ = R.raw + f + `
` + n.join(`
`);
          this.lexer.state.inBlockquote = true, this.lexer.state.lastToken = i[m - 1];
          let b = this.list(_);
          this.lexer.state.top = g, this.lexer.state.inBlockquote = c, this.lexer.state.lastToken = O, i.splice(m, i.length - m, b);
          let L = R.raw.length + f.length, A = b.raw.length > L ? _.slice(L + 1, b.raw.length).split(`
`).length : 0;
          if (A > 0) {
            let E = n.slice(0, A).join(`
`);
            r = `${r}
${E}`, s = `${s}
${E}`;
          }
          if (n = n.slice(A), n.length > 0 && !this.rules.other.blockquoteStart.test(n[0])) break;
          continue;
        }
      }
      return { type: "blockquote", raw: r, tokens: i, text: s };
    }
  }
  list(e) {
    let t = this.rules.block.list.exec(e);
    if (t) {
      if (!this.options.pedantic && this.lexer.state.lastToken?.type === "text" && !this.rules.other.listInterruptsParagraph.test(e)) return;
      let n = e, r = () => n.length - e.length, s = t[1].trim(), i = s.length > 1, o = { type: "list", raw: "", ordered: i, start: i ? +s.slice(0, -1) : "", loose: false, items: [] };
      s = i ? `\\d{1,9}\\${s.slice(-1)}` : `\\${s}`, this.options.pedantic && (s = i ? s : "[*+-]");
      let a = this.rules.other.listItemRegex(s), p = false;
      for (; e; ) {
        let g = false, c = "";
        if (!(t = a.exec(e)) || this.rules.block.hr.test(e)) break;
        let O = r();
        e = e.substring(t[0].length);
        let m = t[2].split(`
`, 1)[0], w = t[1].length, f = this.options.pedantic ? ne(m, w) : m.replace(this.rules.other.leadingSpaceTab, (A) => ne(A, w)), R = e.split(`
`, 1)[0], _ = !f.trim(), b = 0;
        if (this.options.pedantic ? (b = 2, c = f.trimStart()) : _ ? b = w + 1 : (b = f.search(this.rules.other.nonSpaceChar), b = b > 4 ? 1 : b, c = f.slice(b), f = c, b += w), _ && this.rules.other.blankLine.test(R) && (e = e.substring(R.length + 1), g = true), !g) {
          let A = this.rules.other.nextBulletRegex(b), E = this.rules.other.hrRegex(b), Z = this.rules.other.fencesBeginRegex(b), G = this.options.pedantic ? this.rules.other.pedanticHeadingBeginRegex(b) : this.rules.other.headingBeginRegex(b), re = this.rules.other.htmlBeginRegex(b), pe = this.rules.other.blockquoteBeginRegex(b), ce = false, N = this.options.pedantic ? -2 : -1, De = 0, he = 0;
          for (; e; ) {
            let qe = e.split(`
`, 1)[0], q;
            if (R = qe, this.options.pedantic ? (R = R.replace(this.rules.other.listReplaceNesting, "  "), q = R) : q = R.replace(this.rules.other.leadingSpaceTab, (H) => ne(H)), Z.test(R) || G.test(R) || re.test(R) || pe.test(R) || A.test(R) || E.test(R)) break;
            if (q.search(this.rules.other.nonSpaceChar) >= b || !R.trim()) c += `
` + q.slice(b), ce = false;
            else {
              if (_) break;
              if (N > -2 && he <= c.length) {
                for (let C of c.slice(he).split(`
`)) {
                  let K = C.search(this.rules.other.nonSpaceChar);
                  if (N >= 0 && K >= 0 && (K >= N + 4 || !this.rules.other.listTextInterrupt.test(C.slice(K)))) continue;
                  N = -1;
                  let v = C.includes("	") ? C : ut(C, E, this.rules), se = v.search(this.rules.other.nonSpaceChar);
                  if (se < 0 || se > 3) continue;
                  let Re = v.slice(se);
                  if (!this.rules.other.listTextInterrupt.test(Re)) N = C.length - Re.length, De = v === C ? N + 4 : 0;
                  else if ("`~<".includes(Re[0])) {
                    N = -2;
                    break;
                  }
                }
                he = c.length + 1;
              }
              let H = f;
              if (!this.options.pedantic && !c.includes(`
`) && !f.includes("	") && (H = ut(f, E, this.rules), !H.trim())) break;
              let me = H.replace(this.rules.other.tabCharGlobal, "    ").search(this.rules.other.nonSpaceChar) >= 4;
              if (me && N < 0 || Z.test(H) || G.test(H) || re.test(H) || E.test(H)) break;
              if (!this.options.pedantic && !ce) {
                let C = f.replace(this.rules.other.nestedContainerMarkers, "");
                if (this.rules.block.fences.test(C) || this.rules.block.heading.test(C) || this.rules.block.hr.test(C)) break;
              }
              let He = !this.options.pedantic && this.rules.other.listSetextUnderline.test(R) && (me || !R.includes("	") && this.rules.block.lheading.test(`${f}
${R}`)) ? " ".repeat(me ? De : 4) + R.trimStart() : R, be = !this.options.pedantic && !ce && q.startsWith("    ") ? this.rules.block.list.exec(f) : null;
              if (be?.[2]) {
                let C = be[1].length, K = be[2].replace(this.rules.other.leadingSpaceTab, (se) => ne(se, C)), v = K.search(this.rules.other.nonSpaceChar);
                v > 0 && v <= 4 && !this.rules.other.nestedBlockMarker.test(K.slice(v)) && q.search(this.rules.other.nonSpaceChar) >= C + v && this.rules.other.listInterruptsParagraph.test(q.slice(C + v)) && (He = `    ${q}`);
              }
              c += `
` + He, he = c.length + 1, ce = true;
            }
            _ = !R.trim(), e = e.substring(qe.length + 1), f = q.slice(b);
          }
        }
        let L = n.slice(O, r());
        o.loose || (p ? o.loose = true : this.rules.other.doubleBlankLine.test(L) && (p = true)), o.items.push({ type: "list_item", raw: L, task: !!this.options.gfm && this.rules.other.listIsTask.test(c), loose: false, text: c, tokens: [] });
      }
      let u = o.items.at(-1);
      if (u) u.raw = u.raw.trimEnd(), u.text = u.text.trimEnd();
      else return;
      o.raw = n.slice(0, r()).trimEnd();
      let d = [], k = this.lexer.state.top;
      for (let g of o.items) if (this.lexer.state.top = false, d.push(this.lexer.inlineQueue.length), g.tokens = this.lexer.blockTokens(g.text, []), !o.loose) {
        let c = g.tokens.filter((m) => m.type === "space"), O = c.length > 0 && c.some((m) => this.rules.other.anyLine.test(m.raw));
        o.loose = O;
      }
      this.lexer.state.top = k;
      for (let g = 0; g < o.items.length; g++) {
        let c = o.items[g], O = c.tokens[0];
        if (c.task && (O?.type === "text" || O?.type === "paragraph")) {
          c.text = c.text.replace(this.rules.other.listReplaceTask, ""), O.raw = O.raw.replace(this.rules.other.listReplaceTask, ""), O.text = O.text.replace(this.rules.other.listReplaceTask, "");
          let m = this.lexer.inlineQueue;
          for (let f = d[g]; f < m.length; f++) if (m[f].tokens === O.tokens) {
            m[f].src = m[f].src.replace(this.rules.other.listReplaceTask, "");
            break;
          }
          let w = this.rules.other.listTaskCheckbox.exec(c.raw);
          if (w) {
            let f = { type: "checkbox", raw: w[0] + " ", checked: w[0] !== "[ ]" };
            c.checked = f.checked, o.loose ? c.tokens[0] && ["paragraph", "text"].includes(c.tokens[0].type) && "tokens" in c.tokens[0] && c.tokens[0].tokens ? (c.tokens[0].raw = f.raw + c.tokens[0].raw, c.tokens[0].text = f.raw + c.tokens[0].text, c.tokens[0].tokens.unshift(f)) : c.tokens.unshift({ type: "paragraph", raw: f.raw, text: f.raw, tokens: [f] }) : c.tokens.unshift(f);
          }
        } else c.task && (c.task = false);
      }
      if (o.loose) for (let g of o.items) {
        g.loose = true;
        for (let c of g.tokens) c.type === "text" && (c.type = "paragraph");
      }
      return o;
    }
  }
  html(e) {
    let t = this.rules.block.html.exec(e);
    if (t) {
      let n = this.lexer.state.lastToken?.type;
      if (!this.options.pedantic && (n === "paragraph" || n === "text") && !this.rules.other.htmlBeginRegex(4).test(e)) return;
      let r = Ee(t[0]);
      return { type: "html", block: true, raw: r, pre: t[1] === "pre" || t[1] === "script" || t[1] === "style", text: r };
    }
  }
  def(e) {
    let t = this.rules.block.def.exec(e);
    if (t) {
      if (!this.rules.other.startAngleBracket.test(t[2]) && ze(t[2], "()") !== -1) return;
      let n = te(t[1], this.options.pedantic), r = t[2] ? t[2].replace(this.rules.other.hrefBrackets, "$1").replace(this.rules.inline.anyPunctuation, "$1") : "", s = t[3] ? t[3].substring(1, t[3].length - 1).replace(this.rules.inline.anyPunctuation, "$1") : t[3];
      return { type: "def", tag: n, raw: B(t[0], `
`), href: r, title: s };
    }
  }
  table(e) {
    let t, n;
    if (this.options.gfm && !this.options.pedantic) {
      let o = this.rules.other.tableHeader.exec(e);
      if (!o || !this.rules.other.tableDelimiter.test(o[2]) || (t = ke(o[1]), n = o[2].replace(this.rules.other.tableAlignChars, "").split("|"), t.length !== n.length)) return;
    }
    let r = this.rules.block.table.exec(e);
    if (!r || !this.rules.other.tableDelimiter.test(r[2])) return;
    t ??= ke(r[1]), n ??= r[2].replace(this.rules.other.tableAlignChars, "").split("|");
    let s = this.rules.other.tableContent.test(r[3] ?? "") ? r[3].replace(this.rules.other.tableRowBlankLine, "").split(`
`) : [], i = { type: "table", raw: B(r[0], `
`), header: [], align: [], rows: [] };
    if (t.length === n.length) {
      for (let o of n) this.rules.other.tableAlignRight.test(o) ? i.align.push("right") : this.rules.other.tableAlignCenter.test(o) ? i.align.push("center") : this.rules.other.tableAlignLeft.test(o) ? i.align.push("left") : i.align.push(null);
      for (let o = 0; o < t.length; o++) i.header.push({ text: t[o], tokens: this.lexer.inline(t[o]), header: true, align: i.align[o] });
      for (let o of s) i.rows.push(ke(o, i.header.length).map((a, p) => ({ text: a, tokens: this.lexer.inline(a), header: false, align: i.align[p] })));
      return i;
    }
  }
  lheading(e) {
    let n = (!this.options.pedantic && this.lexer?.state.lastToken?.type === "def" ? this.rules.block.lheadingAfterDef : this.rules.block.lheading).exec(e);
    if (n) {
      let r = n[1].trim();
      return { type: "heading", raw: B(n[0], `
`), depth: n[2].charAt(0) === "=" ? 1 : 2, text: r, tokens: this.lexer.inline(r) };
    }
  }
  paragraph(e) {
    let t = this.rules.block.paragraph.exec(e);
    if (t) {
      let n = t[1].charAt(t[1].length - 1) === `
` ? t[1].slice(0, -1) : t[1];
      return { type: "paragraph", raw: t[0], text: n, tokens: this.lexer.inline(n) };
    }
  }
  text(e) {
    let t = this.rules.block.text.exec(e);
    if (t) {
      let n = t[0], r = t[0], s = this.rules.other.textIndentedContinuation.exec(e.slice(n.length));
      return s && (n += s[0], r += s[0].replace(this.rules.other.codeRemoveIndent, "")), { type: "text", raw: n, text: r, tokens: this.lexer.inline(r) };
    }
  }
  escape(e) {
    if (e.charCodeAt(0) !== 92) return;
    let t = this.rules.inline.escape.exec(e);
    if (t) return { type: "escape", raw: t[0], text: t[1] };
  }
  tag(e) {
    if (e.charCodeAt(0) !== 60) return;
    let t = this.rules.inline.tag.exec(e);
    if (t) return !this.lexer.state.inLink && this.rules.other.startATag.test(t[0]) ? this.lexer.state.inLink = true : this.lexer.state.inLink && this.rules.other.endATag.test(t[0]) && (this.lexer.state.inLink = false), !this.lexer.state.inRawBlock && this.rules.other.startPreScriptTag.test(t[0]) ? this.lexer.state.inRawBlock = true : this.lexer.state.inRawBlock && this.rules.other.endPreScriptTag.test(t[0]) && (this.lexer.state.inRawBlock = false), { type: "html", raw: t[0], inLink: this.lexer.state.inLink, inRawBlock: this.lexer.state.inRawBlock, block: false, text: t[0] };
  }
  link(e) {
    if (this.lexer.state.linkParenPossible === false) return;
    let t = e.charCodeAt(0);
    if (t !== 91 && t !== 33) return;
    let n = this.rules.inline.link.exec(e);
    if (n) {
      let r = n[0].charAt(0) === "!" ? 2 : 1;
      if (!this.options.pedantic && pt(e, n[1], r, this.rules)) return;
      let s = n[2].trim();
      if (!this.options.pedantic && this.rules.other.startAngleBracket.test(s)) {
        if (!this.rules.other.endAngleBracket.test(s)) return;
        let p = B(s.slice(0, -1), "\\");
        if ((s.length - p.length) % 2 === 0) return;
      } else {
        let p = ze(n[2], "()");
        if (p === -2) return;
        if (p > -1) {
          let d = (n[0].indexOf("!") === 0 ? 5 : 4) + n[1].length + p;
          n[2] = n[2].substring(0, p), n[0] = n[0].substring(0, d).trim(), n[3] = "";
        }
      }
      let i = B(n[0].slice(0, -1), "\\");
      if ((n[0].length - i.length) % 2 === 0) return;
      let o = n[2], a = "";
      if (this.options.pedantic) {
        let p = this.rules.other.pedanticHrefTitle.exec(o);
        p && (o = p[1], a = p[3]);
      } else a = n[3] ? n[3].slice(1, -1) : "";
      return this.options.pedantic && (o = o.trim()), this.rules.other.startAngleBracket.test(o) && (this.options.pedantic && !this.rules.other.endAngleBracket.test(s) ? o = o.slice(1) : o = o.slice(1, -1)), lt(n, { href: o && o.replace(this.rules.inline.anyPunctuation, "$1"), title: a && a.replace(this.rules.inline.anyPunctuation, "$1") }, n[0], this.lexer, this.rules);
    }
  }
  reflink(e, t) {
    let n = e.charCodeAt(0);
    if (n !== 91 && n !== 33) return;
    let r;
    if ((r = this.rules.inline.reflink.exec(e)) || (r = this.rules.inline.nolink.exec(e))) {
      let s = r[0].charAt(0) === "!" ? 2 : 1;
      if (!this.options.pedantic && pt(e, r[1], s, this.rules)) return;
      let i = t[te(r[2] || r[1], this.options.pedantic)];
      if (!i) {
        let o = r[0].charAt(0);
        return { type: "text", raw: o, text: o };
      }
      return lt(r, i, r[0], this.lexer, this.rules);
    }
  }
  emStrong(e, t, n = "") {
    let r = this.rules.inline.emStrongLDelim.exec(e);
    if (!r || !r[1] && !r[2] && !r[3] && !r[4]) return;
    let s = r[0][0], i = n === s, o = t.length - e.length, a = o;
    for (; !this.options.pedantic && a > 0 && t[a - 1] === s; ) a--;
    let p = [...t.slice(Math.max(0, a - 2), a)].at(-1) ?? "", u = p === "*" || p === "_" || !!this.rules.inline.punctuation.exec(p);
    a < o && (n = p);
    let d = a < o ? u : n === "*" || n === "_" || !!this.rules.inline.punctuation.exec(n);
    if (r[4] && n.match(this.rules.other.unicodeAlphaNumeric)) return;
    let k = r[1] || r[3] || "";
    if (!k || !n || d) {
      let g = [...r[0]].length - 1, c, O, m = g, w = 0, f = o - a + g, R = !this.options.pedantic && !!p.trim() && (!!k || s === "*" && !u);
      if (s !== "*" && s !== "_") return;
      let _ = s === "*" ? this.rules.inline.emStrongRDelimAst : this.rules.inline.emStrongRDelimUnd, b = fe(this, t, s), L = t.length - e.length + g;
      if (b < L) return;
      t = t.slice(-1 * e.length + g);
      let A = b - L;
      for (_.lastIndex = 0; (r = _.exec(t)) !== null && !(r.index > A); ) {
        if (c = r[1] || r[2] || r[3] || r[4] || r[5] || r[6], !c) continue;
        O = [...c].length;
        let E = O > m - g;
        if (r[3] || r[4]) {
          m += O;
          continue;
        } else if ((r[5] || r[6] || R && E) && f % 3 && !((f + O) % 3)) {
          if (i && (r[5] || r[6])) break;
          w += O;
          continue;
        }
        if (m -= O, m > 0) continue;
        O = Math.min(O, O + m + w);
        let Z = [...r[0]][0].length, G = e.slice(0, g + r.index + Z + O);
        if (Math.min(g, O) % 2) {
          let pe = G.slice(1, -1);
          return { type: "em", raw: G, text: pe, tokens: this.lexer.inlineTokens(pe) };
        }
        let re = G.slice(2, -2);
        return { type: "strong", raw: G, text: re, tokens: this.lexer.inlineTokens(re) };
      }
    }
  }
  codespan(e) {
    if (e.charCodeAt(0) !== 96) return;
    let t = this.rules.inline.code.exec(e);
    if (t) {
      let n = t[2].replace(this.rules.other.newLineCharGlobal, " "), r = this.rules.other.nonSpaceChar.test(n), s = this.rules.other.startingSpaceChar.test(n) && this.rules.other.endingSpaceChar.test(n);
      return r && s && (n = n.substring(1, n.length - 1)), { type: "codespan", raw: t[0], text: n };
    }
  }
  br(e) {
    let t = e.charCodeAt(0);
    if (t !== 32 && t !== 92 && t !== 10) return;
    let n = this.rules.inline.br.exec(e);
    if (n) return { type: "br", raw: n[0] };
  }
  del(e, t, n = "") {
    if (e.charCodeAt(0) !== 126) return;
    let r = this.rules.inline.delLDelim.exec(e);
    if (!r) return;
    if (!(r[1] || "") || !n || this.rules.inline.punctuation.exec(n)) {
      let i = [...r[0]].length - 1, o, a, p = i, u = this.rules.inline.delRDelim, d = xe(this, t), k = t.length - e.length + i;
      if (d < k) return;
      t = t.slice(-1 * e.length + i);
      let g = d - k;
      for (u.lastIndex = 0; (r = u.exec(t)) !== null && !(r.index > g); ) {
        if (o = r[1] || r[2] || r[3] || r[4] || r[5] || r[6], !o || (a = [...o].length, a !== i)) continue;
        if (r[3] || r[4]) {
          p += a;
          continue;
        }
        if (p -= a, p > 0) continue;
        a = Math.min(a, a + p);
        let c = [...r[0]][0].length, O = e.slice(0, i + r.index + c + a), m = O.slice(i, -i);
        return { type: "del", raw: O, text: m, tokens: this.lexer.inlineTokens(m) };
      }
    }
  }
  autolink(e) {
    if (e.charCodeAt(0) !== 60) return;
    let t = this.rules.inline.autolink.exec(e);
    if (t) {
      let n, r;
      return t[2] === "@" ? (n = t[1], r = "mailto:" + n) : (n = t[1], r = n), { type: "link", raw: t[0], text: n, href: r, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
    }
  }
  url(e) {
    let t;
    if (t = this.rules.inline.url.exec(e)) {
      let n, r;
      if (t[2] === "@") n = t[0], r = "mailto:" + n;
      else {
        let s;
        do
          s = t[0], t[0] = this.rules.inline._backpedal.exec(t[0])?.[0] ?? "";
        while (s !== t[0]);
        n = t[0], t[1] === "www." ? r = "http://" + t[0] : r = t[0];
      }
      return { type: "link", raw: t[0], text: n, href: r, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
    }
  }
  inlineText(e) {
    let t = this.rules.inline.text.exec(e);
    if (t) {
      let n = this.lexer.state.inRawBlock;
      return { type: "text", raw: t[0], text: n ? t[0] : st(t[0]), escaped: n };
    }
  }
};
var y = class l {
  tokens;
  options;
  state;
  inlineQueue;
  tokenizer;
  constructor(e) {
    this.tokens = [], this.tokens.links = /* @__PURE__ */ Object.create(null), this.options = e || $, this.options.tokenizer = this.options.tokenizer || new I(), this.tokenizer = this.options.tokenizer, this.tokenizer.options = this.options, this.tokenizer.lexer = this, this.inlineQueue = [], this.state = { inLink: false, inRawBlock: false, linkEmitted: false, linkParenPossible: true, top: true, inBlockquote: false };
    let t = { other: x, block: le.normal, inline: Y.normal };
    this.options.pedantic ? (t.block = le.pedantic, t.inline = Y.pedantic) : this.options.gfm && (t.block = le.gfm, this.options.breaks ? t.inline = Y.breaks : t.inline = Y.gfm), this.tokenizer.rules = t;
  }
  static get rules() {
    return { block: le, inline: Y };
  }
  static lex(e, t) {
    return new l(t).lex(e);
  }
  static lexInline(e, t) {
    let n = new l(t);
    return e.includes("\r") && (e = e.replace(x.carriageReturn, `
`)), n.inlineTokens(e);
  }
  lex(e) {
    e = e.replace(x.carriageReturn, `
`), this.blockTokens(e, this.tokens);
    for (let t = 0; t < this.inlineQueue.length; t++) {
      let n = this.inlineQueue[t];
      this.state.inRawBlock = false, this.inlineTokens(n.src, n.tokens);
    }
    return this.inlineQueue = [], this.tokens;
  }
  blockTokens(e, t = [], n = false) {
    this.tokenizer.lexer = this;
    let r = this.state.lastToken;
    this.options.pedantic && (e = e.replace(x.tabCharGlobal, "    ").replace(x.spaceLine, ""));
    let s = 1 / 0, i, o = this.options.gfm && !this.options.pedantic && this.tokenizer.paragraph === I.prototype.paragraph;
    for (; e; ) {
      if (e.length < s) s = e.length;
      else {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
      this.state.lastToken = t.at(-1);
      let a;
      if (this.options.extensions?.block?.some((u) => (a = u.call({ lexer: this }, e, t)) ? (e = e.substring(a.raw.length), t.push(a), true) : false)) continue;
      if (a = this.tokenizer.space(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        a.raw.length === 1 && u !== void 0 ? u.raw += `
` : t.push(a);
        continue;
      }
      if (a = this.tokenizer.code(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        u?.type === "paragraph" || u?.type === "text" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.text, this.inlineQueue.at(-1).src = u.text) : t.push(a);
        continue;
      }
      if (a = this.tokenizer.fences(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.heading(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.hr(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.blockquote(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.list(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.html(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.def(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        u?.type === "paragraph" || u?.type === "text" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.raw, this.inlineQueue.at(-1).src = u.text) : (this.tokens.links[a.tag] || (this.tokens.links[a.tag] = { href: a.href, title: a.title }), t.push(a));
        continue;
      }
      if (a = this.tokenizer.table(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.lheading(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      let p = e;
      if (this.options.extensions?.startBlock) {
        let u = 1 / 0, d = e.slice(1), k;
        this.options.extensions.startBlock.forEach((g) => {
          k = g.call({ lexer: this }, d), typeof k == "number" && k >= 0 && (u = Math.min(u, k));
        }), u < 1 / 0 && u >= 0 && (p = e.substring(0, u + 1));
      }
      if (this.state.top && (a = this.tokenizer.paragraph(p))) {
        let u = t.at(-1);
        (n || u === i && o) && u?.type === "paragraph" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = u.text, i = u) : (t.push(a), i = a), n = p.length !== e.length, e = e.substring(a.raw.length);
        continue;
      }
      if (a = this.tokenizer.text(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        u?.type === "text" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = u.text) : t.push(a);
        continue;
      }
      if (e) {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
    }
    return this.state.top = true, this.state.lastToken = r, t;
  }
  inline(e, t = []) {
    return this.inlineQueue.push({ src: e, tokens: t }), t;
  }
  linkInText(e) {
    if (!e.includes("[")) return false;
    let t = this.tokenizer.rules.inline.link;
    for (let n of e.matchAll(this.tokenizer.rules.inline.blockSkip)) if (t.test(n[0]) && e.charAt(n.index - 1) !== "!") return true;
    for (let n of e.matchAll(this.tokenizer.rules.inline.reflinkSearch)) {
      let r = n[0], s = r.lastIndexOf("[");
      if (!(r.charAt(0) === "!" || !Object.hasOwn(this.tokens.links, te(r.slice(s + 1, -1), this.options.pedantic))) && !(s > 1 && this.linkInText(r.slice(1, s - 1)))) return true;
    }
    return false;
  }
  inlineTokens(e, t = []) {
    this.tokenizer.lexer = this;
    let n = this.state.linkParenPossible;
    this.state.linkParenPossible = e.includes(")");
    try {
      return this.#t(e, t);
    } finally {
      this.state.linkParenPossible = n;
    }
  }
  #t(e, t) {
    let n = e.includes("*") || e.includes("_") || e.includes("~"), r = n || this.options.hooks?.emStrongMask || this.tokenizer.emStrong !== I.prototype.emStrong || this.tokenizer.del !== I.prototype.del ? this.#r(e) : e;
    if (!n) return this.#e(e, r, t);
    it(this.tokenizer, r);
    try {
      return this.#e(e, r, t);
    } finally {
      ot(this.tokenizer);
    }
  }
  #e(e, t, n) {
    let r = false, s = "", i = 1 / 0;
    for (; e; ) {
      if (e.length < i) i = e.length;
      else {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
      r || (s = ""), r = false;
      let o;
      if (this.options.extensions?.inline?.some((u) => (o = u.call({ lexer: this }, e, n)) ? (e = e.substring(o.raw.length), n.push(o), true) : false)) continue;
      if (o = this.tokenizer.escape(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.tag(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.link(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.reflink(e, this.tokens.links)) {
        e = e.substring(o.raw.length);
        let u = n.at(-1);
        o.type === "text" && u?.type === "text" ? (u.raw += o.raw, u.text += o.text) : n.push(o);
        continue;
      }
      let a = e[0];
      if (a === "*" || a === "_") {
        let u = t.length - e.length;
        if (fe(this.tokenizer, t, a) <= u) {
          let k = 1;
          for (; k < e.length && e.charCodeAt(k) === a.charCodeAt(0); ) k++;
          let g = e.substring(0, k), c = n.at(-1);
          c?.type === "text" && !!c.escaped === this.state.inRawBlock ? (c.raw += g, c.text += g) : n.push({ type: "text", raw: g, text: g, escaped: this.state.inRawBlock }), e = e.substring(k), s = a, r = true;
          continue;
        }
      } else if (a === "~") {
        let u = t.length - e.length;
        if (xe(this.tokenizer, t) <= u) {
          let k = 1;
          for (; k < e.length && e.charCodeAt(k) === 126; ) k++;
          let g = e.substring(0, k), c = n.at(-1);
          c?.type === "text" && !!c.escaped === this.state.inRawBlock ? (c.raw += g, c.text += g) : n.push({ type: "text", raw: g, text: g, escaped: this.state.inRawBlock }), e = e.substring(k), s = a, r = true;
          continue;
        }
      }
      if (o = this.tokenizer.emStrong(e, t, s)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.codespan(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.br(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.del(e, t, s)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (o = this.tokenizer.autolink(e)) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      if (!this.state.inLink && (o = this.tokenizer.url(e))) {
        e = e.substring(o.raw.length), n.push(o);
        continue;
      }
      let p = e;
      if (this.options.extensions?.startInline) {
        let u = 1 / 0, d = e.slice(1), k;
        this.options.extensions.startInline.forEach((g) => {
          k = g.call({ lexer: this }, d), typeof k == "number" && k >= 0 && (u = Math.min(u, k));
        }), u < 1 / 0 && u >= 0 && (p = e.substring(0, u + 1));
      }
      if (o = this.tokenizer.inlineText(p)) {
        e = e.substring(o.raw.length), o.raw.slice(-1) !== "_" && (s = o.raw.slice(-1)), r = true;
        let u = n.at(-1);
        u?.type === "text" ? (u.raw += o.raw, u.text += o.text) : n.push(o);
        continue;
      }
      if (e) {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
    }
    return n;
  }
  #n(e, t) {
    let { blockSkip: n, tag: r, autolink: s } = this.tokenizer.rules.inline, i = "", o = 0, a;
    for (n.lastIndex = 0; a = n.exec(e); ) {
      let p = a.index + (a[2] ? a[2].length : 0), u = a.index + a[0].length;
      if (e.charAt(p) === "<") {
        let d = t.slice(p), k = r.exec(d) || s.exec(d);
        if (!k) {
          n.lastIndex = p + 1;
          continue;
        }
        u = p + k[0].length, n.lastIndex = u;
      }
      i += e.slice(o, p) + "[" + "a".repeat(u - p - 2) + "]", o = u;
    }
    return i + e.slice(o);
  }
  #r(e) {
    let t = e;
    if (this.tokens.links && e.includes("[")) {
      let n = this.tokenizer.rules.inline.reflinkSearch, r = (s) => {
        let i = s.lastIndexOf("[");
        if (!Object.hasOwn(this.tokens.links, te(s.slice(i + 1, -1), this.options.pedantic))) return s;
        if (i > 1 && s.charAt(0) !== "!") {
          let o = s.slice(1, i - 1);
          if (this.linkInText(o)) return "[" + o.replace(n, r) + "][" + "a".repeat(s.length - i - 2) + "]";
        }
        return "[" + "a".repeat(s.length - 2) + "]";
      };
      t = t.replace(n, r);
    }
    return t = t.replace(this.tokenizer.rules.inline.anyPunctuationOutsideCode, (n, r, s) => s ? "+".repeat(n.length) : r ? r + n.slice(r.length, -r.length).replace(/`/g, "+") + r : n), t = this.#n(t, e), t = this.options.hooks?.emStrongMask?.call({ lexer: this }, t) ?? t, t;
  }
  infiniteLoopError(e) {
    let t = "Infinite loop on byte: " + e;
    if (this.options.silent) console.error(t);
    else throw new Error(t);
  }
};
function Be(l3, e = false) {
  let t;
  for (let n = 0; n < l3.length; n++) {
    let r = l3[n], s = r;
    if (r.type === "codespan" || r.type === "escape" || e && r.type === "text") {
      let i = P(r.text, true);
      i !== r.text && (s = { ...r, text: i });
    } else if (r.type === "link" && r.autolink) {
      let i = P(r.text, true), o = r.tokens, a = o && (o.length === 1 && o[0].type === "text" && o[0].text === r.text ? i !== r.text ? [{ ...o[0], text: i }] : o : Be(o, true));
      (i !== r.text || a !== o) && (s = a !== o ? { ...r, text: i, tokens: a } : { ...r, text: i });
    } else if ("tokens" in r && r.tokens) {
      let i = Be(r.tokens, e);
      i !== r.tokens && (s = { ...r, tokens: i });
    }
    s !== r ? (t || (t = l3.slice(0, n)), t.push(s)) : t && t.push(r);
  }
  return t || l3;
}
var D = class {
  options;
  parser;
  constructor(e) {
    this.options = e || $;
  }
  space(e) {
    return "";
  }
  code({ text: e, lang: t, escaped: n }) {
    let r = (t || "").trim().match(x.notSpaceStart)?.[0], s = e ? e.replace(x.endingNewline, "") + `
` : "";
    return r ? '<pre><code class="language-' + P(r) + '">' + (n ? s : P(s, true)) + `</code></pre>
` : "<pre><code>" + (n ? s : P(s, true)) + `</code></pre>
`;
  }
  blockquote({ tokens: e }) {
    return `<blockquote>
${this.parser.parse(e)}</blockquote>
`;
  }
  html({ text: e }) {
    return e;
  }
  def(e) {
    return "";
  }
  heading({ tokens: e, depth: t }) {
    return `<h${t}>${this.parser.parseInline(e)}</h${t}>
`;
  }
  hr(e) {
    return `<hr>
`;
  }
  list(e) {
    let t = e.ordered, n = e.start, r = "";
    for (let o = 0; o < e.items.length; o++) {
      let a = e.items[o];
      r += this.listitem(a);
    }
    let s = t ? "ol" : "ul", i = t && n !== 1 ? ' start="' + n + '"' : "";
    return "<" + s + i + `>
` + r + "</" + s + `>
`;
  }
  listitem(e) {
    return `<li>${this.parser.parse(e.tokens)}</li>
`;
  }
  checkbox({ checked: e }) {
    return "<input " + (e ? 'checked="" ' : "") + 'disabled="" type="checkbox"> ';
  }
  paragraph({ tokens: e }) {
    return `<p>${this.parser.parseInline(e)}</p>
`;
  }
  table(e) {
    let t = "", n = "";
    for (let s = 0; s < e.header.length; s++) n += this.tablecell(e.header[s]);
    t += this.tablerow({ text: n });
    let r = "";
    for (let s = 0; s < e.rows.length; s++) {
      let i = e.rows[s];
      n = "";
      for (let o = 0; o < i.length; o++) n += this.tablecell(i[o]);
      r += this.tablerow({ text: n });
    }
    return r && (r = `<tbody>${r}</tbody>`), `<table>
<thead>
` + t + `</thead>
` + r + `</table>
`;
  }
  tablerow({ text: e }) {
    return `<tr>
${e}</tr>
`;
  }
  tablecell(e) {
    let t = this.parser.parseInline(e.tokens), n = e.header ? "th" : "td";
    return (e.align ? `<${n} align="${e.align}">` : `<${n}>`) + t + `</${n}>
`;
  }
  strong({ tokens: e }) {
    return `<strong>${this.parser.parseInline(e)}</strong>`;
  }
  em({ tokens: e }) {
    return `<em>${this.parser.parseInline(e)}</em>`;
  }
  codespan({ text: e }) {
    return `<code>${P(e, true)}</code>`;
  }
  br(e) {
    return "<br>";
  }
  del({ tokens: e }) {
    return `<del>${this.parser.parseInline(e)}</del>`;
  }
  link({ href: e, title: t, text: n, tokens: r, autolink: s }) {
    let i = s ? P(n, true) : this.parser.parseInline(r), o = Ae(e);
    if (o === null) return i;
    e = P(o, s);
    let a = '<a href="' + e + '"';
    return t && (a += ' title="' + P(t) + '"'), a += ">" + i + "</a>", a;
  }
  image({ href: e, title: t, text: n, tokens: r }) {
    r && (n = this.parser.parseInline(Be(r), this.parser.textRenderer));
    let s = Ae(e);
    if (s === null) return P(n);
    e = s;
    let i = `<img src="${P(e)}" alt="${P(n)}"`;
    return t && (i += ` title="${P(t)}"`), i += ">", i;
  }
  text(e) {
    return "tokens" in e && e.tokens ? this.parser.parseInline(e.tokens) : "escaped" in e && e.escaped ? e.text : P(e.text);
  }
};
var j = class {
  parser;
  strong({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  em({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  codespan({ text: e }) {
    return e;
  }
  del({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  html({ text: e }) {
    return e;
  }
  text({ text: e }) {
    return e;
  }
  link({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  image({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  br() {
    return `
`;
  }
  checkbox({ raw: e }) {
    return e;
  }
};
var S = class l2 {
  options;
  renderer;
  textRenderer;
  constructor(e) {
    this.options = e || $, this.options.renderer = this.options.renderer || new D(), this.renderer = this.options.renderer, this.renderer.options = this.options, this.renderer.parser = this, this.textRenderer = new j(), this.textRenderer.parser = this;
  }
  static parse(e, t) {
    return new l2(t).parse(e);
  }
  static parseInline(e, t) {
    return new l2(t).parseInline(e);
  }
  parse(e) {
    this.renderer.parser = this;
    let t = "";
    for (let n = 0; n < e.length; n++) {
      let r = e[n], s = this.options.extensions?.renderers;
      if (s && Object.hasOwn(s, r.type) && s[r.type]) {
        let o = r, a = s[o.type].call({ parser: this }, o);
        if (a !== false || !["space", "hr", "heading", "code", "table", "blockquote", "list", "checkbox", "html", "def", "paragraph", "text"].includes(o.type)) {
          t += a === false ? "" : a ?? "";
          continue;
        }
      }
      let i = r;
      switch (i.type) {
        case "space": {
          t += this.renderer.space(i);
          break;
        }
        case "hr": {
          t += this.renderer.hr(i);
          break;
        }
        case "heading": {
          t += this.renderer.heading(i);
          break;
        }
        case "code": {
          t += this.renderer.code(i);
          break;
        }
        case "table": {
          t += this.renderer.table(i);
          break;
        }
        case "blockquote": {
          t += this.renderer.blockquote(i);
          break;
        }
        case "list": {
          t += this.renderer.list(i);
          break;
        }
        case "checkbox": {
          t += this.renderer.checkbox(i);
          break;
        }
        case "html": {
          t += this.renderer.html(i);
          break;
        }
        case "def": {
          t += this.renderer.def(i);
          break;
        }
        case "paragraph": {
          t += this.renderer.paragraph(i);
          break;
        }
        case "text": {
          t += this.renderer.text(i);
          break;
        }
        default: {
          let o = 'Token with "' + i.type + '" type was not found.';
          if (this.options.silent) return console.error(o), "";
          throw new Error(o);
        }
      }
    }
    return t;
  }
  parseInline(e, t = this.renderer) {
    t.parser = this;
    let n = "";
    for (let r = 0; r < e.length; r++) {
      let s = e[r], i = this.options.extensions?.renderers;
      if (i && Object.hasOwn(i, s.type) && i[s.type]) {
        let a = i[s.type].call({ parser: this }, s);
        if (a !== false || !["escape", "html", "link", "image", "checkbox", "strong", "em", "codespan", "br", "del", "text"].includes(s.type)) {
          n += a === false ? "" : a ?? "";
          continue;
        }
      }
      let o = s;
      switch (o.type) {
        case "escape": {
          n += t.text(o);
          break;
        }
        case "html": {
          n += t.html(o);
          break;
        }
        case "link": {
          n += t.link(o);
          break;
        }
        case "image": {
          n += t.image(o);
          break;
        }
        case "checkbox": {
          n += t.checkbox(o);
          break;
        }
        case "strong": {
          n += t.strong(o);
          break;
        }
        case "em": {
          n += t.em(o);
          break;
        }
        case "codespan": {
          n += t.codespan(o);
          break;
        }
        case "br": {
          n += t.br(o);
          break;
        }
        case "del": {
          n += t.del(o);
          break;
        }
        case "text": {
          n += t.text(o);
          break;
        }
        default: {
          let a = 'Token with "' + o.type + '" type was not found.';
          if (this.options.silent) return console.error(a), "";
          throw new Error(a);
        }
      }
    }
    return n;
  }
};
var z = class {
  options;
  block;
  constructor(e) {
    this.options = e || $;
  }
  static passThroughHooks = /* @__PURE__ */ new Set(["preprocess", "postprocess", "processAllTokens", "emStrongMask"]);
  static passThroughHooksRespectAsync = /* @__PURE__ */ new Set(["preprocess", "postprocess", "processAllTokens"]);
  preprocess(e) {
    return e;
  }
  postprocess(e) {
    return e;
  }
  processAllTokens(e) {
    return e;
  }
  emStrongMask(e) {
    return e;
  }
  provideLexer(e = this.block) {
    return e ? y.lex : y.lexInline;
  }
  provideParser(e = this.block) {
    return e ? S.parse : S.parseInline;
  }
};
function F(l3, e) {
  if (Array.isArray(e)) for (let t = 0; t < e.length; t++) l3.push(e[t]);
  else l3.push(e);
}
var ue = class {
  defaults = X();
  options = this.setOptions;
  parse = this.parseMarkdown(true);
  parseInline = this.parseMarkdown(false);
  Parser = S;
  Renderer = D;
  TextRenderer = j;
  Lexer = y;
  Tokenizer = I;
  Hooks = z;
  constructor(...e) {
    this.use(...e);
  }
  walkTokens(e, t) {
    let n = [];
    for (let r of e) switch (F(n, t.call(this, r)), r.type) {
      case "table": {
        let s = r;
        for (let i of s.header) F(n, this.walkTokens(i.tokens, t));
        for (let i of s.rows) for (let o of i) F(n, this.walkTokens(o.tokens, t));
        break;
      }
      case "list": {
        let s = r;
        F(n, this.walkTokens(s.items, t));
        break;
      }
      default: {
        let s = r;
        this.defaults.extensions?.childTokens?.[s.type] ? this.defaults.extensions.childTokens[s.type].forEach((i) => {
          if (s[i]) {
            let o = s[i].flat(1 / 0);
            F(n, this.walkTokens(o, t));
          }
        }) : s.tokens && F(n, this.walkTokens(s.tokens, t));
      }
    }
    return n;
  }
  use(...e) {
    let t = this.defaults.extensions || { renderers: /* @__PURE__ */ Object.create(null), childTokens: /* @__PURE__ */ Object.create(null) };
    return e.forEach((n) => {
      let r = { ...n };
      if (r.async = this.defaults.async || r.async || false, n.extensions && (n.extensions.forEach((s) => {
        if (!s.name) throw new Error("extension name required");
        if ("renderer" in s && s.renderer) {
          let i = s.renderer, o = t.renderers[s.name];
          o ? t.renderers[s.name] = function(...a) {
            let p = i.apply(this, a);
            return p === false && (p = o.apply(this, a)), p;
          } : t.renderers[s.name] = i;
        }
        if ("tokenizer" in s && s.tokenizer) {
          if (!s.level || s.level !== "block" && s.level !== "inline") throw new Error("extension level must be 'block' or 'inline'");
          let i = t[s.level];
          i ? i.unshift(s.tokenizer) : t[s.level] = [s.tokenizer], s.start && (s.level === "block" ? t.startBlock ? t.startBlock.push(s.start) : t.startBlock = [s.start] : s.level === "inline" && (t.startInline ? t.startInline.push(s.start) : t.startInline = [s.start]));
        }
        "childTokens" in s && s.childTokens && (t.childTokens[s.name] = s.childTokens);
      }), r.extensions = t), n.renderer) {
        let s = this.defaults.renderer || new D(this.defaults);
        for (let i in n.renderer) {
          if (!(i in s)) throw new Error(`renderer '${i}' does not exist`);
          if (["options", "parser"].includes(i)) continue;
          let o = i, a = n.renderer[o];
          if (a === void 0) continue;
          let p = s[o];
          s[o] = (...u) => {
            let d = a.apply(s, u);
            return d === false && (d = p.apply(s, u)), d === false ? "" : d ?? "";
          };
        }
        r.renderer = s;
      }
      if (n.tokenizer) {
        let s = this.defaults.tokenizer || new I(this.defaults);
        for (let i in n.tokenizer) {
          if (!(i in s)) throw new Error(`tokenizer '${i}' does not exist`);
          if (["options", "rules", "lexer"].includes(i)) continue;
          let o = i, a = n.tokenizer[o];
          if (a === void 0) continue;
          let p = s[o];
          s[o] = (...u) => {
            let d = a.apply(s, u);
            return d === false && (d = p.apply(s, u)), d;
          };
        }
        r.tokenizer = s;
      }
      if (n.hooks) {
        let s = this.defaults.hooks || new z();
        for (let i in n.hooks) {
          if (!(i in s)) throw new Error(`hook '${i}' does not exist`);
          if (["options", "block"].includes(i)) continue;
          let o = i, a = n.hooks[o];
          if (a === void 0) continue;
          let p = s[o];
          if (z.passThroughHooks.has(i)) {
            let u = z.passThroughHooksRespectAsync.has(i);
            s[o] = function(d) {
              let k = (this && typeof this == "object" ? "options" in this && this.options ? this : "lexer" in this ? this.lexer?.options?.hooks : void 0 : void 0) ?? s;
              if (u && k.options.async) return (async () => {
                let c = await a.call(k, d);
                return p.call(k, c);
              })();
              let g = a.call(k, d);
              return p.call(k, g);
            };
          } else s[o] = function(...u) {
            let d = this && typeof this == "object" && this.options ? this : s;
            if (d.options.async) return (async () => {
              let g = await a.apply(d, u);
              return g === false && (g = await p.apply(d, u)), g;
            })();
            let k = a.apply(d, u);
            return k === false && (k = p.apply(d, u)), k;
          };
        }
        r.hooks = s;
      }
      if (n.walkTokens) {
        let s = this.defaults.walkTokens, i = n.walkTokens;
        r.walkTokens = function(o) {
          let a = [];
          return F(a, i.call(this, o)), s && F(a, s.call(this, o)), a;
        };
      }
      this.defaults = { ...this.defaults, ...r };
    }), this;
  }
  setOptions(e) {
    return this.defaults = { ...this.defaults, ...e }, this;
  }
  lexer(e, t) {
    return y.lex(e, t ?? this.defaults);
  }
  parser(e, t) {
    return S.parse(e, t ?? this.defaults);
  }
  parseMarkdown(e) {
    return (n, r) => {
      let s = { ...r }, i = { ...this.defaults, ...s }, o = this.onError(!!i.silent, !!i.async);
      if (this.defaults.async === true && s.async === false) return o(new Error("marked(): The async option was set to true by an extension. Remove async: false from the parse options object to return a Promise."));
      if (typeof n > "u" || n === null) return o(new Error("marked(): input parameter is undefined or null"));
      if (typeof n != "string") return o(new Error("marked(): input parameter is of type " + Object.prototype.toString.call(n) + ", string expected"));
      if (i.hooks && ((i.async || i.hooks !== this.defaults.hooks) && Object.getPrototypeOf(i.hooks) === z.prototype && (i.hooks = Object.assign(Object.create(z.prototype), i.hooks)), i.hooks.options = i, i.hooks.block = e), i.async) return (async () => {
        let a = i.hooks ? await i.hooks.preprocess(n) : n, u = await (i.hooks ? await i.hooks.provideLexer(e) : e ? y.lex : y.lexInline)(a, i), d = i.hooks ? await i.hooks.processAllTokens(u) : u;
        i.walkTokens && await Promise.all(this.walkTokens(d, i.walkTokens));
        let g = await (i.hooks ? await i.hooks.provideParser(e) : e ? S.parse : S.parseInline)(d, i);
        return i.hooks ? await i.hooks.postprocess(g) : g;
      })().catch(o);
      try {
        i.hooks && (n = i.hooks.preprocess(n));
        let p = (i.hooks ? i.hooks.provideLexer(e) : e ? y.lex : y.lexInline)(n, i);
        i.hooks && (p = i.hooks.processAllTokens(p)), i.walkTokens && this.walkTokens(p, i.walkTokens);
        let d = (i.hooks ? i.hooks.provideParser(e) : e ? S.parse : S.parseInline)(p, i);
        return i.hooks && (d = i.hooks.postprocess(d)), d;
      } catch (a) {
        return o(a);
      }
    };
  }
  onError(e, t) {
    return (n) => {
      let r = n instanceof Error ? n : new Error(String(n)), s = r.message + `
Please report this to https://github.com/markedjs/marked.`;
      if (e) {
        let i = "<p>An error occurred:</p><pre>" + P(s, true) + "</pre>";
        return t ? Promise.resolve(i) : i;
      }
      try {
        r.message = s;
      } catch {
      }
      if (t) return Promise.reject(r);
      throw r;
    };
  }
};
var U = new ue();
function T(l3, e) {
  return U.parse(l3, e);
}
function xn(l3, e) {
  return U.parseInline(l3, e);
}
T.options = T.setOptions = function(l3) {
  return U.setOptions(l3), T.defaults = U.defaults, Oe(T.defaults), T;
};
T.getDefaults = X;
T.defaults = $;
function mn(...l3) {
  return U.use(...l3), T.defaults = U.defaults, Oe(T.defaults), T;
}
T.use = mn;
T.walkTokens = function(l3, e) {
  return U.walkTokens(l3, e);
};
T.parseInline = xn;
T.Parser = S;
T.parser = S.parse;
T.Renderer = D;
T.TextRenderer = j;
T.Lexer = y;
T.lexer = y.lex;
T.Tokenizer = I;
T.Hooks = z;
T.parse = T;
var lr = T.options;
var ur = T.setOptions;
var pr = T.walkTokens;
var cr = T.parseInline;
var dr = S.parse;
var gr = y.lex;

// src/markdown.ts
var isComment = (raw) => /^\s*<!--[\s\S]*-->\s*$/.test(raw);
function inline(tokens2, image) {
  return (tokens2 ?? []).map((token) => {
    switch (token.type) {
      case "text":
        return token.tokens ? inline(token.tokens, image) : escapeHtml(decodeEntities(token.text));
      case "escape":
        return escapeHtml(token.text);
      case "strong":
      case "em":
      case "del":
        return `<${token.type}>${inline(token.tokens, image)}</${token.type}>`;
      case "codespan":
        return `<code>${escapeHtml(token.text)}</code>`;
      case "br":
        return "<br>";
      case "checkbox":
        return token.checked ? "&#9745; " : "&#9744; ";
      case "image":
        return image(token.href, decodeEntities(token.text));
      case "link": {
        const url = safeUrl(token.href);
        const body = inline(token.tokens, image);
        return url === void 0 ? body : `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${body}</a>`;
      }
      case "html":
        if (isComment(token.raw)) return "";
        return /^<br\s*\/?>$/i.test(token.raw.trim()) ? "<br>" : escapeHtml(token.raw);
      default:
        return block(token, image);
    }
  }).join("");
}
function table(token, image) {
  const cell = (tag, item) => `<${tag}${item.align ? ` class="${item.align === "right" ? "right" : item.align === "center" ? "center" : "left"}"` : ""}>${inline(item.tokens, image)}</${tag}>`;
  const head = token.header.map((item) => cell("th", item)).join("");
  const rows = token.rows.map((row) => `<tr>${row.map((item) => cell("td", item)).join("")}</tr>`).join("\n");
  return `<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}
function block(token, image) {
  switch (token.type) {
    case "space":
    case "def":
      return "";
    case "hr":
      return "<hr>";
    case "heading":
      return `<h${token.depth}>${inline(token.tokens, image)}</h${token.depth}>`;
    case "paragraph":
      return `<p>${inline(token.tokens, image)}</p>`;
    case "text":
      return token.tokens ? inline(token.tokens, image) : escapeHtml(decodeEntities(token.text));
    case "code":
      return `<pre><code>${escapeHtml(token.text)}</code></pre>`;
    case "blockquote":
      return `<blockquote>${blocks(token.tokens ?? [], image)}</blockquote>`;
    case "table":
      return table(token, image);
    case "list": {
      const list = token;
      const tag = list.ordered ? "ol" : "ul";
      const start = list.ordered && Number(list.start) !== 1 ? ` start="${Number(list.start) || 0}"` : "";
      return `<${tag}${start}>${list.items.map((item) => `<li>${inline(item.tokens, image)}</li>`).join("\n")}</${tag}>`;
    }
    case "html":
      return isComment(token.raw) ? "" : `<p>${escapeHtml(token.raw.trim())}</p>`;
    default:
      return escapeHtml(token.raw);
  }
}
function blocks(tokens2, image) {
  return tokens2.map((token) => block(token, image)).filter(Boolean).join("\n");
}
var parseMarkdown = (text) => T.lexer(text, { gfm: true });
function walk(tokens2, visit) {
  T.walkTokens(tokens2, visit);
}

// src/themes.ts
var COLORS = ["background", "text", "muted", "accent", "surface"];
var SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
var SERIF = 'Charter, "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "DejaVu Serif", serif';
var THEMES = {
  ink: {
    about: "Dark blue-black with a warm amber accent. For talks in a dim room.",
    colors: { background: "#10141f", text: "#f3f1ea", muted: "#a9b0c0", accent: "#f2b34c", surface: "#1c2233" },
    heading: SANS,
    body: SANS
  },
  paper: {
    about: "Warm white with serif headings and a brick red accent. For reading and for print.",
    colors: { background: "#fbf8f1", text: "#231f1a", muted: "#665d51", accent: "#a63a22", surface: "#f0eadc" },
    heading: SERIF,
    body: SANS
  },
  studio: {
    about: "Clean white with a strong blue accent. For product and status updates.",
    colors: { background: "#ffffff", text: "#12161c", muted: "#55606e", accent: "#1d4fd8", surface: "#eef2f8" },
    heading: SANS,
    body: SANS
  },
  contrast: {
    about: "Black and white with yellow. For weak projectors and large rooms.",
    colors: { background: "#000000", text: "#ffffff", muted: "#d6d6d6", accent: "#ffd60a", surface: "#1f1f1f" },
    heading: SANS,
    body: SANS
  }
};
var DEFAULT_THEME = "ink";
var channels = (hex) => {
  const long = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&") : hex;
  return [1, 3, 5].map((at2) => Number.parseInt(long.slice(at2, at2 + 2), 16) / 255);
};
function luminance(hex) {
  const [r = 0, g = 0, b = 0] = channels(hex).map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x2, y2) => y2 - x2);
  return (light + 0.05) / (dark + 0.05);
}
var readableOn = (color) => contrast("#ffffff", color) >= contrast("#111111", color) ? "#ffffff" : "#111111";
var TEXT_PAIRS = [
  ["text", "background"],
  ["muted", "background"],
  ["accent", "background"],
  ["text", "surface"],
  ["accent", "surface"]
];
function resolveTheme(meta, override, file = "deck.md") {
  const name = override ?? meta.get("theme") ?? DEFAULT_THEME;
  const base = Object.hasOwn(THEMES, name) ? THEMES[name] : void 0;
  if (!base) throw new DeckError(`${file}: unknown theme "${name}". Use one of: ${Object.keys(THEMES).join(", ")}`);
  const colors = { ...base.colors };
  for (const key of COLORS) {
    const value = meta.get(key);
    if (value === void 0) continue;
    if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) throw new DeckError(`${file}: ${key} must be a hex colour like "#1d4fd8", not "${value}"`);
    colors[key] = value;
  }
  return { name, theme: { ...base, colors } };
}

// src/lint.ts
var LIMITS = { words: 70, shortWords: 40, bullets: 6, codeLines: 12, codeWidth: 80, narrowCodeWidth: 36, rows: 7, columns: 6 };
var KEYS = /* @__PURE__ */ new Set(["title", "theme", "lang", ...COLORS]);
var SHORT_LAYOUTS = /* @__PURE__ */ new Set(["title", "section", "quote", "big-number"]);
function countWords(text) {
  const dense = text.match(/[぀-ヿ㐀-鿿가-힯]/g)?.length ?? 0;
  const spaced = text.replace(/[぀-ヿ㐀-鿿가-힯]/g, " ").match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’.,-]*/gu)?.length ?? 0;
  return spaced + Math.ceil(dense / 2);
}
function lintSlide(slide, folder, add) {
  const parts = [parseMarkdown(slide.markdown), ...slide.right === void 0 ? [] : [parseMarkdown(slide.right)]];
  const narrow = slide.layout === "two-col" || slide.layout.startsWith("image-");
  let words = 0;
  let headings = 0;
  let images = 0;
  let content = false;
  for (const part of parts) {
    let bullets = 0;
    walk(part, (token) => {
      if (token.type !== "space" && token.type !== "def" && !token.raw.trim().startsWith("<!--")) content = true;
      if (token.type === "text" && !("tokens" in token && token.tokens)) words += countWords(token.text);
      if (token.type === "codespan") words += countWords(token.text);
      if (token.type === "heading") headings += 1;
      if (token.type === "list_item") bullets += 1;
      if (token.type === "html" && !/^\s*(<!--|<br\s*\/?>)/i.test(token.raw)) add("html", `raw HTML is shown as text, not as HTML: ${token.raw.trim().slice(0, 40)}`);
      if (token.type === "link" && safeUrl(token.href) === void 0) add("link", `the link to "${token.href.slice(0, 40)}" is removed. Use http, https, mailto or tel`);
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
        const width = Math.max(...lines.map((line) => line.length));
        const limit2 = narrow ? LIMITS.narrowCodeWidth : LIMITS.codeWidth;
        if (lines.length > LIMITS.codeLines) add("crowded", `${lines.length} lines of code, the limit is ${LIMITS.codeLines}. Show only the lines you talk about`);
        if (width > limit2) add("crowded", `a code line has ${width} characters, the limit here is ${limit2}`);
      }
      if (token.type === "table") {
        const table2 = token;
        if (table2.rows.length > LIMITS.rows) add("crowded", `a table with ${table2.rows.length} rows, the limit is ${LIMITS.rows}`);
        if (table2.header.length > LIMITS.columns) add("crowded", `a table with ${table2.header.length} columns, the limit is ${LIMITS.columns}`);
      }
    });
    if (bullets > LIMITS.bullets) add("crowded", `${bullets} bullets${parts.length > 1 ? " in one column" : ""}, the limit is ${LIMITS.bullets}. Split the slide`);
  }
  const limit = SHORT_LAYOUTS.has(slide.layout) ? LIMITS.shortWords : LIMITS.words;
  if (words > limit) add("crowded", `${words} words, the limit for ${slide.layout} is ${limit}. Split the slide or move detail to Note:`);
  if (!content) add("empty", "the slide has no visible content");
  else if (headings === 0 && slide.layout !== "quote") add("missing-title", "the slide has no heading. Start it with ## and a short title");
  if (slide.layout === "two-col" && slide.right === void 0) add("layout", "two-col needs a <!-- column --> line between the columns");
  if (slide.layout !== "two-col" && slide.right !== void 0) add("layout", `<!-- column --> works with two-col, not with ${slide.layout}`);
  if (slide.layout.startsWith("image-") && images === 0) add("layout", `${slide.layout} needs an image`);
}
function lintDeck(deck, folder, themeName, file = "deck.md") {
  const findings = [];
  const top = (rule, message, line = 1) => void findings.push({ rule, line, message });
  if (!deck.meta.get("title")) top("missing-title", 'the deck has no title. Add "title: ..." between --- lines at the top');
  for (const key of deck.meta.keys()) if (!KEYS.has(key)) top("unknown-key", `"${key}" is not a known setting. Use ${[...KEYS].join(", ")}`);
  if (deck.openFence !== void 0) top("open-fence", "this code fence is never closed, so the rest of the deck is code", deck.openFence);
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

// src/pdf.ts
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync as readFileSync2, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, posix, win32 } from "node:path";
import { pathToFileURL } from "node:url";
var COMMANDS = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "microsoft-edge-stable"];
var MAC_APPS = ["Google Chrome", "Microsoft Edge", "Chromium"];
var WINDOWS_APPS = ["Google\\Chrome\\Application\\chrome.exe", "Microsoft\\Edge\\Application\\msedge.exe"];
function findBrowser(env = process.env, platform = process.platform, exists = existsSync) {
  if (env.CHROME_PATH) return exists(env.CHROME_PATH) ? env.CHROME_PATH : void 0;
  let places;
  if (platform === "win32") {
    const roots = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter((root) => root !== void 0);
    places = WINDOWS_APPS.flatMap((app) => roots.map((root) => win32.join(root, app)));
  } else if (platform === "darwin") {
    places = MAC_APPS.map((app) => `/Applications/${app}.app/Contents/MacOS/${app}`);
  } else {
    const folders = (env.PATH ?? "").split(delimiter).filter(Boolean);
    places = COMMANDS.flatMap((name) => folders.map((folder) => posix.join(folder, name)));
  }
  return places.find((path) => exists(path));
}
function printPdf(browser, htmlPath, pdfPath) {
  const profile = mkdtempSync(join(tmpdir(), "agent-slides-"));
  const part = `${pdfPath}.part.pdf`;
  try {
    execFileSync(browser, [
      "--headless",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      `--user-data-dir=${profile}`,
      "--no-pdf-header-footer",
      `--print-to-pdf=${part}`,
      pathToFileURL(htmlPath).href
    ], { timeout: 9e4, stdio: "ignore" });
    if (!existsSync(part) || readFileSync2(part).subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("the browser wrote no PDF");
    renameSync(part, pdfPath);
  } finally {
    rmSync(part, { force: true });
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

// src/preview.ts
import { createServer } from "node:http";
function startPreview(page, port) {
  const server = createServer((request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store", "x-content-type-options": "nosniff" });
      response.end(request.method === "HEAD" ? void 0 : body);
    };
    const { port: own } = server.address();
    if (![`127.0.0.1:${own}`, `localhost:${own}`].includes(request.headers.host ?? "")) return send(403, "text/plain", "wrong host\n");
    if (request.method !== "GET" && request.method !== "HEAD") return send(405, "text/plain", "only GET\n");
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/") return send(404, "text/plain", "not found\n");
    try {
      send(200, "text/html", page(url.searchParams.get("theme") ?? void 0));
    } catch (error) {
      send(500, "text/plain", `${error instanceof Error ? error.message : error}

Fix the deck and reload this page.
`);
    }
  });
  return new Promise((resolve3, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve3({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

// src/render.ts
import { createHash } from "node:crypto";

// src/assets.ts
var CSS = String.raw`
:root { --u: min(100vw / 1920, 100vh / 1080); }
@supports (height: 100dvh) { :root { --u: min(100vw / 1920, 100dvh / 1080); } }
* { box-sizing: border-box; margin: 0; }
html { background: var(--background); color: var(--text); font-family: var(--body); -webkit-text-size-adjust: 100%; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.slide { --fit: 1; position: relative; display: flex; flex-direction: column; width: calc(1920 * var(--u)); min-height: calc(1080 * var(--u)); padding: calc(112 * var(--u)) calc(130 * var(--u)) calc(110 * var(--u)); margin: 0 auto; background: var(--background); font-size: calc(46 * var(--u) * var(--fit)); line-height: 1.42; }
.slide::after { content: attr(data-n); position: absolute; right: calc(56 * var(--u)); bottom: calc(40 * var(--u)); font-size: calc(24 * var(--u)); color: var(--muted); }
.body { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: .75em; overflow-wrap: break-word; }
.body > * { max-width: 100%; }
h1, h2, h3, h4, h5, h6 { font-family: var(--heading); line-height: 1.12; letter-spacing: -.015em; text-wrap: balance; }
h1 { font-size: 2em; } h2 { font-size: 1.75em; margin-bottom: .3em; } h3 { font-size: 1.15em; } h4, h5, h6 { font-size: 1em; }
p { max-width: 36em; }
ul, ol { padding-left: 1.15em; display: grid; gap: .6em; max-width: 36em; }
li > ul, li > ol { margin-top: .4em; font-size: .9em; gap: .3em; }
li::marker { color: var(--accent); font-weight: 700; }
a { color: var(--accent); text-underline-offset: .15em; }
a:focus-visible, button:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
code, pre { font-family: ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace; }
code { background: var(--surface); padding: .08em .3em; border-radius: .25em; font-size: .88em; overflow-wrap: anywhere; }
pre { width: 100%; background: var(--surface); padding: 1em 1.2em; border-radius: .5em; font-size: .7em; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
pre code { background: none; padding: 0; font-size: 1em; }
table { border-collapse: collapse; font-size: .8em; font-variant-numeric: tabular-nums; }
th, td { text-align: left; vertical-align: top; padding: .5em 1.4em .5em 0; border-bottom: calc(1.5 * var(--u)) solid color-mix(in srgb, var(--text) 18%, transparent); }
th { color: var(--muted); font-weight: 600; border-bottom-color: var(--accent); }
.right { text-align: right; } .center { text-align: center; }
blockquote { border-left: .14em solid var(--accent); padding-left: .9em; color: var(--muted); }
hr { width: 100%; border: 0; border-top: calc(2 * var(--u)) solid var(--surface); }
img { max-width: 100%; max-height: 15em; object-fit: contain; border-radius: .2em; }
.title .body, .section .body, .quote .body, .big-number .body, .image-left .body, .image-right .body { justify-content: center; }
.title .body::before { content: ""; width: 2.6em; height: .22em; background: var(--accent); margin-bottom: .6em; }
.title h1 { font-size: 2.8em; max-width: 13em; } .title p { font-size: 1.15em; color: var(--muted); }
.slide.section { background: var(--accent); color: var(--on-accent); }
.section h1, .section h2 { font-size: 2.6em; } .section.slide::after, .section a, .section li::marker { color: inherit; } .section code { background: none; }
.quote blockquote { border: 0; padding: 0; color: var(--text); font-family: var(--heading); font-size: 1.6em; line-height: 1.3; text-wrap: balance; }
.quote .body::before { content: "\201C"; font: 700 5em/.8 Georgia, serif; color: var(--accent); height: .5em; }
.quote .body > p { color: var(--muted); }
.big-number h1, .big-number h2 { font-size: 6.5em; line-height: 1; margin: 0; color: var(--accent); font-variant-numeric: tabular-nums; } .big-number p { font-size: 1.25em; max-width: 28em; }
.cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 2.2em; width: 100%; }
.cols > div { display: flex; flex-direction: column; align-items: flex-start; gap: .75em; min-width: 0; }
.half { position: absolute; top: 0; bottom: 0; width: 46%; padding: calc(50 * var(--u)); background: var(--surface); display: grid; place-items: center; }
.half img { width: 100%; height: 100%; max-height: calc(980 * var(--u)); }
.image-left .half { left: 0; } .image-right .half { right: 0; }
.image-left .body { margin-left: 48%; } .image-right .body { margin-right: 48%; } .image-right.slide::after { right: auto; left: calc(130 * var(--u)); }
.controls, .progress { display: none; }
@media screen {
  .js, .js body { height: 100%; overflow: hidden; }
  .js .slide { position: fixed; left: calc((100vw - 1920 * var(--u)) / 2); top: calc((100vh - 1080 * var(--u)) / 2); height: calc(1080 * var(--u)); margin: 0; visibility: hidden; overflow: hidden; }
  .js .slide.current { visibility: visible; }
  .js .slide::after { content: none; }
  .js .progress { display: block; position: fixed; left: 0; bottom: 0; height: 4px; width: 100%; background: var(--accent); transform-origin: left; }
  .js .controls { display: flex; align-items: center; gap: 4px; position: fixed; right: 14px; bottom: 14px; padding: 2px; border-radius: 8px; background: var(--surface); color: var(--text); font-size: 14px; font-variant-numeric: tabular-nums; }
  .controls button { width: 34px; height: 34px; border: 0; border-radius: 6px; background: none; color: inherit; font: 600 18px/1 var(--body); cursor: pointer; }
  .controls button:hover { background: var(--background); }
  .notes:not([hidden]) { position: fixed; left: 0; right: 0; bottom: 0; max-height: 40vh; overflow: auto; padding: 18px 150px 18px 22px; background: var(--surface); color: var(--text); border-top: 3px solid var(--accent); font-size: 18px; line-height: 1.5; }
}
@media screen and (prefers-reduced-motion: no-preference) {
  .js.moved .slide.current .body { animation: enter .28s ease-out; }
  .js .progress { transition: transform .28s ease-out; }
  @keyframes enter { from { opacity: 0; transform: translateY(12px); } }
}
@page { size: 1920px 1080px; margin: 0; }
@media print {
  :root { --u: 1px; }
  .slide { height: 1080px; overflow: hidden; break-after: page; break-inside: avoid; }
  .slide:last-of-type { break-after: auto; }
}
`.trim();
var SCRIPT = String.raw`
(() => {
  const slides = [...document.querySelectorAll(".slide")];
  const notes = [...document.querySelectorAll(".notes")];
  const status = document.querySelector(".status");
  const progress = document.querySelector(".progress");
  let current = 0;
  let showNotes = false;

  const clamp = (n) => Math.min(slides.length - 1, Math.max(0, n));
  const fromHash = () => {
    const match = /^#(\d{1,5})$/.exec(location.hash);
    return match ? clamp(Number(match[1]) - 1) : 0;
  };
  const show = (n, writeHash = true) => {
    if (clamp(n) !== current) document.documentElement.classList.add("moved");
    current = clamp(n);
    slides.forEach((slide, i) => slide.classList.toggle("current", i === current));
    notes.forEach((note, i) => { note.hidden = !(showNotes && i === current); });
    status.textContent = current + 1 + " / " + slides.length;
    progress.style.transform = "scaleX(" + (current + 1) / slides.length + ")";
    if (writeHash) try { history.replaceState(null, "", "#" + (current + 1)); } catch { /* a sandboxed frame has no history */ }
  };
  // A crowded slide gets smaller text instead of cut text.
  const fit = () => {
    for (const slide of slides) {
      const body = slide.querySelector(".body");
      const tooBig = () => body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1;
      let size = 100;
      slide.style.setProperty("--fit", "1");
      while (size > 50 && tooBig()) slide.style.setProperty("--fit", String((size -= 4) / 100));
    }
  };
  const keys = {
    ArrowRight: 1, ArrowDown: 1, PageDown: 1, " ": 1,
    ArrowLeft: -1, ArrowUp: -1, PageUp: -1, Backspace: -1,
  };
  addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === " " && event.target.closest?.("a, button")) return;
    if (event.key in keys) show(current + (event.key === " " && event.shiftKey ? -1 : keys[event.key]));
    else if (event.key === "Home") show(0);
    else if (event.key === "End") show(slides.length - 1);
    else if (event.key === "n" || event.key === "N") { showNotes = !showNotes; show(current); }
    else if (event.key === "f" || event.key === "F") document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    else return;
    event.preventDefault();
  });
  let start = null;
  addEventListener("touchstart", (event) => {
    const zoomed = (window.visualViewport?.scale ?? 1) > 1.05;
    start = event.touches.length === 1 && !zoomed ? event.touches[0] : null;
  }, { passive: true });
  addEventListener("touchend", (event) => {
    if (!start) return;
    const x = event.changedTouches[0].clientX - start.clientX;
    const y = event.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(x) > 50 && Math.abs(x) > 1.5 * Math.abs(y)) show(current + (x < 0 ? 1 : -1));
  }, { passive: true });
  document.querySelector(".prev").addEventListener("click", () => show(current - 1));
  document.querySelector(".next").addEventListener("click", () => show(current + 1));
  addEventListener("hashchange", () => show(fromHash(), false));
  addEventListener("load", fit);
  addEventListener("resize", () => requestAnimationFrame(fit));
  document.documentElement.classList.add("js");
  current = fromHash();
  show(current, location.hash !== "");
})();
`.trim();

// src/render.ts
var GENERATOR = '<meta name="generator" content="agent-slides">';
var hash = (text) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
function tokens(theme) {
  const colors = COLORS.map((name) => `--${name}: ${theme.colors[name]};`).join(" ");
  return `:root { ${colors} --on-accent: ${readableOn(theme.colors.accent)}; --heading: ${theme.heading}; --body: ${theme.body}; }`;
}
function takeImage(list) {
  for (const token of list) {
    if (token.type !== "paragraph" || !token.tokens) continue;
    const at2 = token.tokens.findIndex((item) => item.type === "image");
    if (at2 < 0) continue;
    const [image] = token.tokens.splice(at2, 1);
    if (token.tokens.every((item) => item.raw.trim() === "")) list.splice(list.indexOf(token), 1);
    return image;
  }
  return void 0;
}
function slideHtml(slide, index, count, image) {
  const list = parseMarkdown(slide.markdown);
  let figure = "";
  let body;
  if (slide.right !== void 0) {
    const first = list.findIndex((token) => token.type !== "heading" && token.type !== "space");
    const split = first < 0 ? list.length : first;
    const columns = [list.slice(split), parseMarkdown(slide.right)].map((part) => `<div>${blocks(part, image)}</div>`);
    body = `${blocks(list.slice(0, split), image)}
<div class="cols">${columns.join("\n")}</div>`;
  } else {
    if (slide.layout === "image-left" || slide.layout === "image-right") {
      const token = takeImage(list);
      if (token?.type === "image") figure = `<div class="half">${image(token.href, decodeEntities(token.text))}</div>
`;
    }
    body = blocks(list, image);
  }
  const label = `Slide ${index + 1} of ${count}`;
  return `<section class="slide ${slide.layout}" data-n="${index + 1}" aria-roledescription="slide" aria-label="${label}">
${figure}<div class="body">
${body}
</div>
</section>`;
}
function renderDeck(deck, folder, themeName, file = "deck.md") {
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
  const style = `${tokens(theme)}
${CSS}`;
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

// src/starter.ts
var starter = (title, theme) => `---
title: ${title}
theme: ${theme}
---
# ${title}
One sentence that says why this talk matters

Note: Say hello. Text after "Note:" is only for you. Press N to see it.

---
## One idea per slide
- Write the point as the title
- Keep bullets short
- Put the detail in the notes

---
<!-- layout: two-col -->
## Two columns
**Before**
- What hurts today

<!-- column -->
**After**
- What gets better

---
<!-- layout: big-number -->
## 3
things people should remember

---
<!-- layout: quote -->
> A quote needs a name and a source.

Name, where it is from

---
<!-- layout: section -->
## Next steps
Who does what, and by when
`;

// src/cli.ts
var VERSION = "0.1.0";
var HELP = `agent-slides ${VERSION}: Markdown to one self-contained HTML slide deck

  agent-slides init [deck.md] [--title TEXT] [--theme NAME]   write a starter deck
  agent-slides lint deck.md [--json]                          find crowded slides, missing alt text, weak contrast
  agent-slides build deck.md [--out FILE] [--pdf]             write deck.html, and deck.pdf with --pdf
  agent-slides preview deck.md [--port 4173]                  serve the deck on 127.0.0.1, reload to see changes
  agent-slides themes                                         list the themes

  --theme NAME   use another theme than the one in the deck (lint, build, preview)
  --force        replace a file that agent-slides did not write (init, build)

Exit codes: 0 fine, 1 lint findings, 2 wrong use or unreadable input, 3 the HTML is written but the PDF is not`;
var show = (path) => {
  const short = relative2(process.cwd(), path);
  return short === "" || short.startsWith("..") ? path : short;
};
var withExtension = (path, extension) => path.slice(0, path.length - extname2(path).length) + extension;
function load(path) {
  if (!path) throw new DeckError("which deck? For example: agent-slides build deck.md");
  const full = resolve2(path);
  let source;
  try {
    source = readFileSync3(full, "utf8");
  } catch (error) {
    throw new DeckError(`can't read ${path}: ${error.code ?? error}`);
  }
  return { path: full, name: path, deck: parseDeck(source, path) };
}
function write(path, content, mayReplace) {
  if (existsSync2(path) && !mayReplace) throw new DeckError(`${show(path)} exists and agent-slides did not write it. Use --force to replace it`);
  try {
    writeFileSync(path, content);
  } catch (error) {
    throw new DeckError(`can't write ${show(path)}: ${error.code ?? error}`);
  }
}
async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: "string" },
      theme: { type: "string" },
      title: { type: "string" },
      port: { type: "string" },
      pdf: { type: "boolean" },
      json: { type: "boolean" },
      force: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" }
    }
  });
  const [command, file, extra] = positionals;
  if (values.version) return console.log(VERSION), 0;
  if (values.help || command === "help") return console.log(HELP), 0;
  if (extra) throw new DeckError(`unexpected argument "${extra}"`);
  switch (command) {
    case "init": {
      const path = resolve2(file ?? "deck.md");
      const { name } = resolveTheme(/* @__PURE__ */ new Map(), values.theme ?? DEFAULT_THEME, "--theme");
      write(path, starter((values.title ?? "My talk").replace(/\s+/g, " ").trim(), name), values.force === true);
      console.log(`Wrote ${show(path)}. Next: agent-slides lint ${show(path)}`);
      return 0;
    }
    case "lint": {
      const { path, name, deck } = load(file);
      const findings = lintDeck(deck, dirname(path), values.theme, name);
      if (values.json) console.log(JSON.stringify(findings, null, 2));
      else {
        for (const item of findings) console.log(`${name}:${item.line}: ${item.slide ? `slide ${item.slide}: ` : ""}${item.rule}: ${item.message}`);
        console.log(`${findings.length} ${findings.length === 1 ? "finding" : "findings"} in ${deck.slides.length} slides`);
      }
      return findings.length > 0 ? 1 : 0;
    }
    case "build": {
      const { path, name, deck } = load(file);
      const out = resolve2(values.out ?? withExtension(path, ".html"));
      if (out === path) throw new DeckError("--out is the deck itself. Choose another file");
      const html = renderDeck(deck, dirname(path), values.theme, name);
      const ours = existsSync2(out) && statSync(out).isFile() && readFileSync3(out, "utf8").slice(0, 2e3).includes(GENERATOR);
      write(out, html, values.force === true || ours);
      console.log(`Wrote ${show(out)}: ${deck.slides.length} slides, ${Math.ceil(html.length / 1024)} KB`);
      const findings = lintDeck(deck, dirname(path), values.theme, name).length;
      if (findings > 0) console.error(`${findings} lint ${findings === 1 ? "finding" : "findings"}. See: agent-slides lint ${name}`);
      if (!values.pdf) return 0;
      const pdf = withExtension(out, ".pdf");
      const browser = findBrowser();
      const manual = `Open ${show(out)} in a browser and choose Print, then Save as PDF. The page size and margins are already set.`;
      if (!browser) {
        console.error(`No PDF: ${process.env.CHROME_PATH ? `CHROME_PATH points to ${process.env.CHROME_PATH}, which does not exist` : "found no Chrome, Chromium or Edge"}.
${manual}
Or set CHROME_PATH to the browser's program file.`);
        return 3;
      }
      try {
        printPdf(browser, out, pdf);
      } catch (error) {
        console.error(`No PDF: ${browser} failed (${error instanceof Error ? error.message.split("\n")[0] : error}).
${manual}`);
        return 3;
      }
      console.log(`Wrote ${show(pdf)}`);
      return 0;
    }
    case "preview": {
      const port = Number(values.port ?? 4173);
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw new DeckError(`--port must be a number from 0 to 65535, not "${values.port}"`);
      const { path, name } = load(file);
      const page = (theme) => renderDeck(load(path).deck, dirname(path), theme ?? values.theme, name);
      page();
      const { server, url } = await startPreview(page, port).catch((error) => {
        throw new DeckError(`can't listen on port ${port} (${error.code ?? error}). Try --port 0`);
      });
      console.log(`${url} shows ${name}. Reload after a change. Try ${url}?theme=paper. Stop with Ctrl+C`);
      for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => {
        server.close();
        server.closeAllConnections();
      });
      await new Promise((done) => server.once("close", done));
      return 0;
    }
    case "themes":
      for (const [name, theme] of Object.entries(THEMES)) console.log(`${name.padEnd(9)} ${theme.about}`);
      return 0;
    default:
      throw new DeckError(command ? `unknown command "${command}". See: agent-slides --help` : HELP);
  }
}
try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  const usage = error instanceof DeckError || String(error.code).startsWith("ERR_PARSE_ARGS");
  console.error(usage ? error.message : error);
  process.exitCode = 2;
}
