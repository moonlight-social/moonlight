import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isName, looksLike, readHandle, suggestName } from "../public/handle.js";
import { joinHolepunch, pairOfKeys, sealingPub } from "../src/holepunch.js";
import { b64, newKeys, seal } from "../src/seal.js";
import { authorOf } from "../src/signed.js";
import { codeOf, placesOf } from "../src/username.js";
import { carries } from "../src/website.js";
import { crowd } from "./crowd.mjs";
import { call, lineTo, ok, openPage, step, until } from "./help.mjs";
import { page, websites } from "./websites.mjs";

const PORT = Number(process.env.PORT ?? 12400), HERE = fileURLToPath(new URL("..", import.meta.url)), RELEASE = "609ee09";
const about = (text) => ({ page: { title: "", text } });
const mine = (one) => one.site.view().username, found = (one, code) => one.site.view().sought.find((o) => o.code === code);
const refused = async (one, action, body) => { const r = await call(one.site, action, body); assert.equal(r.status, 400, `${action} is refused`); return (await r.json()).error; };
async function named(one, name, site = "") {
  await one.do("username-save", { name, site });
  await one.do("username-on", { on: true });
  return mine(one);
}

test("a page's links are read whatever letters stand before them", () => {
  const code = "k7m2p9xq4t8hw3cd", link = `<a href="https://mymoonlight.social/find#@rowan.${code}">Moonlight</a>`;
  for (const before of ["", "İ", "İ".repeat(40), "ẞ<P>İİ</P>"]) {
    assert.equal(carries(`<p>${before}</p>${link}`, code), true);
    assert.equal(carries(`<p>${before}</p>${link.replace("<a", '<A REL="UGC"')}`, code), false);
  }
});

test("a username is told from a topic", () => {
  const code = "k7m2p9xq4t8hw3cd", whole = { name: "rowan", code };
  for (const text of [`@rowan.${code}`, `rowan.${code}`, " @ROWAN.K7M2-P9XQ-4T8H-W3CD ", "@rowan.k7m2 p9xq 4t8h w3cd", `https://mymoonlight.social/find#@rowan.${code}`, `https://mymoonlight.social/find/#%40rowan.${code}`]) assert.deepEqual(readHandle(text), whole, text);
  assert.deepEqual(readHandle(`@${code}`), { name: "", code }, "the code is enough");
  assert.equal(readHandle("@rowan.k7m2p9xq4t8hoi1l").code, "k7m2p9xq4t8h0111", "letters that read alike are one");
  for (const text of ["film photography", "node.js", "@rowan", "k7m2-p9xq-4t8h-w3cd", "characterization", `https://moonlight.example/find#@rowan.${code}`, `@рowan.${code}`]) assert.equal(readHandle(text), null, text);
  assert.deepEqual(["Rowan Blake", "Zoë", "李雷"].map(suggestName), ["rowan-blake", "zoe", ""]);
  assert.deepEqual(["ro", "rowan_2", "r", "-rowan", "ro--wan", "Rowan", "rоwan", "a".repeat(21)].map(isName), [true, true, false, false, false, false, false, false]);
  assert.deepEqual([["Rowan", "Rоwan"], ["Rowan", "R0wan"], ["Mirren", "Miren"], ["Morna", "Moma"], ["Rowan", "Fergus"], ["Ana", "Ann"]].map(([a, b]) => looksLike(a, b)), [true, true, true, true, false, false]);
});

