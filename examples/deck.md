---
title: Decks as Markdown
theme: ink
---
# Decks as Markdown
Write the talk as text, build the slides with one command

Note: Ask who has edited a generated HTML deck by hand.

---
## A generated deck is hard to change
- The text hides between thousands of lines of HTML
- A small edit means a new build by the agent
- Nobody can review the change
- The next build moves things that were fine

Note: This is about decks that an agent writes as HTML directly.

---
<!-- layout: image-right -->
## One source, two files
`deck.md` is the only file you edit.

The HTML holds its styles, its script and its images, so it opens **without a network**.

![deck.md goes into agent-slides, which writes deck.html and deck.pdf](pipeline.svg)

---
## Three dashes start a slide
A `---` inside a code block stays code:

```yaml
---
title: Decks as Markdown
theme: ink
---
# First slide
```

---
<!-- layout: two-col -->
## Change one slide
**Without a source file**
- Find the slide in the HTML
- Fix the tags around the text
- Check every slide again

<!-- column -->
**With Markdown**
- Change the line in `deck.md`
- Read a two-line diff
- Run `build`

---
## What lint looks for
| Rule | Example |
| --- | --- |
| `crowded` | more than 70 words or 6 bullets |
| `missing-alt` | an image that a screen reader can't describe |
| `contrast` | text below 4.5:1 |
| `image` | a file outside the deck's folder |

---
<!-- layout: big-number -->
## 1
file to send: no fonts, scripts or images to load from somewhere else

---
<!-- layout: quote -->
> Markdown is intended to be as easy-to-read and easy-to-write as is feasible.

John Gruber, [Markdown syntax](https://daringfireball.net/projects/markdown/syntax)

---
<!-- layout: section -->
## Try it
Write three slides, run lint, then build
