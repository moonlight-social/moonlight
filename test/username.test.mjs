import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isMeantAsHandle, isName, looksLike, readHandle, suggestName } from "../public/handle.js";
import { joinHolepunch } from "../src/holepunch.js";
import { b64, newKeys } from "../src/seal.js";
import { authorOf } from "../src/signed.js";
import { carries } from "../src/website.js";
import { crowd } from "./crowd.mjs";
import { ACCOUNT, fakeCloudflare, OTHER_ACCOUNT, OTHER_TOKEN, TOKEN } from "./fake-cloudflare.mjs";
import { call, lineTo, ok, openBrowser, openPage, step, until } from "./help.mjs";
import { page, websites } from "./websites.mjs";

const PORT = Number(process.env.PORT ?? 12400), HERE = fileURLToPath(new URL("..", import.meta.url));
const about = (text, more = {}) => ({ page: { title: "", text }, topics: [], ...more });
const mine = (one) => one.site.view().username, found = (one, name) => one.site.view().sought.find((o) => o.name === name);
const refused = async (one, action, body, status = 400) => { const r = await call(one.site, action, body); assert.equal(r.status, status, `${action} is refused`); return (await r.json()).error; };
const host = (name) => `moonlight-${name}.pages.dev`, theirs = (name) => `${OTHER_ACCOUNT}/moonlight-${name}`;
const made = (fake) => Object.fromEntries([...fake.projects].map(([id, one]) => [id, one.subdomain]));
const deleted = (fake) => fake.calls.filter((c) => c.method === "DELETE" && !c.path.includes("/deployments/")).map((c) => c.path);
const listAt = (fake, id) => fake.get(id, "/moonlight.json").bytes.toString();

async function start(t, port, more = {}, quick = {}) {
  const fake = await fakeCloudflare(t), make = await crowd(t, port, undefined, { cloudflare: fake.url, pagesFrom: `${fake.url}/site`, ...more });
  return { fake, make: (name, more, limits) => make(name, more, { ...quick, ...limits }) };
}
async function reserve(one, name, token = TOKEN) {
  await one.do("username-reserve", { name, token });
  await until(() => mine(one).name === name && mine(one).state === "on", `@${name} is online`);
}
async function look(one, text, state = "found") {
  await one.do("topic-add", { word: text });
  const name = readHandle(text);
  await until(() => found(one, name)?.state !== "looking", `${text} is looked up`);
  assert.equal(found(one, name).state, state, text);
  return found(one, name);
}
async function connect(asker, holder, name) {
  await until(() => asker.site.view().state === "online", "the asker is online");
  await asker.do("username-ask", { name });
  const who = asker.site.view().name;
  await until(() => holder.site.view().asking.some((o) => o.name === who), `${who} asks`, 240);
  await holder.do("accept", { pub: holder.site.view().asking.find((o) => o.name === who).pub });
  await until(() => asker.person(holder.key)?.online && holder.person(asker.key)?.online, "they connect", 240);
}

test("a username is told from a topic", () => {
  for (const text of ["@rowan", " @ROWAN ", "＠rowan", "https://moonlight-rowan.pages.dev", "moonlight-rowan.pages.dev/"]) assert.equal(readHandle(text), "rowan", text);
  for (const text of ["rowan", "film photography", "https://rowan.pages.dev", "https://moonlight-rowan.pages.dev.example.org", "https://moonlight-rowan.pages.dev/about"]) assert.equal(isMeantAsHandle(text), false, text);
  assert.deepEqual(["ro", "rowan-2", "r", "-rowan", "ro--wan", "rowan_2", "Rowan", "rоwan", "a".repeat(30), "a".repeat(31)].map(isName), [true, true, false, false, false, false, false, false, true, false]);
  assert.deepEqual(["moonlight", "m00nlight", "moon-light", "admin", "adm1n", "support", "rowan-support", "help", "helpful", "rowan-supporter"].map(isName), [true, false, false, false, false, false, false, false, true, true]);
  assert.deepEqual(["Moonlight", "Rowan"].map(suggestName), ["", "rowan"], "nobody is offered Moonlight's own name");
  assert.deepEqual(["Rowan Blake", "Zoë", "李雷", "Support"].map(suggestName), ["rowan-blake", "zoe", "", ""]);
  assert.deepEqual([["Rowan", "Rоwan"], ["Rowan", "R0wan"], ["Mirren", "Miren"], ["Morna", "Moma"], ["Rowan", "Fergus"], ["Ana", "Ann"]].map(([a, b]) => looksLike(a, b)), [true, true, true, true, false, false]);
});

test("a website's links are read whatever letters stand before them", () => {
  const link = `<a href="https://${host("rowan")}">Moonlight</a>`;
  for (const before of ["", "İ", "İ".repeat(40), "ẞ<P>İİ</P>"]) {
    assert.equal(carries(`<p>${before}</p>${link}`, ["rowan"]), true);
    assert.equal(carries(`<p>${before}</p>${link.replace("<a", '<A REL="UGC"')}`, ["rowan"]), false);
  }
});