test("a username finds its holder alone, through being asked, renamed, blocked and hidden", { timeout: 1_200_000 }, async (t) => {
  const make = await crowd(t, PORT), topics = [{ word: "rowan", on: false }];
  const rowan = await make("Rowan", { ...about("Photographs of harbours"), topics: [], openFollow: true }), other = await make("Rowan", { ...about("Photographs of harbours"), topics: [] });
  const mirren = await make("Mirren", { ...about("Bookbinder"), topics }), fergus = await make("Fergus", { ...about("Boatbuilder"), topics });
  assert.deepEqual([mine(rowan).name, mine(rowan).suggested, mine(rowan).on], ["", "rowan", false], "off at first, with a name to start from");
  assert.equal(mine(rowan).code, await codeOf((await authorOf(rowan.me)).by), "the code comes from the key that signs posts");
  assert.equal(await refused(rowan, "username-on", { on: true }), "Pick a username in your profile first");
  assert.equal(await refused(rowan, "username-save", { name: "rоwan" }), "Use 2 to 20 letters a to z, numbers, - or _");
  const one = await named(rowan, "rowan"), two = await named(other, "rowan");
  assert.notEqual(one.code, two.code);
  await fergus.do("topic-add", { word: "rowan" });
  await mirren.do("topic-add", { word: "rowan" });
  await mirren.do("topic-add", { word: one.handle });
  await mirren.do("topic-add", { word: two.link });
  await until(() => [one, two].every(({ code }) => found(mirren, code).state === "found"), "Mirren finds both people named Rowan, each by username", 240);
  assert.deepEqual(mirren.site.view().sought.map((o) => o.username), [two.handle, one.handle], "one person for each");
  assert.deepEqual(mirren.site.view().topics.map((topic) => topic.word), ["rowan"], "a username is no topic");
  await until(() => mirren.site.view().seen.some((o) => o.name === "Fergus"), "Mirren's topic finds Fergus", 240);
  assert.deepEqual(mirren.site.view().seen.map((o) => [o.name, o.word]), [["Fergus", "rowan"]], "and nobody who is only findable by username");
  assert.equal(await refused(mirren, "topic-add", { word: "@rowan" }), "A username ends in a dot and 16 letters or numbers");
  assert.equal(await refused(mirren, "page-save", { text: "Bookbinder", topics: `boats, ${one.handle}` }), "A username isn't a topic");

  await mirren.do("ask", { pub: found(mirren, one.code).pub });
  await until(() => rowan.site.view().asking.length, "Rowan is asked", 240);
  assert.deepEqual(rowan.site.view().asking.map(({ name, username }) => [name, username]), [["Mirren", true]]);
  assert.equal(rowan.saved().username.today.asks, 1, "and it counts towards the day's limit");
  assert.deepEqual([rowan.site.view().seen, other.site.view().asking], [[], []]);
  await rowan.do("accept", { pub: rowan.site.view().asking[0].pub });
  await until(() => mirren.person(rowan.key)?.online && rowan.person(mirren.key)?.online, "they connect", 240);
  await until(() => found(mirren, one.code).state === "contact", "and the search shows a contact");
  await mirren.do("message", { key: rowan.key, text: "Hello" });
  await until(() => rowan.person(mirren.key).messages.length, "a message arrives");
  await until(() => mirren.person(rowan.key).username === one.handle, "with the username beside the contact");

  await rowan.do("username-save", { name: "harbour-rowan", site: "" });
  await until(() => mirren.person(rowan.key).username === `@harbour-rowan.${one.code}`, "a contact learns the new name");
  await fergus.do("topic-add", { word: one.handle });
  await until(() => found(fergus, one.code).username === `@harbour-rowan.${one.code}`, "the old username still finds Rowan, with the new name", 240);
  assert.deepEqual([found(fergus, one.code).username, found(fergus, one.code).old], [`@harbour-rowan.${one.code}`, true]);
  await fergus.do("topic-add", { word: `@${two.code}` });
  await until(() => found(fergus, two.code)?.state === "found", "and the code alone finds the other", 240);

  await mirren.do("block", { key: rowan.key });
  assert.equal(found(mirren, one.code).state, "blocked");
  assert.equal(found(mirren, one.code).pub, undefined, "a blocked person can't be asked again");
  await mirren.do("unblock", { key: rowan.key });
  assert.equal(found(mirren, one.code).state, "contact");
  await rowan.do("topic-add", { word: one.link });
  assert.equal(found(rowan, one.code).state, "self");

  await fergus.do("follow", { pub: found(fergus, one.code).pub });
  await until(() => fergus.person(rowan.key)?.following && rowan.site.view().followers === 1, "Fergus follows Rowan from the username", 240);

  await rowan.do("hide", { on: true });
  assert.equal(mine(rowan).on, false);
  assert.equal(await refused(rowan, "username-on", { on: true }), "You can't be found while you're hidden");
  await rowan.do("hide", { on: false });
  assert.equal(mine(rowan).on, false, "and stays off afterwards");
  await other.do("stop");
  assert.equal(mine(other).on, false, "Connections only turns it off too");
  await until(() => found(fergus, two.code).state === "gone", "Fergus sees the other go", 240);
  await other.do("username-on", { on: true });
  await until(() => found(fergus, two.code).state === "found", "and come back", 240);
  await other.stop();
  await until(() => found(fergus, two.code).state === "gone", "and go offline", 360);
});

