import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { join, win32 } from "node:path";
import { test } from "node:test";
import { findBrowser } from "../src/pdf.ts";
import { cli, root, temp } from "./helpers.ts";

const NO_BROWSER = { CHROME_PATH: join(root, "no-such-browser") };

test("init, lint and build work one after the other", (t) => {
  const folder = temp(t);
  assert.equal(cli(["init", "talk.md", "--title", "R&D <3 talk", "--theme", "paper"], folder).code, 0);
  assert.deepEqual(cli(["lint", "talk.md"], folder), { code: 0, out: "0 findings in 6 slides\n", err: "" });
  assert.match(cli(["build", "talk.md"], folder).out, /^Wrote talk\.html: 6 slides, \d+ KB\n$/);
  assert.match(readFileSync(join(folder, "talk.html"), "utf8"), /<title>R&amp;D &lt;3 talk<\/title>/);
});

test("a file that agent-slides did not write is kept, its own output is replaced", (t) => {
  const folder = temp(t);
  writeFileSync(join(folder, "deck.md"), "# A");
  writeFileSync(join(folder, "deck.html"), "my own page");
  assert.match(cli(["build", "deck.md"], folder).err, /deck\.html exists .* Use --force/);
  assert.equal(readFileSync(join(folder, "deck.html"), "utf8"), "my own page");
  assert.equal(cli(["init"], folder).code, 2);
  assert.equal(readFileSync(join(folder, "deck.md"), "utf8"), "# A");
  assert.equal(cli(["build", "deck.md", "--force"], folder).code, 0);
  assert.equal(cli(["build", "deck.md"], folder).code, 0);
  assert.match(cli(["build", "deck.md", "--out", "deck.md", "--force"], folder).err, /--out is the deck itself/);
});

test("lint exits with 1 and gives file, line, slide and rule", (t) => {
  const folder = temp(t);
  writeFileSync(join(folder, "deck.md"), "---\ntitle: T\n---\n# A\n---\n## B\n![](a.png)\n");
  const run = cli(["lint", "deck.md"], folder);
  assert.equal(run.code, 1);
  assert.match(run.out, /^deck\.md:6: slide 2: missing-alt: .+\ndeck\.md:6: slide 2: image: .+does not exist\n2 findings in 2 slides\n$/);
  const json = JSON.parse(cli(["lint", "deck.md", "--json"], folder).out);
  assert.deepEqual(json.map((item: { rule: string }) => item.rule), ["missing-alt", "image"]);
});

