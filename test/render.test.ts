import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { main, render, temp } from "./helpers.ts";

test("raw HTML from Markdown is shown as text", () => {
  const attacks = ["<script>alert(1)</script>", "a <img src=x onerror=alert(1)> b", "<kbd><img src=x onerror=alert(1) </kbd>", "`<b>`", "```\n</code><script>1</script>\n```",
    "&lt;script&gt;", "&#60;img src=x onerror=alert(1)&#62;", "<!-- x --><svg onload=alert(1)>", "| <i>a</i> |\n| --- |\n| <iframe src=x> |", "[<b>x</b>](https://example.com)"];
  for (const attack of attacks) {
    const html = main(render(`## T\n${attack}\n\nNote: ${attack}`));
    assert.doesNotMatch(html, /<(script|img|kbd|b|i|svg|iframe)\b/i, attack);
  }
  assert.match(main(render("## T\na &amp; b &copy; <br> c")), /a &amp; b © <br> c/);
});

test("links with a dangerous scheme lose their target", () => {
  for (const url of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "javascript&#58;alert(1)", "java&#9;script:alert(1)", "&#1;javascript:alert(1)", "data:text/html,x", "vbscript:x", "file:///etc/passwd"]) {
    const html = main(render(`## T\n[click](${url}) and [ref]\n\n[ref]: ${url}`));
    assert.doesNotMatch(html, /href=/, url);
    assert.match(html, /click/);
  }
  assert.match(main(render('## T\n[a](https://example.com/?q="><b>&x=1)')), /href="https:\/\/example\.com\/\?q=&quot;&gt;&lt;b&gt;&amp;x=1"/);
});

test("settings can't add markup or CSS", () => {
  assert.match(render("---\ntitle: </title><script>alert(1)</script>\n---\n# A"), /<title>&lt;\/title&gt;&lt;script&gt;/);
  assert.throws(() => render('---\naccent: "red;} body{background:url(//example.com)"\n---\n# A'), /accent must be a hex colour/);
  assert.throws(() => render("---\ntheme: __proto__\n---\n# A"), /unknown theme/);
  assert.throws(() => render("---\ntheme: constructor\n---\n# A"), /unknown theme/);
  assert.throws(() => render('---\nlang: en" onload="x\n---\n# A'), /language code/);
  assert.match(render('---\naccent: "#0a0"\n---\n# A'), /--accent: #0a0;/);
});

test("only image files inside the deck's folder are embedded", (t) => {
  const folder = temp(t);
  const deck = join(folder, "deck");
  mkdirSync(deck);
  writeFileSync(join(folder, "outside.png"), "x");
  writeFileSync(join(deck, "my pic.png"), "png");
  writeFileSync(join(deck, ".env"), "KEY=1");
  symlinkSync(join(folder, "outside.png"), join(deck, "link.png"));
  assert.match(main(render('## T\n![a "b"](my%20pic.png)', deck)), /<img src="data:image\/png;base64,cG5n" alt="a &quot;b&quot;">/);
  const bad: [string, RegExp][] = [["../outside.png", /outside the deck's folder/], [join(deck, "my%20pic.png"), /outside the deck's folder/], ["link.png", /outside the deck's folder/],
    ["https://example.com/a.png", /not a local file/], ["//example.com/a.png", /not a local file/], [".env", /no supported type/], ["no.png", /does not exist/]];
  for (const [source, reason] of bad) assert.throws(() => render(`# A\n---\n## T\n![x](${source})`, deck), reason, source);
  assert.throws(() => render("# A\n---\n## T\n![x](no.png)", deck), /deck\.md:3: slide 2: /);
});

test("the page allows only its own style and script, and loads nothing", () => {
  const html = render("# A\n---\n## B\n[link](https://example.com)");
  const policy = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";
  for (const tag of ["style", "script"]) {
    const text = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(html)?.[1] ?? "";
    assert.ok(policy.includes(`${tag}-src 'sha256-${createHash("sha256").update(text).digest("base64")}'`), tag);
  }
  assert.match(policy, /^default-src 'none'; img-src data:;/);
  assert.doesNotMatch(html, /\ssrc="(?!data:)|<link|@import|url\(/);
  assert.doesNotMatch(html, /\s(style|on[a-z]+)="/);
});

test("layouts: two columns, and the image of an image slide gets its own half", (t) => {
  const folder = temp(t);
  writeFileSync(join(folder, "a.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
  assert.match(main(render("<!-- layout: two-col -->\n## T\nleft\n<!-- column -->\nright")), /<h2>T<\/h2>\n<div class="cols"><div><p>left<\/p><\/div>\n<div><p>right<\/p><\/div><\/div>/);
  assert.match(main(render("<!-- layout: image-left -->\n## T\ntext\n\n![pic](a.svg)", folder)), /<div class="half"><img [^>]+alt="pic"><\/div>\n<div class="body">\n<h2>T<\/h2>\n<p>text<\/p>\n<\/div>/);
});

test("notes stay out of the slides and are hidden, and a build gives the same bytes again", () => {
  const source = "## A\ntext\n\nNote: secret plan";
  const html = render(source);
  assert.doesNotMatch(main(html), /secret plan/);
  assert.match(html, /<aside class="notes" aria-label="Notes" hidden><p>secret plan<\/p><\/aside>/);
  assert.equal(render(source), html);
});
