import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { parseDeck } from "../src/parse.ts";
import { renderDeck } from "../src/render.ts";

export const root = join(import.meta.dirname, "..");

/** A temporary folder that is removed after the test. */
export function temp(t: TestContext): string {
  const folder = mkdtempSync(join(tmpdir(), "agent-slides-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return folder;
}

export const render = (markdown: string, folder = root): string => renderDeck(parseDeck(markdown), folder);

/** The slides only, without our own head, controls and script. */
export const main = (html: string): string => html.slice(html.indexOf("<main>"), html.indexOf("</main>"));

export function cli(args: string[], cwd: string, env: NodeJS.ProcessEnv = {}): { code: number | null; out: string; err: string } {
  const run = spawnSync(process.execPath, [join(root, "src/cli.ts"), ...args], { cwd, encoding: "utf8", env: { ...process.env, ...env } });
  return { code: run.status, out: run.stdout, err: run.stderr };
}