test("someone blocked or declined can't get through by username, and the choice outlasts a restart", { timeout: 900_000 }, async (t) => {
  const make = await crowd(t, PORT + 90), me = await newKeys();
  const rowan = await make("Rowan", { ...about("Photographs"), topics: [], blocked: { [me.pub]: { name: "Fergus", text: "", at: Date.now(), messages: [] } } }), { code, handle } = await named(rowan, "rowan");
  await rowan.stop();
  await rowan.start();
  assert.deepEqual([mine(rowan).handle, mine(rowan).on], [handle, true], "the username and the choice are kept");
  const fergus = await make("Fergus", { me, ...about("Boatbuilder"), topics: [] }), mirren = await make("Mirren", { ...about("Bookbinder"), topics: [] });
  await fergus.do("topic-add", { word: handle });
  await until(() => found(fergus, code).state === "found", "Fergus, who is blocked, finds Rowan as a stranger would", 240);
  await fergus.do("ask", { pub: found(fergus, code).pub });
  await until(() => rowan.site.view().asking.length, "and asks", 240);
  await rowan.do("accept", { pub: rowan.site.view().asking[0].pub });
  await until(() => Object.values(rowan.saved().met).includes(me.pub), "Rowan's computer learns who it is", 240);
  const morna = await make("Morna", { ...about("Weaver"), topics: [] });
  await morna.do("topic-add", { word: handle });
  await until(() => found(morna, code).state === "found", "Morna finds Rowan", 240);
  await morna.do("ask", { pub: found(morna, code).pub });
  await until(() => rowan.site.view().asking.length, "and asks", 240);
  await rowan.do("decline", { pub: rowan.site.view().asking[0].pub });
  await rowan.do("username-on", { on: false });
  await rowan.do("username-on", { on: true });
  await mirren.do("topic-add", { word: handle });
  await until(() => found(mirren, code).state === "found", "Mirren finds Rowan, who turned the choice off and on", 240);
  await mirren.do("ask", { pub: found(mirren, code).pub });
  await until(() => rowan.site.view().asking.some((o) => o.name === "Mirren"), "and asks", 240);
  assert.deepEqual(rowan.site.view().asking.map((o) => o.name), ["Mirren"], "Morna, who was declined, is not listed again");
  await rowan.do("accept", { pub: rowan.site.view().asking.find((o) => o.name === "Mirren").pub });
  await until(() => rowan.person(mirren.key)?.online, "and connects", 240);
  assert.deepEqual([rowan.site.view().people.map((p) => p.name), rowan.site.view().blocked.map((p) => p.name), fergus.person(rowan.key)?.online ?? false], [["Mirren"], ["Fergus"], false], "Fergus is still blocked");
});

