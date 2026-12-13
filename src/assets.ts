// The CSS and the script that go into every deck. One unit (--u) is one pixel of a 1920 x 1080 slide, so the whole
// slide scales with the window and prints at full size without any JavaScript.

export const CSS = String.raw`
:root { --u: min(100vw / 1920, 100vh / 1080); }
@supports (height: 100dvh) { :root { --u: min(100vw / 1920, 100dvh / 1080); } }
* { box-sizing: border-box; margin: 0; }
html { background: var(--background); color: var(--text); font-family: var(--body); -webkit-text-size-adjust: 100%; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.slide { --fit: 1; position: relative; display: flex; flex-direction: column; width: calc(1920 * var(--u)); min-height: calc(1080 * var(--u)); padding: calc(112 * var(--u)) calc(130 * var(--u)) calc(110 * var(--u)); margin: 0 auto; background: var(--background); font-size: calc(46 * var(--u) * var(--fit)); line-height: 1.42; }
.slide::after { content: attr(data-n); position: absolute; right: calc(56 * var(--u)); bottom: calc(40 * var(--u)); font-size: calc(24 * var(--u)); color: var(--muted); }
.body { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: .75em; overflow-wrap: break-word; }
.body > * { max-width: 100%; }
h1, h2, h3, h4, h5, h6 { font-family: var(--heading); line-height: 1.12; letter-spacing: -.015em; text-wrap: balance; }
h1 { font-size: 2em; } h2 { font-size: 1.75em; margin-bottom: .3em; } h3 { font-size: 1.15em; } h4, h5, h6 { font-size: 1em; }
p { max-width: 36em; }
ul, ol { padding-left: 1.15em; display: grid; gap: .6em; max-width: 36em; }
li > ul, li > ol { margin-top: .4em; font-size: .9em; gap: .3em; }
li::marker { color: var(--accent); font-weight: 700; }
a { color: var(--accent); text-underline-offset: .15em; }
a:focus-visible, button:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
code, pre { font-family: ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace; }
code { background: var(--surface); padding: .08em .3em; border-radius: .25em; font-size: .88em; overflow-wrap: anywhere; }
pre { width: 100%; background: var(--surface); padding: 1em 1.2em; border-radius: .5em; font-size: .7em; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
pre code { background: none; padding: 0; font-size: 1em; }
table { border-collapse: collapse; font-size: .8em; font-variant-numeric: tabular-nums; }
th, td { text-align: left; vertical-align: top; padding: .5em 1.4em .5em 0; border-bottom: calc(1.5 * var(--u)) solid color-mix(in srgb, var(--text) 18%, transparent); }
th { color: var(--muted); font-weight: 600; border-bottom-color: var(--accent); }
.right { text-align: right; } .center { text-align: center; }
blockquote { border-left: .14em solid var(--accent); padding-left: .9em; color: var(--muted); }
hr { width: 100%; border: 0; border-top: calc(2 * var(--u)) solid var(--surface); }
img { max-width: 100%; max-height: 15em; object-fit: contain; border-radius: .2em; }
.title .body, .section .body, .quote .body, .big-number .body, .image-left .body, .image-right .body { justify-content: center; }
.title .body::before { content: ""; width: 2.6em; height: .22em; background: var(--accent); margin-bottom: .6em; }
.title h1 { font-size: 2.8em; max-width: 13em; } .title p { font-size: 1.15em; color: var(--muted); }
.slide.section { background: var(--accent); color: var(--on-accent); }
.section h1, .section h2 { font-size: 2.6em; } .section.slide::after, .section a, .section li::marker { color: inherit; } .section code { background: none; }
.quote blockquote { border: 0; padding: 0; color: var(--text); font-family: var(--heading); font-size: 1.6em; line-height: 1.3; text-wrap: balance; }
.quote .body::before { content: "\201C"; font: 700 5em/.8 Georgia, serif; color: var(--accent); height: .5em; }
.quote .body > p { color: var(--muted); }
.big-number h1, .big-number h2 { font-size: 6.5em; line-height: 1; margin: 0; color: var(--accent); font-variant-numeric: tabular-nums; } .big-number p { font-size: 1.25em; max-width: 28em; }
.cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 2.2em; width: 100%; }
.cols > div { display: flex; flex-direction: column; align-items: flex-start; gap: .75em; min-width: 0; }
.half { position: absolute; top: 0; bottom: 0; width: 46%; padding: calc(50 * var(--u)); background: var(--surface); display: grid; place-items: center; }
.half img { width: 100%; height: 100%; max-height: calc(980 * var(--u)); }
.image-left .half { left: 0; } .image-right .half { right: 0; }
.image-left .body { margin-left: 48%; } .image-right .body { margin-right: 48%; } .image-right.slide::after { right: auto; left: calc(130 * var(--u)); }
.controls, .progress { display: none; }
@media screen {
  .js, .js body { height: 100%; overflow: hidden; }
  .js .slide { position: fixed; left: calc((100vw - 1920 * var(--u)) / 2); top: calc((100vh - 1080 * var(--u)) / 2); height: calc(1080 * var(--u)); margin: 0; visibility: hidden; overflow: hidden; }
  .js .slide.current { visibility: visible; }
  .js .slide::after { content: none; }
  .js .progress { display: block; position: fixed; left: 0; bottom: 0; height: 4px; width: 100%; background: var(--accent); transform-origin: left; }
  .js .controls { display: flex; align-items: center; gap: 4px; position: fixed; right: 14px; bottom: 14px; padding: 2px; border-radius: 8px; background: var(--surface); color: var(--text); font-size: 14px; font-variant-numeric: tabular-nums; }
  .controls button { width: 34px; height: 34px; border: 0; border-radius: 6px; background: none; color: inherit; font: 600 18px/1 var(--body); cursor: pointer; }
  .controls button:hover { background: var(--background); }
  .notes:not([hidden]) { position: fixed; left: 0; right: 0; bottom: 0; max-height: 40vh; overflow: auto; padding: 18px 150px 18px 22px; background: var(--surface); color: var(--text); border-top: 3px solid var(--accent); font-size: 18px; line-height: 1.5; }
}
@media screen and (prefers-reduced-motion: no-preference) {
  .js.moved .slide.current .body { animation: enter .28s ease-out; }
  .js .progress { transition: transform .28s ease-out; }
  @keyframes enter { from { opacity: 0; transform: translateY(12px); } }
}
@page { size: 1920px 1080px; margin: 0; }
@media print {
  :root { --u: 1px; }
  .slide { height: 1080px; overflow: hidden; break-after: page; break-inside: avoid; }
  .slide:last-of-type { break-after: auto; }
}
`.trim();

