import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import HyperDHT from "hyperdht";
import { join } from "node:path";
import { publish, shipped, startUpdates } from "../src/release.js";
import { startSite } from "../src/site.js";
import { ok, call, step, until } from "./help.mjs";

const project = join(import.meta.dirname, ".."), TOP = ["README.md", "START HERE.txt", "Start Moonlight.command", "Start Moonlight.bat", "package.json", "package-lock.json", "start.mjs"];
function copy(to, version) {
  mkdirSync(to);
  for (const name of [...TOP, "src", "public"]) cpSync(join(project, name), join(to, name), { recursive: true });
  symlinkSync(join(project, "node_modules"), join(to, "node_modules"));
  const pack = JSON.parse(readFileSync(join(to, "package.json")));
  writeFileSync(join(to, "package.json"), JSON.stringify({ ...pack, version }));
  const lock = JSON.parse(readFileSync(join(to, "package-lock.json")));
  lock.version = lock.packages[""].version = version;
  writeFileSync(join(to, "package-lock.json"), JSON.stringify(lock));
}
const walk = (root, dir = "") => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((item) => (item.name === "node_modules" ? [] : item.isDirectory() ? walk(root, join(dir, item.name)) : [join(dir, item.name)]));
function run(root, folder, port, key) {
  const child = spawn(process.execPath, ["start.mjs", folder, String(port)], { cwd: root, env: { ...process.env, MOONLIGHT_RELEASE_KEY: key, MOONLIGHT_OPEN: "" } });
  const site = { url: `http://127.0.0.1:${port}`, key: null, state: null, code: null, child };
  child.stdout.on("data", (text) => { site.key ??= /#key=(\S+)/.exec(String(text))?.[1] ?? null; });
  child.stderr.on("data", (text) => process.stderr.write(text));
  child.on("exit", (code) => { site.code = code; });
  return site;
}
async function watch(site) {
  const r = await fetch(`${site.url}/api/live`, { headers: { authorization: `Bearer ${site.key}` } });
  (async () => { let rest = ""; for await (const part of r.body.pipeThrough(new TextDecoderStream())) { const lines = (rest + part).split("\n"); rest = lines.pop(); if (lines.length) site.state = JSON.parse(lines.at(-1)); } })().catch(() => {});
}

test("a copy installs a release its publisher signed, and restarts on it", { timeout: 450_000 }, async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8890);
  const old = join(tmp, "old"), next = join(tmp, "next"), folder = join(tmp, "data");
  copy(old, "0.0.1"); copy(next, "0.0.2");
  writeFileSync(join(old, "src", "stale.js"), "export default 1;\n");
  writeFileSync(join(next, "src", "added.js"), "export default 2;\n");
  appendFileSync(join(next, "public", "page.js"), "\nwindow.releaseMark = 2;\n");
  writeFileSync(join(next, "outside.txt"), "not shipped");
  const out = await publish({ store: join(tmp, "store"), root: next, files: [...walk(next), "../escape.txt"], notes: "Made-up notes." });
  let site = run(old, folder, port, out.key);
  t.after(async () => { const gone = site.child.exitCode === null && site.child.signalCode === null && new Promise((done) => site.child.once("exit", done)); site.child.kill(); await gone; await out.close(); rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
  step(`published ${out.version} under ${out.key.slice(0, 8)}`);
  await until(() => site.key, "the old copy started");
  await watch(site);
  await until(() => site.state?.update?.state === "available", "the old copy sees the release", 270);
  assert.deepEqual([site.state.update.version, site.state.update.next, site.state.update.notes], ["0.0.1", "0.0.2", "Made-up notes."]);
  assert.equal((await call(site, "update-restart")).status, 409);
  await ok(site, "update-install");
  await until(() => site.state.update.state === "restart", "the release is installed");
  assert.equal(JSON.parse(readFileSync(join(old, "package.json"))).version, "0.0.2");
  assert.ok(readFileSync(join(old, "public", "page.js"), "utf8").endsWith("window.releaseMark = 2;\n"));
  assert.ok(existsSync(join(old, "src", "added.js")) && !existsSync(join(old, "src", "stale.js")) && !existsSync(join(old, "outside.txt")));
  assert.ok(!existsSync(join(old, ".setup-again")) && !existsSync(join(folder, "staged")));
  await ok(site, "update-restart");
  await until(() => site.code !== null, "the old copy stopped");
  assert.equal(site.code, 75);
  const key = site.key;
  site = run(old, folder, port, out.key);
  await until(() => site.key, "the copy started again");
  assert.equal(site.key, key);
  await watch(site);
  await until(() => site.state?.update?.state === "current", "it runs the new version and has nothing to install", 270);
  assert.equal(site.state.update.version, "0.0.2");
  assert.ok((await (await fetch(`${site.url}/page.js`)).text()).endsWith("window.releaseMark = 2;\n"));
  await assert.rejects(publish({ store: join(tmp, "store2"), root: next, files: [] }).then(async (o) => { await o.close(); await publish({ store: join(tmp, "store2"), root: next, files: [] }); }), /isn't newer/);
  assert.deepEqual(["src/a.js", "public/x/y.png", "start.mjs", "../x", "src/../../x", "/etc/x", "node_modules/a.js", "tools/publish.mjs", "src\\x"].map(shipped), [true, true, true, false, false, false, false, false, false]);
});

test("a hidden copy stops announcing that it holds updates", { timeout: 450_000 }, async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8890) + 1, root = join(tmp, "next");
  copy(root, "0.0.2");
  const out = await publish({ store: join(tmp, "store"), root, files: walk(root) });
  let updater = null;
  const site = await startSite({ folder: join(tmp, "data"), port, updates: async (changed, serve) => (updater = await startUpdates({ folder: join(tmp, "data"), root, key: out.key, version: "0.0.2", changed, serve })) });
  t.after(async () => { await site.stop(); await out.close(); rmSync(tmp, { recursive: true, force: true }); });
  await until(() => updater?.announcing(), "a visible copy announces");
  const dht = new HyperDHT();
  t.after(() => dht.destroy());
  const reach = () => new Promise((done) => {
    const socket = dht.connect(updater.peer), end = (opened) => { clearTimeout(timer); socket.destroy(); done(opened); }, timer = setTimeout(() => end(false), 12_000);
    socket.on("open", () => end(true)); socket.on("error", () => end(false));
  });
  let reached = false;
  for (const end = Date.now() + 40_000; !reached && Date.now() < end;) reached = await reach();
  assert.ok(reached, "never: a visible copy answers a direct connection");
  step("a visible copy answers a direct connection");
  await ok(site, "hide", { on: true });
  await until(() => !updater.announcing(), "a hidden copy does not");
  assert.equal(await reach(), false);
  step("a hidden copy does not answer a direct connection");
  await ok(site, "hide", { on: false });
  await until(() => updater.announcing(), "it announces again once visible");
  const quiet = await startUpdates({ folder: join(tmp, "quiet"), root: join(tmp, "nowhere"), key: out.key, version: "0.0.1", serve: false });
  t.after(() => quiet.stop());
  await until(() => quiet.view().state === "available", "a copy that never announces still finds the release", 180);
  assert.equal(quiet.announcing(), false);
});