test("nobody else can answer for a username", { timeout: 1_200_000 }, async (t) => {
  const make = await crowd(t, PORT + 20), net = await joinHolepunch(), fake = await newKeys(), signs = await authorOf(fake);
  t.after(() => net.stop());
  const rowan = await make("Rowan", { ...about("The real one"), topics: [] }), { code, handle } = await named(rowan, "rowan"), { place, key } = await placesOf(code);
  const real = (await authorOf(rowan.me)).by, card = () => seal(key, { name: "Rowan", text: "The real one", at: Date.now(), open: true, handle: "rowan" });
  const copies = Array.from({ length: 150 }, () => pairOfKeys(randomBytes(32)));
  for (let at = 0; at < copies.length; at += 15) await Promise.all(copies.slice(at, at + 15).map(async (pair) => { await net.leave(pair, await card()); await net.announce(place, pair); }));
  const there = (await net.lookup(place)).map((k) => k.toString("hex")), hostile = copies.map((pair) => pair.publicKey.toString("hex")).filter((k) => there.includes(k));
  step(`${hostile.length} of 150 copies answer at Rowan's place in one look`);
  assert.ok(hostile.length > 20, "the copies are there to be chosen");
  const mirren = await make("Mirren", { ...about("Bookbinder"), topics: [], people: { [fake.pub]: { name: "Mallory", text: "", mayPhoto: false, messages: [] } } });
  await mirren.do("topic-add", { word: handle });
  await until(() => found(mirren, code).state === "found", "Mirren finds one person", 360);
  assert.equal(mirren.site.view().sought.length, 1);
  assert.equal(found(mirren, code).pub, b64(sealingPub(Buffer.from(real, "hex"))), "whose key is Rowan's");
  assert.equal(found(mirren, code).open, false, "with Rowan's profile, not a copy's");

  const line = await lineTo(net, fake, mirren.key);
  t.after(() => line.stop());
  await until(line.open, "a contact calls", 120);
  const { claim } = await authorOf(rowan.me);
  await line.ask({ ask: "hello", name: "Rowan", signs: claim, handle: "rowan" });
  await until(() => mirren.person(fake.pub).name === "Rowan", "and says their name is Rowan");
  assert.equal(mirren.person(fake.pub).username, undefined, "a claim made for another person gives no username");
  await line.ask({ ask: "hello", name: "Rowan", signs: signs.claim, handle: "rowan" });
  await until(() => mirren.person(fake.pub).username, "their own claim does");
  assert.equal(mirren.person(fake.pub).username, `@rowan.${await codeOf(signs.by)}`);
  assert.notEqual(await codeOf(signs.by), code);
});

test("a website is confirmed only when it and the profile name each other", { timeout: 900_000 }, async (t) => {
  let link = "";
  const far = ["93.184.216.34"], tag = () => `<a href="${link}">Moonlight</a>`, head = (response) => response.writeHead(200, { "content-type": "text/html" });
  const sites = {
    "rowan.example": { at: far, answer: page(() => `<title>Rowan</title>${tag()}`) },
    "tag.example": { at: far, answer: page(() => `<meta name="moonlight" content="${link.split("#")[1]}">`) },
    "silent.example": { at: far, answer: page(() => `<!-- ${tag()} --><p>${link}</p>`) },
    "guest.example": { at: far, answer: page(() => tag().replace("<a", '<a rel="nofollow ugc"')) },
    "moved.example": { at: far, answer: (_, response) => response.writeHead(302, { location: "https://rowan.example/" }).end() },
    "same.example": { at: far, answer: (request, response) => (request.url === "/" ? response.writeHead(302, { location: "/home" }).end() : head(response).end(tag())) },
    "round.example": { at: far, answer: (_, response) => response.writeHead(302, { location: "/" }).end() },
    "huge.example": { at: far, answer: (_, response) => { head(response).write(tag()); for (let n = 0; n < 20; n++) response.write(" ".repeat(100_000)); response.end(); } },
    "slow.example": { at: far, answer: (_, response) => { head(response).write(tag()); const more = setInterval(() => response.write(" "), 200); response.on("close", () => clearInterval(more)); } },
    "inside.example": { at: ["192.168.1.1"], answer: page(tag) },
    "mixed.example": { at: [...far, "::1"], answer: page(tag) },
  };
  const { web, asked } = await websites(t, sites), make = await crowd(t, PORT + 40, undefined, { websites: { ...web, within: 4000 } });
  const rowan = await make("Rowan", { ...about("Photographs"), topics: [] }), mirren = await make("Mirren", { ...about("Bookbinder"), topics: [] }), { code } = await named(rowan, "rowan", "rowan.example");
  link = mine(rowan).link;
  assert.equal(await refused(rowan, "username-save", { name: "rowan", site: "photos.example/rowan" }), "Use a whole website, such as rowan.example");
  assert.equal(await refused(rowan, "username-save", { name: "rowan", site: "127.0.0.1" }), "Use a whole website, such as rowan.example");
  await mirren.do("topic-add", { word: link });
  await until(() => found(mirren, code).site === "rowan.example", "Mirren sees the website", 240);
  assert.deepEqual([asked.length, found(mirren, code).siteCheck], [0, null], "nothing is asked of it before a press");
  await mirren.do("username-check", { code });
  assert.equal(found(mirren, code).siteCheck.state, "both");
  assert.deepEqual([asked.length, asked[0].path, asked[0].headers.cookie, asked[0].headers.referer, JSON.stringify(asked[0].headers).includes(code)], [1, "/", undefined, undefined, false], "one plain request, which doesn't say who is looked up");
  const told = {};
  for (const site of Object.keys(sites)) {
    await rowan.do("username-save", { name: "rowan", site });
    await rowan.do("username-check", { code });
    const { state, to } = mine(rowan).siteCheck;
    told[site] = to ? `${state} ${to}` : state;
  }
  step(JSON.stringify(told));
  assert.deepEqual(told, { "rowan.example": "both", "tag.example": "both", "silent.example": "silent", "guest.example": "silent", "moved.example": "moved rowan.example", "same.example": "both", "round.example": "away", "huge.example": "large", "slow.example": "slow", "inside.example": "private", "mixed.example": "private" });
  assert.ok(!asked.some(({ host }) => ["inside.example", "mixed.example"].includes(host)), "a private address is never called");
  link = link.replace(code, "k7m2p9xq4t8hw3cd");
  await rowan.do("username-save", { name: "rowan", site: "rowan.example" });
  await rowan.do("username-check", { code });
  assert.equal(mine(rowan).siteCheck.state, "silent", "a site that names another username doesn't count");
});

