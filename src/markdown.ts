// Markdown to HTML. marked only parses; this file writes every tag, so raw HTML never gets through.
import { marked, type Token, type Tokens } from "marked";
import { decodeEntities, escapeHtml, safeUrl } from "./html.ts";

/** Turns an image into HTML. The caller decides where images may come from. */
export type ImageHook = (src: string, alt: string) => string;

const isComment = (raw: string): boolean => /^\s*<!--[\s\S]*-->\s*$/.test(raw);

function inline(tokens: Token[] | undefined, image: ImageHook): string {
  return (tokens ?? []).map((token) => {
    switch (token.type) {
      case "text": return token.tokens ? inline(token.tokens, image) : escapeHtml(decodeEntities(token.text));
      case "escape": return escapeHtml(token.text);
      case "strong": case "em": case "del": return `<${token.type}>${inline(token.tokens, image)}</${token.type}>`;
      case "codespan": return `<code>${escapeHtml(token.text)}</code>`;
      case "br": return "<br>";
      case "checkbox": return token.checked ? "&#9745; " : "&#9744; ";
      case "image": return image(token.href, decodeEntities(token.text));
      case "link": {
        const url = safeUrl(token.href);
        const body = inline(token.tokens, image);
        return url === undefined ? body : `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${body}</a>`;
      }
      case "html":
        if (isComment(token.raw)) return "";
        return /^<br\s*\/?>$/i.test(token.raw.trim()) ? "<br>" : escapeHtml(token.raw);
      default: return block(token, image);
    }
  }).join("");
}

function table(token: Tokens.Table, image: ImageHook): string {
  const cell = (tag: string, item: Tokens.TableCell): string =>
    `<${tag}${item.align ? ` class="${item.align === "right" ? "right" : item.align === "center" ? "center" : "left"}"` : ""}>${inline(item.tokens, image)}</${tag}>`;
  const head = token.header.map((item) => cell("th", item)).join("");
  const rows = token.rows.map((row) => `<tr>${row.map((item) => cell("td", item)).join("")}</tr>`).join("\n");
  return `<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function block(token: Token, image: ImageHook): string {
  switch (token.type) {
    case "space": case "def": return "";
    case "hr": return "<hr>";
    case "heading": return `<h${token.depth}>${inline(token.tokens, image)}</h${token.depth}>`;
    case "paragraph": return `<p>${inline(token.tokens, image)}</p>`;
    case "text": return token.tokens ? inline(token.tokens, image) : escapeHtml(decodeEntities(token.text));
    case "code": return `<pre><code>${escapeHtml(token.text)}</code></pre>`;
    case "blockquote": return `<blockquote>${blocks(token.tokens ?? [], image)}</blockquote>`;
    case "table": return table(token as Tokens.Table, image);
    case "list": {
      const list = token as Tokens.List;
      const tag = list.ordered ? "ol" : "ul";
      const start = list.ordered && Number(list.start) !== 1 ? ` start="${Number(list.start) || 0}"` : "";
      return `<${tag}${start}>${list.items.map((item) => `<li>${inline(item.tokens, image)}</li>`).join("\n")}</${tag}>`;
    }
    case "html": return isComment(token.raw) ? "" : `<p>${escapeHtml(token.raw.trim())}</p>`;
    default: return escapeHtml(token.raw);
  }
}

/** Renders block tokens. */
export function blocks(tokens: Token[], image: ImageHook): string {
  return tokens.map((token) => block(token, image)).filter(Boolean).join("\n");
}

export const parseMarkdown = (text: string): Token[] => marked.lexer(text, { gfm: true });

/** Calls `visit` for every token, also the nested ones. */
export function walk(tokens: Token[], visit: (token: Token) => void): void {
  marked.walkTokens(tokens, visit);
}
