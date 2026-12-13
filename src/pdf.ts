// PDF export through a Chrome or Edge that is already installed. Nothing is downloaded.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, posix, win32 } from "node:path";
import { pathToFileURL } from "node:url";

const COMMANDS = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "microsoft-edge-stable"];
const MAC_APPS = ["Google Chrome", "Microsoft Edge", "Chromium"];
const WINDOWS_APPS = ["Google\\Chrome\\Application\\chrome.exe", "Microsoft\\Edge\\Application\\msedge.exe"];

/** Returns the browser to use, or undefined. CHROME_PATH wins over the usual places. */
export function findBrowser(env: NodeJS.ProcessEnv = process.env, platform: string = process.platform, exists: (path: string) => boolean = existsSync): string | undefined {
  if (env.CHROME_PATH) return exists(env.CHROME_PATH) ? env.CHROME_PATH : undefined;
  let places: string[];
  if (platform === "win32") {
    const roots = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter((root) => root !== undefined);
    places = WINDOWS_APPS.flatMap((app) => roots.map((root) => win32.join(root, app)));
  } else if (platform === "darwin") {
    places = MAC_APPS.map((app) => `/Applications/${app}.app/Contents/MacOS/${app}`);
  } else {
    const folders = (env.PATH ?? "").split(delimiter).filter(Boolean);
    places = COMMANDS.flatMap((name) => folders.map((folder) => posix.join(folder, name)));
  }
  return places.find((path) => exists(path));
}

/** Prints the HTML file to PDF with a fresh, temporary browser profile. Throws if there is no valid PDF afterwards. */
export function printPdf(browser: string, htmlPath: string, pdfPath: string): void {
  const profile = mkdtempSync(join(tmpdir(), "agent-slides-"));
  const part = `${pdfPath}.part.pdf`;
  try {
    execFileSync(browser, [
      "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
      `--user-data-dir=${profile}`, "--no-pdf-header-footer", `--print-to-pdf=${part}`, pathToFileURL(htmlPath).href,
    ], { timeout: 90_000, stdio: "ignore" });
    if (!existsSync(part) || readFileSync(part).subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("the browser wrote no PDF");
    renameSync(part, pdfPath);
  } finally {
    rmSync(part, { force: true });
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
