# agent-slides-skill — AI slides skill: Markdown to HTML slides with any coding agent

[![CI](https://github.com/NHTanvir/agent-slides-skill/actions/workflows/ci.yml/badge.svg)](https://github.com/NHTanvir/agent-slides-skill/actions/workflows/ci.yml)
[![Node.js 22.18+](https://img.shields.io/badge/node-22.18%2B-blue)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

Your coding agent writes the talk as a short Markdown file, and one command turns it into a single HTML file that opens without a network. A linter finds crowded slides, missing alt text and weak contrast before you do, and a Chrome or Edge that you already have makes the PDF.

![Four slides of the example deck, one in each theme](examples/themes.png)

The picture shows [examples/deck.md](examples/deck.md), one slide in each theme.

## Install

For Claude Code, Codex, OpenCode and other agents that read [Agent Skills](https://agentskills.io):

```sh
npx skills add NHTanvir/agent-slides-skill
```

Or copy `skills/agent-slides/` into your project's `.claude/skills/`. The tool is one file in that folder. It needs Node.js 22.18 or newer and no `npm install`.

Then ask: "Make slides for Monday's update from CHANGELOG.md, about five minutes."

## Use it without an agent

```console
$ node skills/agent-slides/scripts/agent-slides.mjs init talk.md --title "My talk" --theme studio
Wrote talk.md. Next: agent-slides lint talk.md
$ node skills/agent-slides/scripts/agent-slides.mjs build talk.md --pdf
Wrote talk.html: 6 slides, 13 KB
Wrote talk.pdf
```

`npx github:NHTanvir/agent-slides-skill build talk.md` does the same without a copy of this repo.

The linter names the line, the slide and the rule:

```console
$ node skills/agent-slides/scripts/agent-slides.mjs lint deck.md
deck.md:1: contrast: muted on background has a contrast of 2.2:1, text needs 4.5:1
deck.md:9: slide 2: missing-alt: image "chart.png" has no alt text. Write ![what it shows](chart.png)
deck.md:9: slide 2: image: image "chart.png" does not exist
deck.md:9: slide 2: crowded: 8 bullets, the limit is 6. Split the slide
4 findings in 2 slides
```

### Commands

| Command | What it does |
| --- | --- |
| `init [deck.md] [--title TEXT] [--theme NAME]` | writes a starter deck |
| `lint deck.md [--json]` | checks the deck |
| `build deck.md [--out FILE] [--pdf]` | writes `deck.html`, and `deck.pdf` with `--pdf` |
| `preview deck.md [--port 4173]` | serves the deck on 127.0.0.1 only. Reload to see a change |
| `themes` | lists the themes `ink`, `paper`, `studio` and `contrast` |

`--theme NAME` also works with `lint`, `build` and `preview`. `init` and `build` don't replace a file that the tool did not write, unless you add `--force`.

| Exit code | Meaning |
| --- | --- |
| 0 | fine |
| 1 | `lint` has findings |
| 2 | wrong use, or a file that can't be read |
| 3 | the HTML is written, but the PDF is not |

### The deck

Slides are Markdown with `---` between them. There are eight layouts, notes after `Note:`, and settings at the top. See [the deck format](skills/agent-slides/reference/deck-format.md).

### Lint rules

| Rule | Finds |
| --- | --- |
| `crowded` | too many words, bullets, code lines or table rows |
| `missing-alt`, `missing-title` | an image without alt text, a slide or deck without a title |
| `contrast` | theme colours with a contrast below 4.5:1, the [WCAG AA limit for text](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| `image` | an image that is missing, on the web or outside the deck's folder |
| `link`, `html` | a link that is removed, raw HTML that is shown as text |
| `layout`, `empty`, `open-fence`, `unknown-key` | a layout without its parts, an empty slide, an open code fence, a misspelled setting |

### In the browser

Arrow keys, Space, Page Up and Page Down move, Home and End jump, N shows the notes, F is full screen, and swipes work on touch screens. `deck.html#3` opens slide 3. Animations are off when the system asks for reduced motion.

## When to use something else

[frontend-slides](https://github.com/zarazhangrui/frontend-slides) has a large gallery of bold templates, writes special CSS for each deck and can turn a PowerPoint file into a web page. Choose it when the look matters most. Choose this repo when you want a Markdown source that you can edit and review, the same output every time, and checks.

## Questions

### How do I export HTML slides to PDF?

Run `build deck.md --pdf`. It uses the Chrome, Chromium or Edge on your computer with a temporary profile, and never downloads one. If it finds none, it still writes the HTML, exits with 3 and tells you to open the file and choose Print, then Save as PDF. The page size is already set. If the browser is in an unusual place, set `CHROME_PATH`.

### How do I edit one slide without regenerating the whole deck?

Change its lines in `deck.md` and run `build` again. The other slides come out the same, so the diff shows only your change.

### Why do my HTML slides overflow on a laptop screen?

Often because the text has a fixed size and the window doesn't. Here the whole slide scales with the window. A crowded slide also gets smaller text, down to half the size, and `lint` tells you about it first.

### Is it safe to build a deck from text I don't trust?

Raw HTML is shown as text, links like `javascript:` lose their target, colours must be plain hex values, and images can only come from the deck's folder. The page also has a Content Security Policy that blocks every script except the one in this repo. A normal web link still goes where its author wants.

## Limits

- No PowerPoint import or export, no charts and no syntax colours in code.
- Word and line limits are estimates. `lint` doesn't measure the real page.
- Text that doesn't fit at half the size is cut.
- Fonts come from the computer that shows the deck, so line breaks can differ a little.
- Notes are hidden on the slides, but anybody with the HTML file can read them.
- Keys, swipes and PDF were tested with Chrome on Linux. Edge, Firefox, Safari, Windows and macOS were not.

## Contributing

```sh
npm ci --ignore-scripts
npm run check
```

This checks the types, builds the bundle and runs the tests. The browser tests are skipped when there is no Chrome or Edge. Commit the new bundle together with a change in `src/`.

## License

[MIT](LICENSE). The bundle contains [marked](https://github.com/markedjs/marked), see [its license](skills/agent-slides/THIRD_PARTY_LICENSES.md).
