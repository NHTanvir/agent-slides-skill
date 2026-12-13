// Opens a deck in the Chrome or Edge of this computer, with a temporary profile. Skipped when there is none.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { findBrowser, printPdf } from "../src/pdf.ts";
import { render, temp } from "./helpers.ts";

const browser = findBrowser();
const options = { skip: browser ? false : "no Chrome or Edge on this computer", timeout: 120_000 };
const crowded = `## Crowded\n${"- a bullet that is long enough to fill a good part of the line on the slide\n".repeat(13)}`;
const deck = `# One\n\nNote: remember\n---\n## Two\n---\n${crowded}\n---\n## Four`;

type Send = (method: string, params?: object) => Promise<any>;

/** Starts the browser, opens the page and returns a function that sends DevTools commands to it. */
async function open(t: TestContext, url: string, profile: string): Promise<Send> {
  const child = spawn(browser!, ["--headless", "--disable-gpu", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--window-size=1280,720", url], { stdio: "ignore" });
  const closed = new Promise((resolve) => child.once("exit", resolve));
  t.after(async () => { child.kill(); await closed; });
  const portFile = join(profile, "DevToolsActivePort");
  let port = "";
  // A cold browser on a busy CI machine can need more than ten seconds.
  for (let i = 0; i < 800 && port === ""; i += 1) {
    if (existsSync(portFile)) port = /^(\d+)\n/.exec(readFileSync(portFile, "utf8"))?.[1] ?? "";
    if (port === "") await sleep(50);
  }
  assert.notEqual(port, "", "the browser did not start within 40 seconds");
  let page: { webSocketDebuggerUrl: string } | undefined;
  for (let i = 0; i < 100 && !page; i += 1) {
    const list = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
    page = list.find((item) => item.type === "page");
    if (!page) await sleep(50);
  }
  const socket = new WebSocket(page!.webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener("open", resolve, { once: true }));
  t.after(() => socket.close());
  let id = 0;
  return (method, params = {}) => new Promise((resolve) => {
    const mine = ++id;
    const listen = (event: MessageEvent): void => {
      const message = JSON.parse(String(event.data));
      if (message.id !== mine) return;
      socket.removeEventListener("message", listen);
      resolve(message.result);
    };
    socket.addEventListener("message", listen);
    socket.send(JSON.stringify({ id: mine, method, params }));
  });
}

test("keys, swipes, the address and notes work in a real browser, and crowded text shrinks", options, async (t) => {
  const folder = temp(t);
  const file = join(folder, "deck.html");
  writeFileSync(file, render(deck));
  const send = await open(t, `${pathToFileURL(file).href}#2`, join(folder, "profile"));
  const run = async (code: string): Promise<unknown> => (await send("Runtime.evaluate", { expression: code, returnByValue: true })).result.value;
  // The browser starts with an empty page that is "complete" too, so also wait for a slide.
  for (let i = 0; i < 100 && !(await run('document.readyState === "complete" && document.querySelector(".current") !== null')); i += 1) await sleep(50);
  const where = (): Promise<unknown> => run('document.querySelector(".status").textContent + " " + location.hash + " " + document.querySelector(".current").dataset.n');
  const press = async (key: string, modifiers = 0): Promise<unknown> => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key, modifiers });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key, modifiers });
    return where();
  };
  const swipe = async (x1: number, y1: number, x2: number, y2: number): Promise<unknown> => {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1 }] });
    await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x2, y: y2 }] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    return where();
  };
  const at = (n: number): string => `${n} / 4 #${n} ${n}`;

  assert.equal(await where(), at(2), "the address picks the slide");
  assert.equal(await press("ArrowRight"), at(3));
  assert.equal(await press("End"), at(4));
  assert.equal(await press("PageDown"), at(4), "the last slide is the end");
  assert.equal(await press("Home"), at(1));
  assert.equal(await press(" "), at(2));
  assert.equal(await press(" ", 8), at(1), "Shift+Space goes back");
  assert.equal(await press("ArrowRight", 2), at(1), "Ctrl shortcuts stay with the browser");
  assert.equal(await swipe(900, 300, 300, 310), at(2));
  assert.equal(await swipe(300, 300, 900, 310), at(1));
  assert.equal(await swipe(600, 600, 620, 100), at(1), "an up and down move is not a swipe");

  const notes = 'document.querySelectorAll(".notes:not([hidden])").length';
  assert.equal(await run(notes), 0);
  await press("n");
  assert.equal(await run(`${notes} + getComputedStyle(document.querySelector(".notes")).display`), "1block");

  await run('location.hash = "#99"');
  await sleep(100);
  assert.match(String(await where()), /^4 \/ 4 /, "a number that is too high shows the last slide");

  assert.equal(await run('[...document.querySelectorAll(".body")].every((b) => b.scrollHeight <= b.clientHeight + 1)'), true, "no text is cut");
  assert.ok(Number(await run('document.querySelectorAll(".slide")[2].style.getPropertyValue("--fit")')) < 1);

  const animation = 'getComputedStyle(document.querySelector(".current .body")).animationName';
  assert.equal(await run(animation), "enter");
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  assert.equal(await run(animation), "none");
});

test("the PDF has one page per slide", options, (t) => {
  const folder = temp(t);
  writeFileSync(join(folder, "deck.html"), render(deck));
  printPdf(browser!, join(folder, "deck.html"), join(folder, "deck.pdf"));
  assert.equal(readFileSync(join(folder, "deck.pdf"), "latin1").match(/\/Type\s*\/Page\b/g)?.length, 4);
});