export const SCRIPT = String.raw`
(() => {
  const slides = [...document.querySelectorAll(".slide")];
  const notes = [...document.querySelectorAll(".notes")];
  const status = document.querySelector(".status");
  const progress = document.querySelector(".progress");
  let current = 0;
  let showNotes = false;

  const clamp = (n) => Math.min(slides.length - 1, Math.max(0, n));
  const fromHash = () => {
    const match = /^#(\d{1,5})$/.exec(location.hash);
    return match ? clamp(Number(match[1]) - 1) : 0;
  };
  const show = (n, writeHash = true) => {
    if (clamp(n) !== current) document.documentElement.classList.add("moved");
    current = clamp(n);
    slides.forEach((slide, i) => slide.classList.toggle("current", i === current));
    notes.forEach((note, i) => { note.hidden = !(showNotes && i === current); });
    status.textContent = current + 1 + " / " + slides.length;
    progress.style.transform = "scaleX(" + (current + 1) / slides.length + ")";
    if (writeHash) try { history.replaceState(null, "", "#" + (current + 1)); } catch { /* a sandboxed frame has no history */ }
  };
  // A crowded slide gets smaller text instead of cut text.
  const fit = () => {
    for (const slide of slides) {
      const body = slide.querySelector(".body");
      const tooBig = () => body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1;
      let size = 100;
      slide.style.setProperty("--fit", "1");
      while (size > 50 && tooBig()) slide.style.setProperty("--fit", String((size -= 4) / 100));
    }
  };
  const keys = {
    ArrowRight: 1, ArrowDown: 1, PageDown: 1, " ": 1,
    ArrowLeft: -1, ArrowUp: -1, PageUp: -1, Backspace: -1,
  };
  addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === " " && event.target.closest?.("a, button")) return;
    if (event.key in keys) show(current + (event.key === " " && event.shiftKey ? -1 : keys[event.key]));
    else if (event.key === "Home") show(0);
    else if (event.key === "End") show(slides.length - 1);
    else if (event.key === "n" || event.key === "N") { showNotes = !showNotes; show(current); }
    else if (event.key === "f" || event.key === "F") document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    else return;
    event.preventDefault();
  });
  let start = null;
  addEventListener("touchstart", (event) => {
    const zoomed = (window.visualViewport?.scale ?? 1) > 1.05;
    start = event.touches.length === 1 && !zoomed ? event.touches[0] : null;
  }, { passive: true });
  addEventListener("touchend", (event) => {
    if (!start) return;
    const x = event.changedTouches[0].clientX - start.clientX;
    const y = event.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(x) > 50 && Math.abs(x) > 1.5 * Math.abs(y)) show(current + (x < 0 ? 1 : -1));
  }, { passive: true });
  document.querySelector(".prev").addEventListener("click", () => show(current - 1));
  document.querySelector(".next").addEventListener("click", () => show(current + 1));
  addEventListener("hashchange", () => show(fromHash(), false));
  addEventListener("load", fit);
  addEventListener("resize", () => requestAnimationFrame(fit));
  document.documentElement.classList.add("js");
  current = fromHash();
  show(current, location.hash !== "");
})();
`.trim();