describe("reserving", { concurrency: true }, () => {
  test("two people who reserve one name at once: Cloudflare gives it to one, and the other leaves nothing behind", { timeout: 300_000 }, async (t) => {
    const { fake, make } = await start(t, PORT), rowan = await make("Rowan", about("Photographs")), other = await make("Rowan", about("Boats"));
    assert.equal(await refused(rowan, "username-reserve", { name: "rowan" }), "That isn't a Cloudflare token");
    for (const [name, why] of [["r", "Use 2 to 30 letters a to z, numbers and single dashes"], ["ro_wan", "Use 2 to 30 letters a to z, numbers and single dashes"], ["support", "That name isn't available"]]) assert.equal(await refused(rowan, "username-reserve", { name, token: TOKEN }), why);
    assert.deepEqual(fake.calls, [], "nothing is asked of Cloudflare for a name nobody may have");
    const answers = await Promise.all([call(rowan.site, "username-reserve", { name: "rowan", token: TOKEN }), call(other.site, "username-reserve", { name: "rowan", token: OTHER_TOKEN })]);
    const said = await Promise.all(answers.map((r) => r.json()));
    step(JSON.stringify(said));
    const [won, lost] = answers[0].ok ? [rowan, other] : [other, rowan], [wonBy, lostBy] = answers[0].ok ? [ACCOUNT, OTHER_ACCOUNT] : [OTHER_ACCOUNT, ACCOUNT];
    assert.deepEqual(said.map((one) => one.error ?? "reserved").sort(), ["Taken", "reserved"]);
    assert.deepEqual([[...fake.projects.values()].map(({ account, subdomain }) => [account, subdomain]), deleted(fake)], [[[wonBy, host("rowan")]], [`/accounts/${lostBy}/pages/projects/moonlight-rowan`]]);
    assert.deepEqual([mine(won).handle, mine(lost).name, mine(lost).hasToken, lost.saved().username.begun], ["@rowan", "", false, undefined]);
    await until(() => mine(won).state === "on", "the winner's page is up");
    assert.deepEqual(await (await lost.do("username-reserve", { name: "rowan", token: lostBy === ACCOUNT ? TOKEN : OTHER_TOKEN })).json(), { looks: "taken" }, "a page that answers is told before anything is made");
    assert.equal(await refused(lost, "username-reserve", { name: "rowan", token: lostBy === ACCOUNT ? TOKEN : OTHER_TOKEN, sure: true }), "Taken", "and Cloudflare decides");
    assert.deepEqual([[...fake.projects.values()].map((one) => one.account), mine(won).state], [[wonBy], "on"]);
  });

  test("a project that was there before is never deleted or written over, and one that Moonlight began is finished", { timeout: 300_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 5), before = (id, account) => fake.projects.set(id, { name: id.split("/").at(-1), account, branch: "main", subdomain: `${id.split("/").at(-1)}.pages.dev`, deployments: [{ id: "old", manifest: {} }] });
    before("moonlight-harbour", ACCOUNT);
    before(theirs("tide"), OTHER_ACCOUNT);
    const rowan = await make("Rowan", about("Photographs"));
    assert.equal(await refused(rowan, "username-reserve", { name: "harbour", token: TOKEN }), "Your Cloudflare account already uses that name");
    assert.equal(await refused(rowan, "username-reserve", { name: "tide", token: TOKEN }), "Taken");
    assert.deepEqual([made(fake), deleted(fake)], [{ "moonlight-harbour": host("harbour"), [theirs("tide")]: host("tide") }, [`/accounts/${ACCOUNT}/pages/projects/moonlight-tide`]]);
    assert.deepEqual([...fake.projects.values()].map((one) => one.deployments[0].id), ["old", "old"]);

    fake.lost = "create";
    assert.equal(await refused(rowan, "username-reserve", { name: "rowan", token: TOKEN }), "Cloudflare didn't answer. Try again.");
    assert.equal(made(fake)["moonlight-rowan"], host("rowan"), "Cloudflare made it, and Moonlight heard nothing");
    await rowan.stop(); await rowan.start();
    await reserve(rowan, "rowan");
    assert.equal(rowan.saved().username.begun, undefined);

    const again = await make("Rowan", { ...about("Photographs"), me: rowan.me });
    await reserve(again, "rowan");
    assert.ok(!deleted(fake).some((path) => path.endsWith("moonlight-rowan")), "the same person on a new computer takes their own page back");
    const fergus = await make("Fergus", about("Boats"));
    await fergus.do("username-reserve", { name: "rowan", token: TOKEN, sure: true }).then(() => assert.fail("reserved"), () => {});
    assert.ok(fake.projects.get("moonlight-rowan").deployments.length);
  });

  test("the card shows what the person chooses, and one project holds the card and the public page", { timeout: 300_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 10), rowan = await make("Rowan", about("Photographs of harbours", { topics: [{ word: "estuary birds", on: false }] })), html = () => fake.get("moonlight-rowan", "/").bytes.toString();
    await rowan.do("photo", randomBytes(2000), "image/jpeg");
    await rowan.do("post-create", { text: "Low tide this morning", public: true });
    await reserve(rowan, "rowan");
    assert.deepEqual(["Rowan", "@rowan", "Photographs of harbours", "Search for @rowan"].map((part) => html().includes(part)), [true, true, true, true]);
    assert.ok(!html().includes("Low tide") && !listAt(fake, "moonlight-rowan").includes("Low tide") && !html().includes("estuary"), "a username puts no post and no topic online");
    await rowan.do("username-save", { site: "", shown: false });
    await until(() => !html().includes("Photographs"), "the name, photo and description go", 200);
    assert.deepEqual([html().includes("Rowan"), html().includes("@rowan"), Object.keys(fake.files("moonlight-rowan")).some((path) => path.startsWith("/photo")), listAt(fake, "moonlight-rowan").includes("Photographs")], [false, true, false, false]);

    await rowan.do("web-on", {});
    assert.deepEqual([rowan.site.view().web.address, fake.projects.size], [`https://${host("rowan")}`, 1]);
    await until(() => html().includes("Low tide"), "the public page takes the same address", 200);
    assert.ok(html().includes("Photographs of harbours"));
    assert.equal(await refused(rowan, "username-give-up", { name: "rowan" }), "Turn off your public page first");
    fake.down = true;
    assert.equal(await refused(rowan, "web-off", {}), "Cloudflare didn't answer. Try again.");
    assert.equal(rowan.site.view().web.address, `https://${host("rowan")}`, "while the posts are still online, the page is shown as on");
    fake.down = false;
    await rowan.do("web-off");
    assert.deepEqual([html().includes("Low tide"), listAt(fake, "moonlight-rowan").includes("Low tide"), html().includes("Search for @rowan")], [false, false, true], "once it answers, the posts are gone and the card is there");
    assert.deepEqual([rowan.site.view().web, fake.projects.size, deleted(fake)], [null, 1, []]);
    await rowan.do("username-give-up", { name: "rowan" });
    assert.deepEqual([fake.projects.size, mine(rowan).name, mine(rowan).on, mine(rowan).hasToken], [0, "", false, false]);
  });

  test("Settings offers Register username, and one form takes the name and the token", { timeout: 300_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 110), rowan = await make("Rowan", about("Photographs"));
    fake.accounts = [ACCOUNT, OTHER_ACCOUNT];
    const seen = await (await openBrowser(t, 390, 844))(`${rowan.site.url}/#key=${rowan.site.key}`, `async () => {
      const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error("never: " + what); };
      const button = (label) => find(() => [...document.querySelectorAll("button")].find((b) => b.getClientRects().length && [b.textContent.trim(), b.getAttribute("aria-label")].includes(label)), label);
      (await button("Privacy")).click();
      (await button("Settings")).click();
      (await button("Register username")).click();
      const token = await find(() => document.querySelector("[data-keep=cloud]"), "the token's place"), form = token.form;
      const seen = { typing: document.activeElement.name, name: form.username.value, buttons: [...form.querySelectorAll("button")].map((b) => b.textContent || b.getAttribute("aria-label")) };
      (await button("Get a token")).click();
      const sheet = document.querySelector("dialog[open]"), link = sheet.querySelector("a");
      seen.steps = [...sheet.querySelectorAll("li")].map((one) => one.textContent);
      seen.opens = new URL(link.href).host;
      link.removeAttribute("href");
      link.click();
      (await button("Paste token")).click();
      seen.then = [sheet.open, document.activeElement === document.querySelector("[data-keep=cloud]")];
      token.value = ${JSON.stringify(TOKEN)};
      (await button("Register")).click();
      const account = await find(() => document.querySelector("[data-keep=cloud-account]"), "the choice of accounts");
      seen.accounts = [...account.options].map((one) => one.textContent);
      account.value = ${JSON.stringify(OTHER_ACCOUNT)};
      (await button("Register")).click();
      seen.handle = (await find(() => document.querySelector(".names strong.handle"), "the username")).textContent;
      return seen;
    }`);
    step(JSON.stringify(seen));
    assert.deepEqual(seen, { 
      typing: "username", name: "rowan", buttons: ["Get a token", "Show", "Register", "Cancel"], opens: "dash.cloudflare.com", then: [false, true], handle: "@rowan", accounts: ["Made up", "Made up too"],
      steps: ["Sign in to Cloudflare, or sign up free", "Press Continue to summary", "Press Create token", "Copy the token", "Come back here and paste it"],
    });
    assert.deepEqual([...fake.projects.values()].map((one) => [one.account, one.subdomain]), [[OTHER_ACCOUNT, host("rowan")]], "the username is in the account they chose");
  });

  test("one old username is kept, and another change waits until it is given up", { timeout: 300_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 115), rowan = await make("Rowan", about("Photographs"));
    await rowan.do("username-reserve", { name: "rowan", token: TOKEN });
    await rowan.do("username-reserve", { name: "harbour-rowan" });
    assert.equal(await refused(rowan, "username-reserve", { name: "tide-rowan" }), "You can keep one old username. Give it up first.");
    assert.deepEqual([mine(rowan).name, mine(rowan).kept.map((one) => one.name), Object.keys(made(fake)).sort()], ["harbour-rowan", ["rowan"], ["moonlight-harbour-rowan", "moonlight-rowan"]]);
    await rowan.do("username-give-up", { name: "rowan" });
    await rowan.do("username-reserve", { name: "tide-rowan" });
    assert.deepEqual([mine(rowan).name, mine(rowan).kept.map((one) => one.name)], ["tide-rowan", ["harbour-rowan"]]);
  });

  test("a leftover project goes once Cloudflare answers again", { timeout: 300_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 15), rowan = await make("Rowan", about("Photographs"));
    fake.projects.set(theirs("rowan"), { name: "moonlight-rowan", account: OTHER_ACCOUNT, branch: "main", subdomain: host("rowan"), deployments: [] });
    fake.lost = "delete";
    assert.equal(await refused(rowan, "username-reserve", { name: "rowan", token: TOKEN }), "Taken");
    assert.equal(fake.projects.size, 2, "Cloudflare didn't delete it");
    fake.lost = null;
    await until(() => fake.projects.size === 1, "Moonlight tries again", 200);
    assert.deepEqual([made(fake), rowan.saved().username.begun], [{ [theirs("rowan")]: host("rowan") }, undefined]);
  });
});

