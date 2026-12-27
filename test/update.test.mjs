import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import HyperDHT from "hyperdht";
import { join } from "node:path";
import { publish, shipped, startUpdates } from "../src/release.js";
import { startSite } from "../src/site.js";
import { ok, call, openBrowser, step, until } from "./help.mjs";

const project = join(import.meta.dirname, ".."), TOP = ["README.md", "START HERE.txt", "Start Moonlight.command", "Start Moonlight.bat", "package.json", "package-lock.json", "start.mjs"];
function copy(to, version, from = project) {
  mkdirSync(to);
  for (const name of [...TOP, "src", "public"]) cpSync(join(from, name), join(to, name), { recursive: true });
  symlinkSync(join(project, "node_modules"), join(to, "node_modules"));
  const pack = JSON.parse(readFileSync(join(to, "package.json")));
  writeFileSync(join(to, "package.json"), JSON.stringify({ ...pack, version }));
  const lock = JSON.parse(readFileSync(join(to, "package-lock.json")));
  lock.version = lock.packages[""].version = version;
  writeFileSync(join(to, "package-lock.json"), JSON.stringify(lock));
}
const walk = (root, dir = "") => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((item) => (item.name === "node_modules" ? [] : item.isDirectory() ? walk(root, join(dir, item.name)) : [join(dir, item.name)]));
function run(root, folder, port, key) {
  const child = spawn(process.execPath, ["start.mjs", folder, String(port)], { cwd: root, env: { ...process.env, MOONLIGHT_RELEASE_KEY: key, MOONLIGHT_OPEN: "", CLAUDECODE: "" } });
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
  const second = { url: site.url, key: (await (await ok(site, "account-add")).json()).key, state: null };
  await ok(second, "name", { name: "Studio" });
  await watch(second);
  await until(() => second.state?.update?.state === "available", "its second account shows the release too");
  await ok(second, "update-install");
  await until(() => site.code !== null, "the release is installed, and the old copy stopped by itself");
  assert.equal(JSON.parse(readFileSync(join(old, "package.json"))).version, "0.0.2");
  assert.ok(readFileSync(join(old, "public", "page.js"), "utf8").endsWith("window.releaseMark = 2;\n"));
  assert.ok(existsSync(join(old, "src", "added.js")) && !existsSync(join(old, "src", "stale.js")) && !existsSync(join(old, "outside.txt")));
  assert.ok(!existsSync(join(old, ".setup-again")) && !existsSync(join(folder, "staged")));
  assert.equal(site.code, 75);
  const key = site.key;
  site = run(old, folder, port, out.key);
  await until(() => site.key, "the copy started again");
  assert.equal(site.key, second.key, "on the account open last");
  site.key = key;
  await watch(second);
  await until(() => second.state?.name === "Studio" && second.state.update?.version === "0.0.2", "its second account is on the new version");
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

test("an install with no one to fetch from says so, can be cancelled, and finishes from another copy", { timeout: 600_000 }, async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "moonlight-test-")), next = join(tmp, "next"), roots = ["first", "second"].map((name) => join(tmp, name)), closing = [];
  t.after(async () => { for (const close of closing) await close(); rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
  copy(next, "0.0.2");
  for (const root of roots) copy(root, "0.0.1");
  const out = await publish({ store: join(tmp, "store"), root: next, files: walk(next) });
  let published = true;
  closing.push(() => published && out.close());
  const start = async (root, folder, serve) => {
    const seen = [];
    const made = await startUpdates({ folder: join(tmp, folder), root, key: out.key, version: "0.0.1", serve, quietAfter: 2000, changed: () => seen.push(made?.view()) });
    let running = true;
    const stop = async () => { if (running) { running = false; await made.stop(); } };
    closing.push(stop);
    return { ...made, seen, stop };
  };
  const first = await start(roots[0], "one", true), second = await start(roots[1], "two", false);
  await until(() => first.view().state === "available" && second.view().state === "available", "both copies see the release", 270);
  await first.install();
  assert.equal(first.view().state, "restart");
  const shares = first.seen.filter((v) => v?.state === "installing").map((v) => v.share);
  step(`the first copy's progress: ${shares.join(" ")}`);
  assert.ok(shares.length > 10 && shares[0] === 0 && shares.at(-1) === 100 && shares.every((share, i) => !i || share >= shares[i - 1]), shares.join(" "));
  await first.stop();
  await out.close();
  published = false;
  step("the publisher and the first copy are gone");
  const stuck = second.install();
  await until(() => second.view().waiting, "the second copy says it is waiting");
  assert.equal(second.view().state, "installing");
  second.cancel();
  await stuck;
  assert.deepEqual([second.view().state, second.view().trouble], ["available", undefined]);
  assert.equal(JSON.parse(readFileSync(join(roots[1], "package.json"))).version, "0.0.1");
  step("cancelled, and still on the old version");
  const again = second.install();
  await until(() => second.view().waiting, "it waits again");
  const back = await startUpdates({ folder: join(tmp, "one"), root: roots[0], key: out.key, version: "0.0.2", serve: true });
  closing.push(() => back.stop());
  await Promise.race([again, new Promise((_, no) => setTimeout(() => no(new Error("never: the second copy fetched the update from the first")), 270_000).unref())]);
  step("the second copy installed it from the first, with the publisher gone");
  assert.equal(second.view().state, "restart");
  assert.equal(JSON.parse(readFileSync(join(roots[1], "package.json"))).version, "0.0.2");
});