test("wrong use exits with 2 and a short message", (t) => {
  const folder = temp(t);
  writeFileSync(join(folder, "deck.md"), "# A");
  const cases: [string[], RegExp][] = [[[], /Exit codes/], [["bild"], /unknown command "bild"/], [["build"], /which deck/], [["build", "no.md"], /can't read no\.md: ENOENT/],
    [["build", "deck.md", "--them", "ink"], /--them/], [["build", "deck.md", "--theme", "neon"], /unknown theme "neon".*ink, paper/], [["preview", "deck.md", "--port", "x"], /--port/]];
  for (const [args, message] of cases) {
    const run = cli(args, folder);
    assert.equal(run.code, 2, args.join(" "));
    assert.match(run.err, message);
    assert.doesNotMatch(run.err, /\n\s+at /);
  }
});

test("--pdf without a browser still writes the HTML, explains the manual way and exits with 3", (t) => {
  const folder = temp(t);
  writeFileSync(join(folder, "deck.md"), "---\ntitle: T\n---\n# A");
  const run = cli(["build", "deck.md", "--pdf"], folder, NO_BROWSER);
  assert.equal(run.code, 3);
  assert.ok(existsSync(join(folder, "deck.html")));
  assert.match(run.err, /No PDF: CHROME_PATH points to .+Print, then Save as PDF/s);
});

test("--pdf gives the browser a temporary profile, and a failed run leaves no half PDF", { skip: process.platform === "win32" }, (t) => {
  const folder = temp(t);
  const fake = join(folder, "browser");
  writeFileSync(join(folder, "deck.md"), "---\ntitle: T\n---\n# A");
  const script = (body: string): void => writeFileSync(fake, `#!${process.execPath}\nconst fs = require("node:fs");\nconst arg = (name) => process.argv.find((a) => a.startsWith(name)).slice(name.length);\n${body}`);
  script('fs.writeFileSync(arg("--print-to-pdf="), "%PDF-1.4 " + arg("--user-data-dir=") + " " + process.argv.at(-1));');
  chmodSync(fake, 0o755);
  assert.equal(cli(["build", "deck.md", "--pdf"], folder, { CHROME_PATH: fake }).code, 0);
  const [, profile = "", url = ""] = readFileSync(join(folder, "deck.pdf"), "utf8").split(" ");
  assert.match(profile, /agent-slides-/);
  assert.ok(!existsSync(profile), "the profile is removed");
  assert.match(url, /^file:\/\/.+deck\.html$/);

  script('fs.writeFileSync(arg("--print-to-pdf="), "oops"); process.exit(1);');
  const run = cli(["build", "deck.md", "--pdf"], folder, { CHROME_PATH: fake });
  assert.equal(run.code, 3);
  assert.match(run.err, /No PDF: .+ failed/);
  assert.deepEqual(readdirSync(folder).sort(), ["browser", "deck.html", "deck.md", "deck.pdf"]);
  assert.match(readFileSync(join(folder, "deck.pdf"), "utf8"), /^%PDF-/);
});

test("browsers are looked up in the usual places of each system", () => {
  const only = (path: string) => (candidate: string): boolean => candidate === path;
  const edge = win32.join("C:\\Program Files (x86)", "Microsoft\\Edge\\Application\\msedge.exe");
  assert.equal(findBrowser({ "ProgramFiles(x86)": "C:\\Program Files (x86)" }, "win32", only(edge)), edge);
  const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  assert.equal(findBrowser({}, "darwin", only(mac)), mac);
  assert.equal(findBrowser({ CHROME_PATH: "/x" }, "darwin", only(mac)), undefined);
  assert.equal(findBrowser({ PATH: "" }, "linux", () => true), undefined);
});

test("preview answers only on its own address and shows the newest deck", async (t) => {
  const folder = temp(t);
  const deck = join(folder, "deck.md");
  writeFileSync(deck, "# First");
  const child = spawn(process.execPath, [join(root, "src/cli.ts"), "preview", "deck.md", "--port", "0"], { cwd: folder });
  t.after(() => child.kill("SIGKILL"));
  const line = await new Promise<string>((resolve) => child.stdout.once("data", (data) => resolve(String(data))));
  const port = Number(/^http:\/\/127\.0\.0\.1:(\d+)\/ /.exec(line)?.[1]);
  const get = (path: string, host = `127.0.0.1:${port}`): Promise<{ status?: number; type?: string; body: string }> => new Promise((resolve, reject) => {
    request({ host: "127.0.0.1", port, path, headers: { host } }, (response) => {
      let body = "";
      response.on("data", (data) => (body += data)).on("end", () => resolve({ status: response.statusCode, type: response.headers["content-type"], body }));
    }).on("error", reject).end();
  });
  assert.match((await get("/")).body, /First/);
  writeFileSync(deck, "# Second");
  assert.match((await get("/?theme=paper")).body, /--background: #fbf8f1[\s\S]+Second/);
  assert.equal((await get("/", "evil.example")).status, 403);
  assert.equal((await get("/deck.md")).status, 404);
  const broken = await get("/?theme=<script>");
  assert.equal(broken.status, 500);
  assert.match(broken.type ?? "", /^text\/plain/);
});

test("the copied skill folder works alone, without node_modules", (t) => {
  const folder = temp(t);
  cpSync(join(root, "skills/agent-slides"), join(folder, "agent-slides"), { recursive: true });
  const run = spawnSync(process.execPath, [join(folder, "agent-slides/scripts/agent-slides.mjs"), "themes"], { cwd: folder, encoding: "utf8" });
  assert.equal(run.stdout.trim().split("\n").length, 4);
  assert.match(readFileSync(join(folder, "agent-slides/THIRD_PARTY_LICENSES.md"), "utf8"), /marked[\s\S]+Permission is hereby granted/);
});
