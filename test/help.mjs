import assert from "node:assert/strict";

const t0 = Date.now();
export const step = (what) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${what}`);
export const call = (s, action, body = {}, type) => fetch(`${s.url}/api/${action}`, { method: "POST", headers: { authorization: `Bearer ${s.key}`, ...(type && { "content-type": type }) }, body: type ? body : JSON.stringify(body) });
export const ok = async (s, action, body, type) => { const r = await call(s, action, body, type); assert.equal(r.status, 200, `${action}: ${await r.clone().text()}`); return r; };
export async function until(ready, what, seconds = 40) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (ready()) return step(what);
  assert.fail(`never: ${what}`);
}
// What the page does while it is open.
export async function openPage(s) {
  const stop = new AbortController();
  const r = await fetch(`${s.url}/api/live`, { headers: { authorization: `Bearer ${s.key}` }, signal: stop.signal });
  (async () => { for await (const _ of r.body); })().catch(() => {});
  return () => stop.abort();
}
