# The deck format

A deck is one Markdown file. Settings come first, then slides with `---` between them.

```markdown
---
title: Weekly update
theme: studio
---
# Weekly update
What changed and what comes next

---
## Search is faster
- The index now fits in memory
- Old queries still work

Note: Show the search box here.
```

A line with three or more dashes starts a new slide. Dashes inside a code fence or a comment don't. Use `***` for a line across a slide.

## Settings

| Key | Value |
| --- | --- |
| `title` | the browser title |
| `theme` | `ink`, `paper`, `studio` or `contrast` |
| `lang` | a language code for screen readers, `en` by default |
| `background`, `text`, `muted`, `accent`, `surface` | a hex colour like `"#1d4fd8"` that replaces the one in the theme |

`lint` checks the contrast after such a change.

## Layouts

Put `<!-- layout: NAME -->` on its own line in the slide.

| Layout | What it is for |
| --- | --- |
| `title` | the first slide. A slide that starts with `# ` gets it without the comment |
| `bullets` | the default: a heading and any Markdown |
| `section` | a new part of the talk, on the accent colour |
| `two-col` | a heading, then two columns with `<!-- column -->` between them |
| `image-left`, `image-right` | the first image fills one half, the rest is next to it |
| `quote` | a `>` quote, then a line with the name and the source |
| `big-number` | a heading with a short number, then one sentence |

```markdown
<!-- layout: two-col -->
## Before and after
Two manual steps

<!-- column -->
One command
```

## Notes

Everything after a line that starts with `Note:` is for the speaker. It is in the HTML file, so don't write secrets there. It isn't in the PDF.

## Images

`![What the image shows](chart.png)` takes PNG, JPEG, GIF, WebP, AVIF and SVG files from the deck's folder and puts them into the HTML. Links to images on the web are refused, because the deck must work offline.

## Limits that lint uses

| Content | Limit |
| --- | --- |
| Words on a slide | 70, or 40 for `title`, `section`, `quote` and `big-number` |
| Bullets | 6 in a slide or column |
| Code | 12 lines of 80 characters, or 36 in a column or next to an image |
| Tables | 7 rows and 6 columns |

A slide that is still too full gets smaller text when it opens, down to half the size. Below that, text is cut.