describe("a public page with an address of its own, beside a username", { concurrency: true }, () => {
  const both = async (t, port) => {
    const { fake, make } = await start(t, port), rowan = await make("Rowan", about("Photographs"));
    await rowan.do("post-create", { text: "Low tide", public: true });
    await rowan.do("web-on", { token: TOKEN, name: "harbour-photographs" });
    await until(() => rowan.site.view().web.state === "on", "the page is up");
    await reserve(rowan, "rowan");
    assert.equal(listAt(fake, "moonlight-rowan").includes("Low tide"), true, "the username's address holds the posts too");
    return { fake, rowan };
  };
  test("turning it off takes the posts from both addresses before it shows as off", { timeout: 300_000 }, async (t) => {
    const { fake, rowan } = await both(t, PORT + 90);
    await rowan.do("web-off");
    assert.deepEqual([rowan.site.view().web, made(fake), listAt(fake, "moonlight-rowan").includes("Low tide")], [null, { "moonlight-rowan": host("rowan") }, false]);
  });
  test("it shows as on while the username's address still holds the posts", { timeout: 300_000 }, async (t) => {
    const { fake, rowan } = await both(t, PORT + 95);
    fake.shut = true;
    await refused(rowan, "web-off", {});
    assert.deepEqual([rowan.site.view().web.address, made(fake), listAt(fake, "moonlight-rowan").includes("Low tide")], [`https://${host("rowan")}`, { "moonlight-rowan": host("rowan") }, true]);
    fake.shut = false;
    await rowan.do("web-off");
    assert.deepEqual([rowan.site.view().web, listAt(fake, "moonlight-rowan").includes("Low tide")], [null, false]);
  });
});

