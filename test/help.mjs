import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { pairOfKeys } from "../src/holepunch.js";
import { derive, shared } from "../src/seal.js";

const t0 = Date.now();
export const step = (what) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${what}`);
export const call = (s, action, body = {}, type) => fetch(`${s.url}/api/${action}`, { method: "POST", headers: { authorization: `Bearer ${s.key}`, ...(type && { "content-type": type }) }, body: type ? body : JSON.stringify(body) });
export const ok = async (s, action, body, type) => { const r = await call(s, action, body, type); assert.equal(r.status, 200, `${action}: ${await r.clone().text()}`); return r; };
export async function until(ready, what, seconds = 120) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await ready()) return step(what);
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
  const tabs = new Set(), open = async (url, inPage) => {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    tabs.add(targetId);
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
  open.shut = async () => { for (const targetId of tabs) { tabs.delete(targetId); await send("Target.closeTarget", { targetId }); } };
  return open;
}

const pack = (value) => { const head = Buffer.from(JSON.stringify(value)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); return Buffer.concat([size, head]); };

export async function visitTo(net, mine, theirPub, visits, reply = () => ({ ok: true })) {
  const socket = await net.call(Buffer.from(visits, "base64url"), pairOfKeys(await derive(await shared(mine, theirPub), "visitor"))), waiting = new Map(), welcomed = Promise.withResolvers();
  let welcome = false;
  socket.on("data", (frame) => {
    if (!welcome) { welcome = true; return void welcomed.resolve(); }
    const value = JSON.parse(frame.subarray(4, 4 + frame.readUInt32BE(0)));
    if (value.type === "call") socket.write(pack({ type: "answer", id: value.id, ...reply(value) })); else waiting.get(value.id)?.(value);
  });
  socket.on("close", () => welcomed.reject(new Error("turned away")));
  socket.write(JSON.stringify({ visit: mine.pub }));
  await welcomed.promise;
  return { ask: (value, id = randomUUID()) => new Promise((answered) => { waiting.set(id, answered); socket.write(pack({ ...value, type: "call", id })); }), stop: () => socket.destroy() };
}

export async function lineTo(net, mine, theirPub, reply = () => [{ ok: true }]) {
  const secret = await shared(mine, theirPub), keys = async (label) => pairOfKeys(await derive(secret, label)), waiting = new Map();
  let socket = null, closes = 0;
  const link = net.link({ listens: mine.pub < theirPub, listener: await keys("listener"), caller: await keys("caller") }, (opened) => {
    socket = opened;
    opened.on("close", () => { closes++; if (socket === opened) socket = null; });
    opened.on("data", (frame) => {
      const end = 4 + frame.readUInt32BE(0), value = JSON.parse(frame.subarray(4, end));
      if (value.type === "call") { const [head, bytes = Buffer.alloc(0)] = reply(value); opened.write(Buffer.concat([pack({ type: "answer", id: value.id, ...head }), bytes])); }
      else if (value.type === "answer") waiting.get(value.id)?.({ ...value, bytes: frame.subarray(end), size: frame.length - end, whole: frame.length });
    });
  });
  return {
    stop: () => link.stop(),
    open: () => Boolean(socket),
    closes: () => closes,
    ask: (value, id = randomUUID()) => new Promise((answered) => { waiting.set(id, answered); socket.write(pack({ ...value, type: "call", id })); }),
  };
}

const box = (type, ...parts) => { const body = Buffer.concat(parts), head = Buffer.alloc(8); head.writeUInt32BE(body.length + 8); head.write(type, 4, "latin1"); return Buffer.concat([head, body]); };
const u32 = (...values) => { const bytes = Buffer.alloc(values.length * 4); values.forEach((value, i) => bytes.writeUInt32BE(value, i * 4)); return bytes; };

export function mp4(size, stray) {
  const picture = randomBytes(size), entry = box("avc1", Buffer.alloc(78), box("avcC", Buffer.from("made-up")));
  const made = (at) => Buffer.concat([box("ftyp", Buffer.from("isom0000isom")), box("moov", box("mvhd", Buffer.alloc(100)), box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", box("mdhd", Buffer.alloc(24)), box("hdlr", u32(0, 0), Buffer.from("vide"), Buffer.alloc(13)), box("minf", box("vmhd", Buffer.alloc(12)), box("stbl", box("stsd", u32(0, 1), entry), box("stts", u32(0, 1, 1, 1)), box("stsc", u32(0, 1, 1, 1, 1)), box("stsz", u32(0, size, 1)), box("stco", u32(0, 1, at))))))), box("mdat", picture, stray)]);
  const whole = made(0), at = whole.length - picture.length - stray.length;
  return { bytes: made(at), picture, at };
}