const lookAtCard = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const marker = await find(() => document.querySelector(".behind:not([hidden])"), "the update marker"), marked = [], mark = () => { if (marked.at(-1) !== marker.textContent) marked.push(marker.textContent); };
  for (const name of ["Home", "Messages", "Search", "Contacts", "Profile", "Privacy", "Settings", "Home"]) {
    [...document.querySelectorAll("nav button")].find((b) => b.textContent === name).click();
    if (!marker.offsetParent) throw new Error(`no update marker on ${name}`);
  }
  const [turn] = marker.querySelector(".star").getAnimations(), star = () => { const { scale, rotate } = getComputedStyle(marker.querySelector(".star")); return [Number(scale), Math.round(parseFloat(rotate))]; };
  turn.pause();
  const beckons = [0, 3000, 4680].map((at) => { turn.currentTime = at; return star(); });
  turn.play();
  mark();
  marker.click();
  const card = await find(() => document.querySelector(".update button") && document.querySelector(".update"), "the update card"), seen = [];
  const look = () => { mark(); const bar = card.querySelector(".bar"); seen.push([card.dataset.phase, card.querySelector(".title").textContent, card.querySelector(".say").textContent, card.querySelector(".share").textContent, bar.offsetHeight > 0, card.querySelector(".act").textContent, getComputedStyle(card.querySelector(".orbit")).animationName, card.isConnected]); };
  const press = () => { card.querySelector("button").click(); look(); };
  const reach = async (phase, share = "") => { await find(() => card.dataset.phase === phase && card.querySelector(".share").textContent === share, `${phase} ${share}`); look(); };
  look();
  if (document.querySelector("nav [aria-current]")?.textContent !== "Settings") throw new Error("the update marker did not open Settings");
  await reach("installing", "40%");
  await reach("waiting", "40%");
  press();
  await reach("available");
  press();
  await reach("restarting");
  return { seen, marked, beckons };
};

