#!/usr/bin/env node
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { lintDeck } from "./lint.ts";
import { type Deck, DeckError, parseDeck } from "./parse.ts";
import { findBrowser, printPdf } from "./pdf.ts";
import { startPreview } from "./preview.ts";
import { GENERATOR, renderDeck } from "./render.ts";
import { starter } from "./starter.ts";
import { DEFAULT_THEME, resolveTheme, THEMES } from "./themes.ts";

const VERSION = "0.1.0";
const HELP = `agent-slides ${VERSION}: Markdown to one self-contained HTML slide deck

  agent-slides init [deck.md] [--title TEXT] [--theme NAME]   write a starter deck
  agent-slides lint deck.md [--json]                          find crowded slides, missing alt text, weak contrast
  agent-slides build deck.md [--out FILE] [--pdf]             write deck.html, and deck.pdf with --pdf
  agent-slides preview deck.md [--port 4173]                  serve the deck on 127.0.0.1, reload to see changes
  agent-slides themes                                         list the themes

  --theme NAME   use another theme than the one in the deck (lint, build, preview)
  --force        replace a file that agent-slides did not write (init, build)

Exit codes: 0 fine, 1 lint findings, 2 wrong use or unreadable input, 3 the HTML is written but the PDF is not`;

const show = (path: string): string => {
  const short = relative(process.cwd(), path);
  return short === "" || short.startsWith("..") ? path : short;
};
const withExtension = (path: string, extension: string): string => path.slice(0, path.length - extname(path).length) + extension;

function load(path: string | undefined): { path: string; name: string; deck: Deck } {
  if (!path) throw new DeckError("which deck? For example: agent-slides build deck.md");
  const full = resolve(path);
  let source: string;
  try {
    source = readFileSync(full, "utf8");
  } catch (error) {
    throw new DeckError(`can't read ${path}: ${(error as NodeJS.ErrnoException).code ?? error}`);
  }
  return { path: full, name: path, deck: parseDeck(source, path) };
}

function write(path: string, content: string, mayReplace: boolean): void {
  if (existsSync(path) && !mayReplace) throw new DeckError(`${show(path)} exists and agent-slides did not write it. Use --force to replace it`);
  try {
    writeFileSync(path, content);
  } catch (error) {
    throw new DeckError(`can't write ${show(path)}: ${(error as NodeJS.ErrnoException).code ?? error}`);
  }
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true,
    options: {
      out: { type: "string" }, theme: { type: "string" }, title: { type: "string" }, port: { type: "string" },
      pdf: { type: "boolean" }, json: { type: "boolean" }, force: { type: "boolean" },
      help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
    },
  });
  const [command, file, extra] = positionals;
  if (values.version) return console.log(VERSION), 0;
  if (values.help || command === "help") return console.log(HELP), 0;
  if (extra) throw new DeckError(`unexpected argument "${extra}"`);

  switch (command) {
    case "init": {
      const path = resolve(file ?? "deck.md");
      const { name } = resolveTheme(new Map(), values.theme ?? DEFAULT_THEME, "--theme");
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
      const out = resolve(values.out ?? withExtension(path, ".html"));
      if (out === path) throw new DeckError("--out is the deck itself. Choose another file");
      const html = renderDeck(deck, dirname(path), values.theme, name);
      const ours = existsSync(out) && statSync(out).isFile() && readFileSync(out, "utf8").slice(0, 2000).includes(GENERATOR);
      write(out, html, values.force === true || ours);
      console.log(`Wrote ${show(out)}: ${deck.slides.length} slides, ${Math.ceil(html.length / 1024)} KB`);
      const findings = lintDeck(deck, dirname(path), values.theme, name).length;
      if (findings > 0) console.error(`${findings} lint ${findings === 1 ? "finding" : "findings"}. See: agent-slides lint ${name}`);
      if (!values.pdf) return 0;
      const pdf = withExtension(out, ".pdf");
      const browser = findBrowser();
      const manual = `Open ${show(out)} in a browser and choose Print, then Save as PDF. The page size and margins are already set.`;
      if (!browser) {
        console.error(`No PDF: ${process.env.CHROME_PATH ? `CHROME_PATH points to ${process.env.CHROME_PATH}, which does not exist` : "found no Chrome, Chromium or Edge"}.\n${manual}\nOr set CHROME_PATH to the browser's program file.`);
        return 3;
      }
      try {
        printPdf(browser, out, pdf);
      } catch (error) {
        console.error(`No PDF: ${browser} failed (${error instanceof Error ? error.message.split("\n")[0] : error}).\n${manual}`);
        return 3;
      }
      console.log(`Wrote ${show(pdf)}`);
      return 0;
    }
    case "preview": {
      const port = Number(values.port ?? 4173);
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw new DeckError(`--port must be a number from 0 to 65535, not "${values.port}"`);
      const { path, name } = load(file);
      const page = (theme?: string): string => renderDeck(load(path).deck, dirname(path), theme ?? values.theme, name);
      page();
      const { server, url } = await startPreview(page, port).catch((error) => {
        throw new DeckError(`can't listen on port ${port} (${error.code ?? error}). Try --port 0`);
      });
      console.log(`${url} shows ${name}. Reload after a change. Try ${url}?theme=paper. Stop with Ctrl+C`);
      for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => { server.close(); server.closeAllConnections(); });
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
  const usage = error instanceof DeckError || String((error as NodeJS.ErrnoException).code).startsWith("ERR_PARSE_ARGS");
  console.error(usage ? (error as Error).message : error);
  process.exitCode = 2;
}
