import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startAccounts } from "../src/accounts.js";
import { makeAgentFolder } from "../src/agent-folder.js";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { crowd } from "./crowd.mjs";
import { fakeCloudflare, TOKEN } from "./fake-cloudflare.mjs";
import { call, ok, openBrowser, openPage, step, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 16900), ROOT = join(import.meta.dirname, ".."), BEFORE = "f3dce94", about = { page: { title: "", text: "Made up" }, topics: [] };
const folders = [], place = () => { const at = mkdtempSync(join(tmpdir(), "moonlight-test-")); folders.push(at); return at; };
after(() => { for (const at of folders) rmSync(at, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
const knows = (name, more = {}) => ({ name, text: "", mayPhoto: true, messages: [], ...more });
const put = (folder, name, more = {}) => { mkdirSync(folder, { recursive: true }); const data = { ownerKey: randomUUID(), name, people: {}, ...more }; writeFileSync(join(folder, "data.json"), JSON.stringify(data)); return data.ownerKey; };
const says = (texts) => texts.map((text, i) => ({ mine: false, id: randomUUID(), text, at: Date.now() - (texts.length - i) * 60_000 }));
const as = (site, key) => ({ url: site.url, key });
const refused = async (one, action, body, status) => { const r = await call(one, action, body); assert.equal(r.status, status, action); return (await r.json()).error; };
async function program(t, port, folder, more = {}) {
  const site = await startAccounts({ folder, port, limits: { battery: async () => false }, ...more });
  let running = true;
  const stop = async () => { if (running) { running = false; await site.stop(); } };
  t.after(stop);
  return { site, stop, named: (name) => site.all().find((one) => one.view().name === name) };
}
async function live(one) {
  const seen = { state: null }, r = await fetch(`${one.url}/api/live`, { headers: { authorization: `Bearer ${one.key}` } });
  (async () => { let rest = ""; for await (const part of r.body.pipeThrough(new TextDecoderStream())) { const lines = (rest + part).split("\n"); rest = lines.pop(); if (lines.length) seen.state = JSON.parse(lines.at(-1)); } })().catch(() => {});
  return seen;
}

describe("several accounts", { concurrency: 3 }, () => {
  test("two accounts register different usernames with one Cloudflare account, and giving one up leaves the other", { timeout: 120_000 }, async (t) => {
    const fake = await fakeCloudflare(t), make = await crowd(t, PORT, undefined, { cloudflare: fake.url, pagesFrom: `${fake.url}/site` });
    const rowan = await make("Rowan", about), mirren = await make("Mirren", about), mine = (one) => one.site.view().username;
    await rowan.do("username-reserve", { name: "rowan", token: TOKEN });
    await mirren.do("username-reserve", { name: "mirren", token: TOKEN });
    await until(() => [rowan, mirren].every((one) => mine(one).state === "on"), "both usernames are online");
    step(JSON.stringify([...fake.projects].map(([id, one]) => [id, one.account, one.subdomain])));
    assert.deepEqual([...fake.projects.keys()], ["moonlight-rowan", "moonlight-mirren"]);
    assert.equal(new Set([...fake.projects.values()].map((one) => one.account)).size, 1, "in one Cloudflare account");
    assert.equal((await call(mirren.site, "username-reserve", { name: "rowan", sure: true })).status, 400, "neither can take the other's");
    await rowan.do("username-give-up", { name: "rowan" });
    assert.deepEqual([[...fake.projects.keys()], mine(mirren).name, mine(mirren).state], [["moonlight-mirren"], "mirren", "on"]);
  });

  test("both accounts are online while one is open, take messages and calls, and an update waits for a call in either", { timeout: 450_000 }, async (t) => {
    const folder = place(), [rowan, studio, fergus] = [await newKeys(), await newKeys(), await newKeys()];
    put(folder, "Rowan", { me: rowan, people: { [fergus.pub]: knows("Fergus") } });
    put(join(folder, "accounts", "2"), "Studio", { me: studio, people: { [fergus.pub]: knows("Fergus") } });
    const friendAt = place();
    put(friendAt, "Fergus", { me: fergus, broadcast: true, people: { [rowan.pub]: knows("Rowan"), [studio.pub]: knows("Studio") } });
    let ready = false, tell = () => {}, started = 0, restarts = 0;
    const updates = async (changed) => { started++; tell = changed; return { view: () => (ready ? { state: "restart", version: "0.0.1", next: "0.0.2" } : { state: "current", version: "0.0.1" }), install: async () => {}, cancel() {}, serve() {}, stop: async () => {} }; };
    const { site, named } = await program(t, PORT + 20, folder, { updates, restart: () => { restarts++; } }), friend = await startSite({ folder: friendAt, port: PORT + 22 });
    t.after(() => friend.stop());
    await openPage(friend);
    assert.deepEqual(site.all().map((one) => one.view().state), ["offline", "offline"], "nothing is open yet");
    const page = await live(named("Rowan")), other = named("Studio"), seen = (name) => friend.view().people.find((p) => p.name === name);
    await until(() => seen("Rowan").online && seen("Studio").online, "the friend sees both online", 240);
    await ok(friend, "message", { key: studio.pub, text: "For the studio" });
    await ok(friend, "message", { key: rowan.pub, text: "For Rowan" });
    const listed = () => page.state?.accounts.find((one) => one.name === "Studio");
    await until(() => listed()?.chats[0]?.unread === 1 && page.state.people[0].messages.length === 1, "Rowan's page has Rowan's message and counts the studio's");
    assert.deepEqual([page.state.people[0].messages[0].text, other.view().people[0].messages.map((m) => m.text), listed().chats.map(({ name, unread }) => [name, unread])], ["For Rowan", ["For the studio"], [["Fergus", 1]]]);
    assert.ok(!JSON.stringify(page.state).includes("For the studio"), "never what it says");

    const browser = await openBrowser(t, 390, 844);
    await browser(`${site.url}/#key=${named("Rowan").key}`, `async () => { while (!localStorage.getItem("key")) await new Promise((done) => setTimeout(done, 50)); localStorage.setItem("alerts", "1"); }`);
    await browser.shut();
    const told = browser(site.url, `async () => {
      const said = [], find = async (pick, what) => { for (let i = 0; i < 300; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error("never: " + what); };
      window.Notification = class { static permission = "granted"; constructor(title, { body }) { said.push([title, body]); } close() {} };
      await find(() => document.querySelector("nav button.me") && document.querySelector("nav .badge.narrow")?.textContent === "1", "the studio's count");
      await fetch("/api/broadcast", { method: "POST", headers: { authorization: "Bearer " + localStorage.getItem("key") }, body: '{"on":true}' });
      await find(() => said.length, "an alert");
      const bar = await find(() => document.querySelector(".callbar"), "the call");
      return { said, bar: bar.querySelector(".grow").innerText.split("\\n").filter(Boolean), keys: [...bar.querySelectorAll("button")].map((one) => one.textContent.trim() || one.getAttribute("aria-label")) };
    }`);
    await until(() => named("Rowan").view().broadcast, "a browser is on Rowan, listening");
    await ok(friend, "message", { key: studio.pub, text: "Are you there?" });
    await until(() => listed()?.chats[0]?.unread === 2, "a second message for the studio");
    await ok(friend, "call-start", { key: studio.pub });
    await until(() => listed()?.call?.state === "in", "Rowan's page hears the studio's call");
    assert.deepEqual([listed().call.name, page.state.call], ["Fergus", null]);
    assert.equal(await refused(named("Rowan"), "call-start", { key: fergus.pub }, 409), "You're on a call");
    const alerts = await told;
    step(JSON.stringify(alerts));
    assert.deepEqual(alerts, { said: [["Moonlight · Studio", "New message from Fergus"]], bar: ["Fergus", "Calling Studio"], keys: ["Switch", "Decline"] });
    ready = true;
    tell();
    await until(() => page.state.update.state === "restart" && other.view().update.state === "restart", "both accounts show the update");
    await ok(named("Rowan"), "update-install");
    assert.equal(await refused(named("Rowan"), "update-restart", {}, 409), "Restarts after your call");
    await new Promise((done) => setTimeout(done, 1500));
    assert.equal(restarts, 0, "it waits for the studio's call");
    await ok(other, "call-end", { call: other.view().call.id });
    await until(() => restarts, "it restarts once the call ends");
    await new Promise((done) => setTimeout(done, 1500));
    assert.deepEqual([restarts, started], [1, 1], "once, from one updater");
  });

  test("one account's key opens nothing of another's, and a phone sees its own account alone", { timeout: 120_000 }, async (t) => {
    const folder = place(), friend = await newKeys(), held = randomUUID(), hash = (key) => createHash("sha256").update(key).digest("base64url");
    put(folder, "Rowan", { me: await newKeys(), phones: [{ id: "one", hash: hash("made-up-phone"), at: 1 }] });
    const file = { id: held, type: "application/pdf", name: "plan.pdf", size: 4, have: true };
    put(join(folder, "accounts", "2"), "Studio", { me: await newKeys(), people: { [friend.pub]: knows("Isla", { messages: [{ mine: true, id: randomUUID(), text: "Private plan", at: 1, media: file }] }) } });
    mkdirSync(join(folder, "accounts", "2", "media"), { recursive: true });
    writeFileSync(join(folder, "accounts", "2", "media", held), "plan");
    const { site, named } = await program(t, PORT + 40, folder), rowan = named("Rowan"), studio = named("Studio"), phone = as(site, "made-up-phone");
    const [mine, its, small] = [await live(rowan), await live(studio), await live(phone)];
    await until(() => mine.state && its.state && small.state, "three pages are open");
    assert.ok(JSON.stringify(its.state).includes("Private plan") && !JSON.stringify([mine.state, small.state]).includes("Private plan"));
    assert.deepEqual([small.state.name, small.state.accounts], ["Rowan", undefined]);
    for (const action of ["account-add", "account-key", "account-face", "account-cancel"]) await refused(phone, action, { id: "2" }, 403);
    await refused(rowan, "media-get", { key: friend.pub, id: held }, 404);
    await refused(rowan, "file-open", { key: friend.pub, id: held }, 404);
    const { url } = await (await ok(studio, "file-open", { key: friend.pub, id: held })).json();
    assert.equal(await (await fetch(`${site.url}${url}`)).text(), "plan", "a file link finds its own account");
    await refused(as(site, "nobody"), "account-add", {}, 401);
    const opened = await fetch(`${site.url}/open/${studio.ticket()}`, { redirect: "manual" });
    assert.deepEqual([opened.status, opened.headers.get("location")], [303, `/#key=${studio.key}`], "and so does a ticket");
    assert.equal(site.key, small.state && [rowan, studio].find((one) => one.key === site.key).key);

    await ok(studio, "ai-switch", { on: true });
    const door = JSON.parse(readFileSync(join(folder, "accounts", "2", "ai.json")));
    assert.ok(!existsSync(join(folder, "ai.json")) && door.key !== studio.key, "only the studio's AI access is on");
    const said = await fetch(`${site.url}/api/ai`, { method: "POST", headers: { authorization: `Bearer ${door.key}` }, body: JSON.stringify({ tool: "catch_up", input: {} }) }), answer = await said.text();
    step(`AI access: ${said.status} ${answer.slice(0, 160)}`);
    assert.equal(said.status, 200);
    assert.ok(/Studio/.test(answer) && !/Rowan/.test(answer), "it reads the studio");
    assert.match(studio.view().ai.lines.code, /moonlight-studio .*accounts/);
  });

  test("the switcher switches, adds an account, borrows a token without showing it, and deletes one account alone", { timeout: 240_000 }, async (t) => {
    const fake = await fakeCloudflare(t), folder = place(), port = PORT + 60;
    put(folder, "Rowan", { me: await newKeys() });
    put(join(folder, "accounts", "2"), "Studio", { me: await newKeys(), people: { [(await newKeys()).pub]: knows("Isla", { messages: says(["One", "Two"]) }) } });
    const { site, named } = await program(t, port, folder, { cloudflare: fake.url, pagesFrom: `${fake.url}/site`, root: "/made/up/moonlight" });
    await ok(named("Rowan"), "username-reserve", { name: "rowan", token: TOKEN });
    const open = await openBrowser(t, 390, 844);
    const help = `const wait = (ms) => new Promise((done) => setTimeout(done, ms));
      const find = async (pick, what) => { for (let i = 0; i < 200; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error("never: " + what); };
      const button = (label) => find(() => [...document.querySelectorAll("button")].find((b) => b.getClientRects().length && !b.disabled && [b.textContent.trim(), b.getAttribute("aria-label")].includes(label)), label);
      const nav = (label) => find(() => [...document.querySelectorAll("nav button")].find((b) => b.getClientRects().length && b.textContent.includes(label)), label);
      const rows = () => [...document.querySelectorAll("dialog[open] .account")].map((row) => [row.querySelector("strong").textContent, row.querySelector(".badge")?.textContent ?? "", row.hasAttribute("aria-current")]);
      const accounts = async () => { (await nav("Profile")).click(); (await find(() => [...document.querySelectorAll("button.me")].find((b) => b.getClientRects().length), "the account button")).click(); await find(() => document.querySelector("dialog[open] .account"), "the accounts"); };
      const later = (press) => { setTimeout(() => press.click(), 50); };`;
    const page = async (url, work) => { await open.shut(); return open(url, `async () => { ${help} ${work} }`); };

    const first = await page(`${site.url}/#key=${named("Rowan").key}`, `const badge = (await nav("Profile")).querySelector(".badge")?.textContent; await accounts(); const seen = { badge, rows: rows(), fits: document.documentElement.scrollWidth <= innerWidth }; later([...document.querySelectorAll(".account")][1]); return seen;`);
    step(JSON.stringify(first));
    assert.deepEqual(first, { badge: "2", rows: [["Rowan", "", true], ["Studio", "2", false], ["Add account", "", false]], fits: true });
    await until(() => named("Studio").watched(), "the page moved to the studio");
    const second = await page(site.url, `await accounts(); const seen = rows(); document.querySelector("dialog[open] [aria-label=Close]").click(); (await button("Register username")).click();
      const from = await find(() => document.querySelector("select[name=from]"), "the token choice"), name = document.querySelector("[name=username]");
      const told = { seen, choices: [...from.options].map((one) => one.text), asks: Boolean(document.querySelector("[name=token]")), shown: document.documentElement.innerHTML.includes(${JSON.stringify(TOKEN)}) };
      name.value = "studio"; (await button("Register")).click(); await find(() => document.querySelector(".handle")?.textContent === "@studio", "@studio"); return told;`);
    step(JSON.stringify(second));
    assert.deepEqual(second, { seen: [["Rowan", "", false], ["Studio", "", true], ["Add account", "", false]], choices: ["From Rowan", "New token"], asks: false, shown: false });
    assert.deepEqual([...fake.projects.keys()], ["moonlight-rowan", "moonlight-studio"]);
    assert.ok(!JSON.stringify(named("Studio").view()).includes(TOKEN) && !JSON.stringify((await live(named("Studio"))).state).includes(TOKEN));

    await page(site.url, `await accounts(); later([...document.querySelectorAll(".account")].at(-1));`);
    await until(() => site.all().length === 3 && site.all()[2].watched(), "a new account is open");
    const third = await page(site.url, `const name = await find(() => document.querySelector("[name=name]"), "the welcome"); name.value = "Market"; (await button("Continue")).click(); await nav("Privacy"); await accounts(); return rows().map((one) => one[0]);`);
    assert.deepEqual(third, ["Rowan", "Studio", "Market", "Add account"]);
    await page(site.url, `await accounts(); later([...document.querySelectorAll(".account")].at(-1));`);
    await until(() => site.all().length === 4 && site.all()[3].watched(), "a fourth is open");
    await page(site.url, `later(await button("Cancel"));`);
    await until(() => site.all().length === 3, "and cancelled");

    const gone = await page(`${site.url}/#key=${named("Rowan").key}`, `(await nav("Privacy")).click(); (await button("Settings")).click(); (await button("Delete this account")).click();
      const sheet = await find(() => document.querySelector("dialog[open]"), "the pop-up"), name = sheet.querySelector("[name=confirm]"); name.value = "Rowan"; name.dispatchEvent(new Event("input")); sheet.querySelector(".red").click();
      await find(() => /The account is deleted/.test(document.body.innerText), "the end"); const seen = { bin: document.querySelectorAll(".box .any").length, next: [...document.querySelectorAll(".acts .btn")].map((one) => one.textContent) }; later(await button("Open Studio")); return seen;`);
    assert.deepEqual(gone, { bin: 0, next: ["Open Studio"] });
    await until(() => named("Studio")?.watched() && site.all().length === 2, "the studio is open and Rowan is gone");
    assert.deepEqual([[...fake.projects.keys()], readdirSync(folder).filter((name) => name !== "last"), named("Studio").view().username.state, named("Studio").view().people[0].messages.length], [["moonlight-studio"], ["accounts"], "on", 2]);
    await until(() => readdirSync(join(folder, "accounts")).length === 2, "the cancelled account left nothing");
  });

  test("the last account to go takes the folder with it, and the others survive a restart without the first", { timeout: 120_000 }, async (t) => {
    const folder = place(), into = place(), port = PORT + 80;
    let over = false;
    put(folder, "Rowan", { me: await newKeys() });
    const studio = put(join(folder, "accounts", "2"), "Studio", { me: await newKeys() }), before = await program(t, port, folder, { pagesIn: into });
    const told = await (await ok(before.named("Rowan"), "moonlight-delete", { name: "Rowan", keep: true })).json();
    assert.deepEqual([told.next.name, told.root, told.rest], ["Studio", undefined, null]);
    assert.ok(existsSync(join(told.copy, "data.json")) && !existsSync(join(told.copy, "accounts")), "the copy holds Rowan alone");
    await until(() => before.site.all().length === 1, "Rowan is gone");
    await before.stop();
    const now = await program(t, port, folder, { gone: () => { over = true; } });
    assert.deepEqual([now.site.all().map((one) => one.view().name), now.site.key], [["Studio"], studio]);
    await ok(now.named("Studio"), "moonlight-delete", { name: "Studio" });
    await until(() => over, "Moonlight ends");
    assert.equal(existsSync(folder), false);
  });

  test("a copy that can't be made leaves the last account's files where they are", { timeout: 120_000 }, async (t) => {
    const folder = place();
    let over = false;
    put(folder, "Rowan", { me: await newKeys() });
    const { site, named } = await program(t, PORT + 90, folder, { pagesIn: join(place(), "not", "there"), gone: () => { over = true; } });
    await refused(named("Rowan"), "moonlight-delete", { name: "Rowan", keep: true }, 507);
    await until(() => over && !site.all().length, "Moonlight ends");
    assert.equal(JSON.parse(readFileSync(join(folder, "data.json"))).name, "Rowan");
  });

  test("the agent's line names one account, and moves to another only at a start after that one is deleted", () => {
    const root = place(), folder = place(), room = join(folder, "accounts", "2"), serves = () => JSON.parse(readFileSync(join(root, ".mcp.json"))).mcpServers.moonlight.args[1];
    put(folder, "Rowan");
    put(room, "Studio");
    makeAgentFolder({ root, folder, account: folder });
    assert.equal(serves(), folder);
    rmSync(join(folder, "data.json"));
    const said = execFileSync(process.execPath, [join(ROOT, "src", "ai-mcp.mjs"), folder], { input: `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "catch_up", arguments: {} } })}\n` }).toString();
    assert.match(said, /AI access is off/);
    makeAgentFolder({ root, folder, account: room });
    assert.equal(serves(), room);
    assert.ok(JSON.parse(readFileSync(join(root, ".claude", "settings.json"))).permissions.deny.some((rule) => rule.startsWith("Read(") && rule.endsWith(`${folder}/**)`)), "every account's files stay shut");
  });

  test("a copy of 0.10.1 with one account carries on unchanged", { timeout: 240_000, skip: !existsSync(join(ROOT, ".git")) && "needs the git history, which holds 0.10.1" }, async (t) => {
    const old = place(), folder = join(place(), "data"), port = PORT + 100;
    execFileSync("tar", ["-x", "-C", old], { input: execFileSync("git", ["-C", ROOT, "archive", BEFORE], { maxBuffer: 200_000_000 }) });
    symlinkSync(join(ROOT, "node_modules"), join(old, "node_modules"));
    const run = async (root) => {
      const child = spawn(process.execPath, ["start.mjs", folder, String(port)], { cwd: root, env: { ...process.env, MOONLIGHT_OPEN: "", CLAUDECODE: "", MOONLIGHT_RELEASE_KEY: "none" } }), one = { url: `http://localhost:${port}`, key: null };
      child.stdout.on("data", (text) => { one.key ??= /#key=(\S+)/.exec(String(text))?.[1] ?? null; });
      child.stderr.on("data", (text) => process.stderr.write(text));
      one.stop = async () => { if (child.exitCode === null) { const gone = new Promise((done) => child.once("exit", done)); child.kill(); await gone; } };
      t.after(one.stop);
      await until(() => one.key, "it started");
      return one;
    };
    assert.equal(JSON.parse(readFileSync(join(old, "package.json"))).version, "0.10.1");
    const before = await run(old);
    await ok(before, "name", { name: "Rowan" });
    await ok(before, "post-create", { text: "Low tide", media: [] });
    await before.stop();
    const kept = JSON.parse(readFileSync(join(folder, "data.json"))), now = await run(ROOT), page = await live(now);
    await until(() => page.state, "the page is open");
    assert.deepEqual([now.key, page.state.name, page.state.posts.map((post) => post.text), page.state.accounts.length, existsSync(join(folder, "accounts"))], [before.key, "Rowan", ["Low tide"], 1, false]);
    await now.stop();
    const after = JSON.parse(readFileSync(join(folder, "data.json")));
    assert.deepEqual([after.me, after.ownerKey, after.posts, Object.keys(after).sort()], [kept.me, kept.ownerKey, kept.posts, [...Object.keys(kept), "followersRead", "parted", "pressed"].sort()]);
  });
});
