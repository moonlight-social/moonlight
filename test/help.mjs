import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const t0 = Date.now();
export const step = (what) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${what}`);
export const call = (s, action, body = {}, type) => fetch(`${s.url}/api/${action}`, { method: "POST", headers: { authorization: `Bearer ${s.key}`, ...(type && { "content-type": type }) }, body: type ? body : JSON.stringify(body) });
export const ok = async (s, action, body, type) => { const r = await call(s, action, body, type); assert.equal(r.status, 200, `${action}: ${await r.clone().text()}`); return r; };
export async function until(ready, what, seconds = 120) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (ready()) return step(what);
  assert.fail(`never: ${what}`);
}
export async function openPage(s) {
  const stop = new AbortController();
  const r = await fetch(`${s.url}/api/live`, { headers: { authorization: `Bearer ${s.key}` }, signal: stop.signal });
  (async () => { for await (const _ of r.body); })().catch(() => {});
  return () => stop.abort();
}

const BROWSERS = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];

export async function openBrowser(t, width, height) {
  const program = BROWSERS.find((path) => path && existsSync(path));
  assert.ok(program, "Chrome or Chromium is installed, or CHROME names one");
  const profile = mkdtempSync(join(tmpdir(), "moonlight-look-"));
  const chrome = spawn(program, ["--headless=new", "--mute-audio", "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  t.after(async () => { const gone = new Promise((done) => chrome.once("exit", done)); chrome.kill(); await gone; rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); });
  const address = await new Promise((found, failed) => {
    let said = "";
    chrome.stderr.on("data", (part) => { said += part; const at = said.match(/DevTools listening on (ws:\S+)/); if (at) found(at[1]); });
    chrome.once("exit", () => failed(new Error(`the browser stopped: ${said}`)));
  });
  const line = new WebSocket(address), asked = new Map(), awaited = new Map();
  await new Promise((open) => line.addEventListener("open", open, { once: true }));
  line.addEventListener("message", (event) => { const answer = JSON.parse(event.data); (answer.id ? asked.get(answer.id) : awaited.get(answer.sessionId + answer.method))?.(answer); });
  const happens = (sessionId, method) => new Promise((done) => awaited.set(sessionId + method, done));
  const send = (method, params, sessionId) => new Promise((done, failed) => {
    const id = asked.size + 1;
    asked.set(id, (answer) => (answer.error ? failed(new Error(answer.error.message)) : done(answer.result)));
    line.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return async (url, inPage) => {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send("Page.enable", {}, sessionId);
    const loaded = happens(sessionId, "Page.loadEventFired");
    await send("Page.navigate", { url }, sessionId);
    await loaded;
    const ran = await send("Runtime.evaluate", { expression: `(${inPage})()`, awaitPromise: true, returnByValue: true }, sessionId);
    assert.equal(ran.exceptionDetails, undefined, ran.exceptionDetails?.exception?.description);
    return ran.result.value;
  };
}