describe("looking someone up", { concurrency: true }, () => {
  test("a username finds its holder alone while they are away, and leads to a request, a follow and a changed name", { timeout: 1_200_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 20, {}, { nameEvery: 5000 }), topics = [{ word: "rowan", on: false }], photo = randomBytes(3000);
    const rowan = await make("Rowan", about("Photographs of harbours", { openFollow: true })), mirren = await make("Mirren", { ...about("Bookbinder"), topics }), fergus = await make("Fergus", { ...about("Boatbuilder"), topics });
    await rowan.do("photo", photo, "image/jpeg");
    await reserve(rowan, "rowan");
    await rowan.stop();
    await fergus.do("topic-add", { word: "rowan" });
    await mirren.do("topic-add", { word: "rowan" });
    const one = await look(mirren, "@rowan");
    assert.deepEqual([one.called, one.text, one.now, one.asks, one.follow, one.former], ["Rowan", "Photographs of harbours", "rowan", true, true, undefined], "found while offline");
    await until(() => found(mirren, "rowan").face, "with the photo");
    const face = await mirren.do("username-picture", { name: "rowan" });
    assert.ok(Buffer.from(await face.arrayBuffer()).equals(photo));
    assert.deepEqual(new Set(fake.reads.map((read) => `${read.host} ${Object.keys(read.headers).sort()}`)), new Set([`${host("rowan")} connection,host`]), "one address is read, and the request says nothing about the reader");
    await look(mirren, "@fergus", "none");
    assert.equal(await refused(mirren, "topic-add", { word: "@admin" }), "That isn't a username");
    assert.equal(await refused(mirren, "page-save", { text: "Bookbinder", topics: "boats, @rowan" }), "A username isn't a topic");
    assert.deepEqual(mirren.site.view().topics.map((topic) => topic.word), ["rowan"], "a username is no topic");
    await until(() => mirren.site.view().seen.length, "the topic finds Fergus", 240);
    assert.deepEqual(mirren.site.view().seen.map((o) => [o.name, o.word]), [["Fergus", "rowan"]], "and nobody by username");

    await mirren.do("username-ask", { name: "rowan" });
    assert.equal(found(mirren, "rowan").waits, true);
    await mirren.stop(); await mirren.start();
    assert.equal(found(mirren, "rowan").waits, true, "the request outlasts a restart");
    await rowan.start();
    await until(() => rowan.site.view().asking.length, "Rowan is asked", 300);
    assert.deepEqual(rowan.site.view().asking.map(({ name, username }) => [name, username]), [["Mirren", true]]);
    assert.equal(rowan.saved().username.today.asks, 1, "and it counts towards the day's limit");
    await rowan.do("accept", { pub: rowan.site.view().asking[0].pub });
    await until(() => mirren.person(rowan.key)?.online && rowan.person(mirren.key)?.online, "they connect", 240);
    await until(() => found(mirren, "rowan").state === "contact" && mirren.person(rowan.key).username === "@rowan", "the username stands beside the contact");
    await mirren.do("message", { key: rowan.key, text: "Hello" });
    await until(() => rowan.person(mirren.key).messages.length, "a message arrives");

    await rowan.do("username-reserve", { name: "harbour-rowan" });
    assert.deepEqual([mine(rowan).name, mine(rowan).kept.map((old) => old.name)], ["harbour-rowan", ["rowan"]]);
    await until(() => mirren.person(rowan.key).username === "@harbour-rowan", "a contact learns the new name", 240);
    await until(() => mine(rowan).kept[0].state === "on", "the old address has the new name too", 200);
    const old = await look(fergus, "@rowan");
    assert.deepEqual([old.now, old.former], ["harbour-rowan", undefined], "the old name still finds Rowan");
    await fergus.do("username-follow", { name: "rowan" });
    await until(() => fergus.person(rowan.key)?.following && rowan.site.view().followers === 1, "Fergus follows from it", 300);
    assert.equal(found(fergus, "rowan").state, "following");
    await rowan.do("username-reserve", { name: "rowan" });
    assert.deepEqual([mine(rowan).name, mine(rowan).kept.map((one) => one.name)], ["rowan", ["harbour-rowan"]], "a kept name can be taken up again");
    await look(rowan, "@rowan", "self");

    await mirren.do("block", { key: rowan.key });
    assert.deepEqual([found(mirren, "rowan").state, found(mirren, "rowan").called], ["blocked", undefined]);
    assert.equal(await refused(mirren, "username-ask", { name: "rowan" }, 404), "They aren't taking requests");
    await mirren.do("unblock", { key: rowan.key });
    assert.equal(found(mirren, "rowan").state, "contact");
    await rowan.do("stop");
    assert.equal(mine(rowan).on, false, "Connections only takes no requests");
    await until(() => JSON.parse(JSON.parse(listAt(fake, "moonlight-rowan")).said).asks === false, "and the page says so", 200);
    const isla = await make("Isla", about("Printmaker"));
    assert.deepEqual([(await look(isla, "@rowan")).asks, await refused(isla, "username-ask", { name: "rowan" }, 404)], [false, "They aren't taking requests"]);
  });

  test("a page that isn't the holder's own is nobody", { timeout: 600_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 30, {}, { nameWithin: 3000 }), rowan = await make("Rowan", about("Photographs")), mirren = await make("Mirren", about("Bookbinder"));
    await reserve(rowan, "rowan");
    const signed = listAt(fake, "moonlight-rowan"), other = await authorOf(await newKeys()), give = (body) => (response) => response.writeHead(200, { "content-type": "application/json" }).end(body);
    const again = (name) => { const { said, sign } = other.sign("page list", { rev: 1, name: "Rowan", about: "", door: null, photo: null, posts: [], gone: [], names: [name], asks: true }); return { said, sign, posts: [] }; };
    const pages = {
      copied: [give(signed), "none"], unsigned: [give(JSON.stringify({ name: "Rowan" })), "none"], altered: [give(JSON.stringify({ ...again("altered"), said: again("altered").said.replace("Rowan", "Mallory") })), "none"],
      moved: [(response) => response.writeHead(302, { location: `https://${host("rowan")}/moonlight.json` }).end(), "none"], large: [(response) => { response.writeHead(200); for (let n = 0; n < 30; n++) response.write(" ".repeat(100_000)); response.end(); }, "none"],
      page: [give("<!doctype html>"), "none"], broken: [(response) => response.writeHead(503).end(), "away"], slow: [(response) => { response.writeHead(200); const more = setInterval(() => response.write(" "), 200); response.on("close", () => clearInterval(more)); }, "away"], signed: [give(JSON.stringify(again("signed"))), "found"],
    }, told = {};
    for (const [name, [answer]] of Object.entries(pages)) {
      fake.projects.set(theirs(name), { name: `moonlight-${name}`, account: OTHER_ACCOUNT, subdomain: host(name), deployments: [] });
      fake.swaps.set(`${host(name)}/moonlight.json`, answer);
      await mirren.do("topic-add", { word: `@${name}` });
      await until(() => found(mirren, name).state !== "looking", `@${name} is looked up`);
      told[name] = found(mirren, name).state;
    }
    step(JSON.stringify(told));
    assert.deepEqual(told, Object.fromEntries(Object.entries(pages).map(([name, [, state]]) => [name, state])));
    fake.swaps.set(`${host("signed")}/moonlight.json`, give(JSON.stringify((({ said, sign }) => ({ said, sign, posts: [] }))(other.sign("page list", { rev: 2, name: "Rowan", about: "", door: null, photo: null, posts: [], gone: [], names: ["rowan", "signed"], asks: true })))));
    assert.equal((await look(mirren, "@signed")).now, "signed", "a page that says it also holds Rowan's name isn't believed");
    fake.projects.get(theirs("signed")).deployments = [];
    fake.swaps.set(`${host("signed")}/moonlight.json`, give(JSON.stringify((({ said, sign }) => ({ said, sign, posts: [] }))((await authorOf(await newKeys())).sign("page list", { rev: 1, name: "Rowan", about: "", door: null, photo: null, posts: [], gone: [], names: ["signed"], asks: true })))));
    assert.equal(await refused(mirren, "username-follow", { name: "signed" }, 409), "Search for them again", "a name that changed hands since the search isn't followed");
    assert.deepEqual(mirren.site.view().sites, []);
    fake.down = true;
    await look(mirren, "@rowan", "away");
    fake.down = false;
    await look(mirren, "@rowan");
    let missed = 0;
    fake.swaps.set(`${host("rowan")}/moonlight.json`, (response) => { missed++; fake.swaps.delete(`${host("rowan")}/moonlight.json`); response.writeHead(404).end(); });
    await look(mirren, "@rowan");
    assert.equal(missed, 1, "a page that is missing once is asked again");
  });

  test("a name that changes hands is told, and people stay with the person they met", { timeout: 1_200_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 40, {}, { nameEvery: 4000 }), rowan = await make("Rowan", about("Photographs")), mirren = await make("Mirren", about("Bookbinder")), fergus = await make("Fergus", about("Boatbuilder"));
    await reserve(rowan, "rowan");
    await look(mirren, "@rowan");
    await look(fergus, "@rowan");
    await connect(mirren, rowan, "rowan");
    await until(() => mirren.person(rowan.key).username === "@rowan", "Mirren sees the username");
    await rowan.stop();
    fake.projects.delete("moonlight-rowan");
    await until(() => !mirren.person(rowan.key).username, "the name stands empty, and Mirren no longer shows it", 60);
    assert.equal(mirren.person(rowan.key).lostName, undefined);
    const mallory = await make("Rowan", about("Photographs"));
    await reserve(mallory, "rowan", OTHER_TOKEN);
    await until(() => mirren.person(rowan.key).lostName, "Mirren hears that the name is someone else's", 60);
    assert.deepEqual([mirren.person(rowan.key).username, mirren.person(rowan.key).lostName, mirren.person(rowan.key).name], [undefined, "@rowan", "Rowan"]);
    const seen = await look(mirren, "@rowan"), stranger = await look(fergus, "@rowan");
    assert.deepEqual([seen.former, seen.formerKey, stranger.former, stranger.formerKey], ["Rowan", rowan.key, "Rowan", null], "both searches say whose it was");
    await connect(fergus, mallory, "rowan");
    assert.equal(found(fergus, "rowan").former, undefined, "someone who asks the new holder knows them by it from then on");
    await rowan.start();
    await until(() => mirren.person(rowan.key).online, "Mirren's contact is still Rowan", 240);
    await mirren.do("message", { key: rowan.key, text: "Still you" });
    await until(() => rowan.person(mirren.key).messages.length, "and the conversation goes on");
    assert.equal(mallory.site.view().people.length, 1);
  });

  test("a contact who names another username isn't shown with the one they had", { timeout: 600_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 100, {}, { nameEvery: 3000 }), keys = await newKeys(), net = await joinHolepunch(), { claim } = await authorOf(keys), later = Date.now() + 3_600_000;
    t.after(() => net.stop());
    fake.projects.set(theirs("storm"), { name: "moonlight-storm", account: OTHER_ACCOUNT, branch: "main", subdomain: host("storm"), deployments: [] });
    fake.swaps.set(`${host("storm")}/moonlight.json`, (response) => response.writeHead(503).end());
    const mirren = await make("Mirren", { ...about("Bookbinder"), people: { [keys.pub]: { name: "Mallory", text: "", mayPhoto: false, messages: [], signs: claim.by, named: { told: "rowan", name: "rowan", names: ["rowan"], next: later } } } });
    assert.equal(mirren.person(keys.pub).username, "@rowan");
    const line = await lineTo(net, keys, mirren.key);
    t.after(() => line.stop());
    await until(line.open, "Mallory is connected", 240);
    await line.ask({ ask: "hello", name: "Mallory", signs: claim, username: "storm" });
    await until(() => fake.reads.some((read) => read.host === host("storm")), "Mirren's computer reads the new name's page");
    assert.equal(mirren.person(keys.pub).username, undefined);
  });

  test("an address from before stays, and a follower keeps reading when an old name is given up", { timeout: 900_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 50, {}, { pageEvery: 5000, pageSettles: 2000 }), rowan = await make("Rowan", about("Photographs")), mirren = await make("Mirren", about("Bookbinder")), fergus = await make("Fergus", about("Boatbuilder"));
    const posts = (one) => (one.site.view().sites[0]?.posts ?? []).map((post) => post.text);
    await rowan.do("post-create", { text: "Low tide", public: true });
    await rowan.do("web-on", { token: TOKEN, name: "harbour-photographs" });
    await until(() => rowan.site.view().web.state === "on", "a page from 0.8.0 is up");
    await mirren.do("site-follow", { address: "harbour-photographs.pages.dev" });
    await reserve(rowan, "rowan");
    assert.deepEqual([rowan.site.view().web.address, fake.projects.size], ["https://harbour-photographs.pages.dev", 2]);
    await look(fergus, "@rowan");
    await fergus.do("username-follow", { name: "rowan" });
    assert.deepEqual([posts(fergus), fergus.site.view().sites[0].handle, mirren.site.view().sites[0].handle], [["Low tide"], "@rowan", ""]);
    await rowan.do("post-create", { text: "High tide", public: true });
    await until(() => [mirren, fergus].every((one) => posts(one).includes("High tide")), "both addresses bring the next post", 240);
    await rowan.do("web-off");
    assert.deepEqual(made(fake), { "moonlight-rowan": host("rowan") }, "turning the page off keeps the username");
    await rowan.do("web-on", {});
    await rowan.do("username-reserve", { name: "harbour-rowan" });
    await until(() => fergus.saved().sites[fergus.site.view().sites[0].key].home === `https://${host("harbour-rowan")}`, "Fergus learns the new address", 240);
    await rowan.do("username-give-up", { name: "rowan" });
    await reserve(mirren, "rowan", OTHER_TOKEN);
    await rowan.do("post-create", { text: "Slack water", public: true });
    await until(() => posts(fergus).includes("Slack water"), "and reads on there", 240);
    assert.deepEqual([fergus.site.view().sites[0].page, fergus.site.view().sites[0].handle], [`https://${host("harbour-rowan")}`, "@harbour-rowan"]);
  });

  test("someone blocked or declined can't get through by username, and a borrowed name isn't shown", { timeout: 1_200_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 60, {}, { nameEvery: 3000 }), me = await newKeys(), fake2 = await newKeys(), net = await joinHolepunch();
    t.after(() => net.stop());
    const rowan = await make("Rowan", { ...about("Photographs"), blocked: { [me.pub]: { name: "Fergus", text: "", at: Date.now(), messages: [] } } });
    await reserve(rowan, "rowan");
    const fergus = await make("Fergus", { me, ...about("Boatbuilder") }), mirren = await make("Mirren", { ...about("Bookbinder"), people: { [fake2.pub]: { name: "Mallory", text: "", mayPhoto: false, messages: [] } } }), morna = await make("Morna", about("Weaver")), line = await lineTo(net, fake2, mirren.key), { claim } = await authorOf(fake2);
    t.after(() => line.stop());
    for (const one of [fergus, morna]) {
      await look(one, "@rowan");
      await until(() => one.site.view().state === "online", "online");
      await one.do("username-ask", { name: "rowan" });
    }
    await until(() => rowan.site.view().asking.length === 2, "Fergus, who is blocked, and Morna ask", 300);
    const pubOf = (name) => rowan.site.view().asking.find((o) => o.name === name).pub;
    await rowan.do("accept", { pub: pubOf("Fergus") });
    await rowan.do("decline", { pub: pubOf("Morna") });
    await until(() => Object.values(rowan.saved().met).includes(me.pub), "Rowan's computer learns who Fergus is", 240);
    await rowan.do("username-on", { on: false });
    await rowan.do("username-on", { on: true });
    await until(() => JSON.parse(JSON.parse(listAt(fake, "moonlight-rowan")).said).asks === true, "requests are on again", 200);
    await look(mirren, "@rowan");
    await connect(mirren, rowan, "rowan");
    assert.deepEqual([rowan.site.view().asking, rowan.site.view().people.map((p) => p.name), rowan.site.view().blocked.map((p) => p.name)], [[], ["Mirren"], ["Fergus"]], "Morna isn't listed again, and Fergus is still blocked");

    await until(line.open, "Mallory, a contact, is connected", 240);
    const reads = fake.reads.length;
    await line.ask({ ask: "hello", name: "Rowan", signs: claim, username: "rowan" });
    await until(() => fake.reads.length > reads && mirren.saved().people[fake2.pub].named?.next > Date.now() - 3000 && mirren.person(fake2.pub).name === "Rowan", "and says they are @rowan");
    assert.deepEqual([mirren.person(fake2.pub).username, mirren.person(fake2.pub).lostName, mirren.person(rowan.key).username], [undefined, undefined, "@rowan"]);
  });
});

