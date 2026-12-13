// The deck that `init` writes. It shows every layout that needs no image.
export const starter = (title: string, theme: string): string => `---
title: ${title}
theme: ${theme}
---
# ${title}
One sentence that says why this talk matters

Note: Say hello. Text after "Note:" is only for you. Press N to see it.

---
## One idea per slide
- Write the point as the title
- Keep bullets short
- Put the detail in the notes

---
<!-- layout: two-col -->
## Two columns
**Before**
- What hurts today

<!-- column -->
**After**
- What gets better

---
<!-- layout: big-number -->
## 3
things people should remember

---
<!-- layout: quote -->
> A quote needs a name and a source.

Name, where it is from

---
<!-- layout: section -->
## Next steps
Who does what, and by when
`;
