import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDeck } from "../src/parse.ts";

const texts = (source: string): string[] => parseDeck(source).slides.map((slide) => slide.markdown);

test("--- inside a code fence or a comment is not a slide break", () => {
  assert.equal(texts("# A\n```yaml\n---\nkey: 1\n---\n```\n---\n# B").length, 2);
  assert.equal(texts("# A\n~~~\n```\n---\n~~~\n---\n# B").length, 2);
  assert.equal(texts("# A\n````md\n```\n---\n```\n---\n````\n---\n# B").length, 2);
  assert.equal(texts("- item\n\n  ```\n  x\n---\n  ```\n---\n# B").length, 2);
  assert.equal(texts("# A\n<!--\n---\n-->\n---\n# B").length, 2);
});

test("a slide break works right under text, with Windows line ends, and empty slides are dropped", () => {
  assert.deepEqual(texts("# A\r\ntext\r\n---\r\n\r\n---\r\n# B\r\n---\r\n"), ["# A\ntext", "# B"]);
  assert.deepEqual(texts("# A\n\n***\n\nstill A"), ["# A\n\n***\n\nstill A"]);
});

test("front matter sets the title and theme, and a leading break is not front matter", () => {
  const deck = parseDeck('---\ntitle: "A: b"\ntheme: paper\n---\n# One');
  assert.equal(deck.meta.get("title"), "A: b");
  assert.equal(deck.meta.get("theme"), "paper");
  assert.equal(deck.slides[0]?.line, 5);
  assert.deepEqual(texts("---\n# One\n---\n# Two"), ["# One", "# Two"]);
});

test("Note: text leaves the slide, also right after a bullet, but not from a code fence", () => {
  const [slide] = parseDeck("## A\n- one\nNote: say hello\nand more").slides;
  assert.equal(slide?.markdown, "## A\n- one");
  assert.equal(slide?.notes, "say hello\nand more");
  assert.equal(parseDeck("## A\n```\nNote: code\n```").slides[0]?.notes, "");
});

test("layouts come from the directive or the content, and a wrong one names the line", () => {
  const layouts = parseDeck("# Talk\n---\n## B\n---\n<!-- layout: quote -->\n> Q\n---\n## C\nl\n<!-- column -->\nr").slides.map((slide) => slide.layout);
  assert.deepEqual(layouts, ["title", "bullets", "quote", "two-col"]);
  assert.throws(() => parseDeck("# A\n---\n<!-- layout: cover -->\n# B", "x.md"), /x\.md:3: unknown layout "cover"/);
  assert.throws(() => parseDeck("\n\n"), /no slides/);
});

test("a code fence that is never closed is reported with its line", () => {
  assert.equal(parseDeck("# A\n\n```\ncode\n---\n# B").openFence, 3);
  assert.equal(parseDeck("# A\n```\ncode\n```").openFence, undefined);
});