test("a website is confirmed only when it and the profile name each other", { timeout: 900_000 }, async (t) => {
  let name = "rowan";
  const far = ["93.184.216.34"], tag = () => `<a href="https://${host(name)}">Moonlight</a>`, head = (response) => response.writeHead(200, { "content-type": "text/html" });
  const sites = {
    "rowan.example": { at: far, answer: page(() => `<title>Rowan</title>${tag()}`) },
    "tag.example": { at: far, answer: page(() => `<meta name="moonlight" content="@${name}">`) },
    "silent.example": { at: far, answer: page(() => `<!-- ${tag()} --><p>https://${host(name)}</p>`) },
    "guest.example": { at: far, answer: page(() => tag().replace("<a", '<a rel="nofollow ugc"')) },
    "moved.example": { at: far, answer: (_, response) => response.writeHead(302, { location: "https://rowan.example/" }).end() },
    "same.example": { at: far, answer: (request, response) => (request.url === "/" ? response.writeHead(302, { location: "/home" }).end() : head(response).end(tag())) },
    "round.example": { at: far, answer: (_, response) => response.writeHead(302, { location: "/" }).end() },
    "huge.example": { at: far, answer: (_, response) => { head(response).write(tag()); for (let n = 0; n < 20; n++) response.write(" ".repeat(100_000)); response.end(); } },
    "slow.example": { at: far, answer: (_, response) => { head(response).write(tag()); const more = setInterval(() => response.write(" "), 200); response.on("close", () => clearInterval(more)); } },
    "inside.example": { at: ["192.168.1.1"], answer: page(tag) },
    "mixed.example": { at: [...far, "::1"], answer: page(tag) },
  };
  const { web, asked } = await websites(t, sites), { fake, make } = await start(t, PORT + 70, { websites: { ...web, within: 4000 } });
  const rowan = await make("Rowan", about("Photographs")), mirren = await make("Mirren", about("Bookbinder"));
  for (const site of ["photos.example/rowan", "127.0.0.1"]) assert.equal(await refused(rowan, "username-save", { site }), "Use a whole website, such as rowan.example");
  await rowan.do("username-save", { site: "rowan.example" });
  await reserve(rowan, "rowan");
  assert.equal((await look(mirren, "@rowan")).site, "rowan.example", "Mirren sees the website");
  assert.deepEqual([asked.length, found(mirren, "rowan").siteCheck], [0, null], "nothing is asked of it before a press");
  await mirren.do("username-check", { name: "rowan" });
  assert.equal(found(mirren, "rowan").siteCheck.state, "both");
  assert.deepEqual([asked.length, asked[0].path, asked[0].headers.cookie, asked[0].headers.referer, JSON.stringify(asked[0].headers).includes("moonlight-")], [1, "/", undefined, undefined, false], "one plain request, which doesn't say who is looked up");
  const told = {};
  for (const site of Object.keys(sites)) {
    await rowan.do("username-save", { site });
    await rowan.do("username-check", {});
    const { state, to } = mine(rowan).siteCheck;
    told[site] = to ? `${state} ${to}` : state;
  }
  step(JSON.stringify(told));
  assert.deepEqual(told, { "rowan.example": "both", "tag.example": "both", "silent.example": "silent", "guest.example": "silent", "moved.example": "moved rowan.example", "same.example": "both", "round.example": "away", "huge.example": "large", "slow.example": "slow", "inside.example": "private", "mixed.example": "private" });
  assert.ok(!asked.some(({ host }) => ["inside.example", "mixed.example"].includes(host)), "a private address is never called");
  name = "mallory";
  await rowan.do("username-save", { site: "rowan.example" });
  await rowan.do("username-check", {});
  assert.equal(mine(rowan).siteCheck.state, "silent", "a site that names another username doesn't count");
  assert.equal(fake.projects.size, 1);

  name = "rowan";
  const { said, sign } = (await authorOf(await newKeys())).sign("page list", { rev: 1, name: "Rowan", about: "", door: null, photo: null, posts: [], gone: [], names: ["mallory", "rowan"], site: "rowan.example", asks: true });
  fake.projects.set(theirs("mallory"), { name: "moonlight-mallory", account: OTHER_ACCOUNT, subdomain: host("mallory"), deployments: [] });
  fake.swaps.set(`${host("mallory")}/moonlight.json`, (response) => response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ said, sign, posts: [] })));
  assert.equal((await look(mirren, "@mallory")).site, "rowan.example");
  await mirren.do("username-check", { name: "mallory" });
  assert.equal(found(mirren, "mallory").siteCheck.state, "silent", "Rowan's website doesn't confirm someone who only says they hold Rowan's name");
});

