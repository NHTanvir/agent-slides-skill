import assert from "node:assert/strict";
import { test } from "node:test";
import { lintDeck } from "../src/lint.ts";
import { parseDeck } from "../src/parse.ts";
import { contrast, readableOn, TEXT_PAIRS, THEMES } from "../src/themes.ts";
import { root } from "./helpers.ts";

const lint = (body: string, settings = ""): string[] =>
  lintDeck(parseDeck(`---\ntitle: T\n${settings}\n---\n${body}`), root).map((item) => `${item.slide ?? "deck"} ${item.rule}`);

test("crowded slides: words, bullets, code, tables", () => {
  assert.deepEqual(lint(`## A\n${"word ".repeat(69)}\n---\n## B\n${"word ".repeat(90)}`), ["2 crowded"]);
  assert.deepEqual(lint(`## A\n${"- x\n".repeat(6)}`), []);
  assert.deepEqual(lint(`## A\n${"- x\n".repeat(8)}`), ["1 crowded"]);
  assert.deepEqual(lint(`## A\nl\n<!-- column -->\n${"- x\n".repeat(5)}`), []);
  assert.deepEqual(lint(`## A\n\`\`\`\n${"x\n".repeat(13)}\`\`\``), ["1 crowded"]);
  assert.deepEqual(lint(`## A\n\`\`\`\n${"x".repeat(60)}\n\`\`\``), []);
  assert.deepEqual(lint(`## A\nl\n<!-- column -->\n\`\`\`\n${"x".repeat(60)}\n\`\`\``), ["1 crowded"]);
  assert.deepEqual(lint(`## A\n| a |\n| --- |\n${"| x |\n".repeat(8)}`), ["1 crowded"]);
});

test("speaker notes do not count as words on the slide", () => {
  assert.deepEqual(lint(`## A\ntext\n\nNote: ${"word ".repeat(200)}`), []);
});

test("content that would be lost or unreadable", () => {
  assert.deepEqual(lint("## A\n![](examples/pipeline.svg)"), ["1 missing-alt"]);
  assert.deepEqual(lint("## A\n![a](https://example.com/a.png)"), ["1 image"]);
  assert.deepEqual(lint("## A\n[x](javascript:alert(1))"), ["1 link"]);
  assert.deepEqual(lint("## A\n<div>x</div>"), ["1 html"]);
  assert.deepEqual(lint("text only"), ["1 missing-title"]);
  assert.deepEqual(lint("<!-- layout: two-col -->\n## A\ntext"), ["1 layout"]);
  assert.deepEqual(lint("<!-- layout: image-left -->\n## A\ntext"), ["1 layout"]);
  assert.deepEqual(lint("## A\n```\ncode\n---\n## B"), ["deck open-fence"]);
  assert.deepEqual(lint("## A", "them: ink"), ["deck unknown-key"]);
});

test("every theme passes WCAG AA for all its text, and a weak custom colour is found", () => {
  assert.equal(contrast("#000000", "#ffffff"), 21);
  assert.ok(Math.abs(contrast("#777", "#fff") - 4.48) < 0.01);
  for (const [name, { colors }] of Object.entries(THEMES)) {
    for (const [front, back] of TEXT_PAIRS) assert.ok(contrast(colors[front], colors[back]) >= 4.5, `${name}: ${front} on ${back}`);
    assert.ok(contrast(readableOn(colors.accent), colors.accent) >= 4.5, `${name}: text on accent`);
  }
  assert.deepEqual(lint("## A", "theme: studio\nmuted: #cccccc"), ["deck contrast"]);
});