test("the update marker opens Settings and starts the update, and its card answers each press at once, shows how far it has got, and restarts by itself", { timeout: 270_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8890) + 2;
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), name: "Rowan", hidden: true, people: {} }));
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  let state = { version: "0.0.1", state: "available", next: "0.0.2", notes: "Made-up notes." }, tell, tries = 0, stopped, restarts = 0;
  const set = (more) => { state = { version: "0.0.1", next: "0.0.2", ...more }; tell(); };
  const install = async () => {
    await pause(400);
    if (tries++) return set({ state: "restart" });
    const cancelled = new Promise((done) => { stopped = done; });
    set({ state: "installing", share: 40, waiting: false });
    await pause(400);
    set({ state: "installing", share: 40, waiting: true });
    await cancelled;
    set({ state: "available" });
  };
  const site = await startSite({ folder, port, restart: () => { restarts++; }, updates: async (changed) => { tell = changed; return { view: () => state, install, cancel: () => stopped(), serve() {}, async stop() {} }; } });
  t.after(async () => { await site.stop(); rmSync(folder, { recursive: true }); });
  const open = await openBrowser(t, 1280, 900);
  const { seen, marked, beckons } = await open(`${site.url}/#key=${site.key}`, lookAtCard);
  for (const line of seen) step(JSON.stringify(line));
  const at = (phase, say, share, bar, key) => [phase, "Version 0.0.2", say, share, bar, key, { installing: "turn", restarting: "turn", waiting: "tw" }[phase] ?? "none", true];
  assert.deepEqual(marked, ["Update to 0.0.2", "Updating 0%", "Updating 40%", "Update to 0.0.2", "Updating 0%", "Restarting"]);
  assert.deepEqual(beckons, [[1, 0], [1, 0], [1.7, 90]], "the star rests, then grows and turns");
  assert.deepEqual(seen, [
    at("installing", "Downloading", "0%", true, "Cancel"),
    at("installing", "Downloading", "40%", true, "Cancel"),
    at("waiting", "Waiting for someone who has it", "40%", true, "Cancel"),
    at("waiting", "Waiting for someone who has it", "40%", true, "Cancel"),
    at("available", "Ready", "", false, "Install"),
    at("installing", "Downloading", "0%", true, "Cancel"),
    at("restarting", "Restarting", "", true, ""),
  ]);
  await until(() => restarts === 1, "it restarts once");
});

for (const [n, [what, before, file, was]] of [
  ["a page from before accounts", "f8effe6", "site.js", "await quieten(); closePage();"],
  ["this version's page", null, "accounts.js", "await stopUpdates(); close();"],
].entries()) test(`${what} opens again after an update, however slowly the old copy closes`, { timeout: 450_000 }, async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8890) + 10 + n, old = join(tmp, "old"), next = join(tmp, "next"), folder = join(tmp, "data");
  let from = project;
  if (before) { from = join(tmp, "before"); mkdirSync(from); execFileSync("tar", ["-x", "-C", from], { input: execFileSync("git", ["-C", project, "archive", before], { maxBuffer: 200_000_000 }) }); }
  copy(old, "0.0.1", from); copy(next, "0.0.2");
  const change = (root, name, a, b) => { const at = join(root, name), text = readFileSync(at, "utf8"); assert.equal(text.split(a).length, 2, a); writeFileSync(at, text.replace(a, () => b)); };
  change(old, join("src", file), was, was.replace(/(\w+\(\);)$/, "await new Promise((done) => setTimeout(done, 5000)); $1"));
  change(next, join("public", "page.js"), "const HERE = ", `await fetch("/api/name", { method: "POST", headers: { authorization: "Bearer " + localStorage.getItem("key") }, body: '{"name":"Opened"}' });\nconst HERE = `);
  const out = await publish({ store: join(tmp, "store"), root: next, files: walk(next) }), named = () => JSON.parse(readFileSync(join(folder, "data.json"))).name;
  let site = run(old, folder, port, out.key);
  t.after(async () => { const gone = site.child.exitCode === null && site.child.signalCode === null && new Promise((done) => site.child.once("exit", done)); site.child.kill(); await gone; await out.close(); rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
  await until(() => site.key, "the old copy started");
  await ok(site, "name", { name: "Rowan" });
  await watch(site);
  await until(() => site.state?.update?.state === "available", "it sees the release", 270);
  const browser = await openBrowser(t, 900, 700);
  await browser(`${site.url}/#key=${site.key}`, `async () => { while (!document.querySelector("nav")) await new Promise((done) => setTimeout(done, 100)); }`);
  await ok(site, "update-install");
  await until(() => site.code !== null, "the old copy closed");
  assert.deepEqual([site.code, named()], [75, "Rowan"]);
  site = run(old, folder, port, out.key);
  await until(() => named() === "Opened", "the page opens on the new version", 60);
});