describe("older copies", { concurrency: true, skip: !existsSync(join(HERE, ".git")) && "needs the git history, which holds the older versions" }, () => {
  for (const [at, [version, release]] of [["0.7.0", "609ee09"], ["0.8.0", "a4888bc"]].entries()) test(`a copy of ${version} keeps working beside one with a username`, { timeout: 900_000 }, async (t) => {
    const old = mkdtempSync(join(tmpdir(), "moonlight-old-")), folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
    process.on("exit", () => [old, folder].forEach((one) => rmSync(one, { recursive: true, force: true })));
    execFileSync("tar", ["-x", "-C", old], { input: execFileSync("git", ["-C", HERE, "archive", release], { maxBuffer: 200_000_000 }) });
    symlinkSync(join(HERE, "node_modules"), join(old, "node_modules"));
    const { startSite } = await import(join(old, "src/site.js")), { fake, make } = await start(t, PORT + 80 + at * 5), word = `harbour ${b64(randomBytes(6))}`;
    const rowan = await make("Rowan", about("Photographs"));
    await reserve(rowan, "rowan");
    await rowan.do("post-create", { text: "Low tide", public: true });
    await rowan.do("web-on", {});
    await until(() => listAt(fake, "moonlight-rowan").includes("Low tide"), "the page has a post", 200);
    writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Fergus", broadcast: true, page: { title: "", text: "Boatbuilder" }, people: {}, topics: [], pausedForNames: true }));
    const fergus = await startSite({ folder, port: PORT + 83 + at * 5, cloudflare: fake.url, pagesFrom: `${fake.url}/site`, limits: {} });
    t.after(() => fergus.stop());
    await openPage(fergus);
    if (version === "0.8.0") {
      await ok(fergus, "site-follow", { address: host("rowan") });
      assert.deepEqual(fergus.view().sites[0].posts.map((post) => post.text), ["Low tide"], `${version} follows the username's address as a page`);
      await ok(fergus, "site-leave", { key: fergus.view().sites[0].key });
    }
    await ok(fergus, "topic-add", { word: "@rowan" });
    await ok(fergus, "topic-add", { word });
    await rowan.do("topic-add", { word });
    await until(() => fergus.view().seen.some((o) => o.word === word.toLowerCase()), `${version} finds Rowan on a topic`, 240);
    assert.deepEqual(fergus.view().seen.filter((o) => o.name === "Rowan").map((o) => o.word), [word.toLowerCase()], "and never by username");
    await ok(fergus, "ask", { pub: fergus.view().seen.find((o) => o.word === word.toLowerCase()).pub });
    await until(() => rowan.site.view().asking.length, `${version} asks`, 240);
    assert.equal(rowan.site.view().asking[0].username, undefined);
    await rowan.do("accept", { pub: rowan.site.view().asking[0].pub });
    await until(() => fergus.view().people[0]?.online && rowan.site.view().people[0]?.online, "they connect", 240);
    await ok(fergus, "message", { key: rowan.key, text: `From ${version}` });
    await rowan.do("message", { key: rowan.site.view().people[0].key, text: "From the new one" });
    await until(() => rowan.site.view().people[0].messages.length === 2 && fergus.view().people[0].messages.length === 2, "and messages go both ways");
    assert.equal(rowan.site.view().people[0].username, undefined, `${version} has no username to tell`);
  });
});