test("a copy of 0.7.0 keeps working beside one with a username", { timeout: 900_000, skip: !existsSync(join(HERE, ".git")) && "needs the git history, which holds 0.7.0" }, async (t) => {
  const old = mkdtempSync(join(tmpdir(), "moonlight-old-")), folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
  process.on("exit", () => [old, folder].forEach((one) => rmSync(one, { recursive: true, force: true })));
  execFileSync("tar", ["-x", "-C", old], { input: execFileSync("git", ["-C", HERE, "archive", RELEASE], { maxBuffer: 200_000_000 }) });
  symlinkSync(join(HERE, "node_modules"), join(old, "node_modules"));
  const { startSite } = await import(join(old, "src/site.js")), make = await crowd(t, PORT + 60), word = `harbour ${b64(randomBytes(6))}`;
  const rowan = await make("Rowan", { ...about("Photographs"), topics: [] }), { handle } = await named(rowan, "rowan");
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Fergus", broadcast: true, page: { title: "", text: "Boatbuilder" }, people: {}, topics: [], pausedForNames: true }));
  const fergus = await startSite({ folder, port: PORT + 80 });
  t.after(() => fergus.stop());
  await openPage(fergus);
  await ok(fergus, "topic-add", { word: handle });
  await ok(fergus, "topic-add", { word });
  await rowan.do("topic-add", { word });
  await until(() => fergus.view().seen.some((o) => o.word === word.toLowerCase()), "0.7.0 finds Rowan on a topic", 240);
  assert.equal(fergus.view().seen.length, 1, "and by username finds nobody");
  await ok(fergus, "ask", { pub: fergus.view().seen[0].pub });
  await until(() => rowan.site.view().asking.length, "0.7.0 asks", 240);
  assert.equal(rowan.site.view().asking[0].username, undefined);
  await rowan.do("accept", { pub: rowan.site.view().asking[0].pub });
  await until(() => fergus.view().people[0]?.online && rowan.site.view().people[0]?.online, "they connect", 240);
  await ok(fergus, "message", { key: rowan.key, text: "From 0.7.0" });
  await rowan.do("message", { key: rowan.site.view().people[0].key, text: "From the new one" });
  await until(() => rowan.site.view().people[0].messages.length === 2 && fergus.view().people[0].messages.length === 2, "and messages go both ways");
  assert.equal(rowan.site.view().people[0].username, undefined, "0.7.0 has no username to tell");
});
