import { randomBytes, randomUUID } from "node:crypto";
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { ACCOUNT, fakeCloudflare, NO_PAGES, TOKEN } from "./fake-cloudflare.mjs";
import { call, ok, openBrowser, openPage, step, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 8960), MINUTE = 60_000, PREVIEW = "/9j/4AAQSkZJRgABAQAAAQABAAD/wAALCAAIAAgBAREA/9k=";
const known = (name) => ({ name, text: "", mayPhoto: true, shares: true, messages: [] });
const said = async (r) => (await r.json()).error;
const folders = [];
const temporary = () => { const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")); folders.push(folder); return folder; };
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));
async function siteFor(t, port, value = {}) {
  const folder = temporary(), out = temporary(), fake = await fakeCloudflare(t);
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", page: { title: "", text: "Walks along the estuary" }, people: {}, ...value }));
  const start = () => startSite({ folder, port, cloudflare: fake.url, pagesIn: out }), held = { folder, out, fake, start, site: await start() };
  t.after(() => held.site.stop());
  return held;
}
const upload = async (s, bytes, type = "image/webp") => (await (await ok(s, "media", bytes, type)).json()).id;
const picture = (name) => readFileSync(join(import.meta.dirname, `../public/${name}.webp`));
const web = (s) => s.view().web;
const isOn = (s) => web(s)?.state === "on";
const html = (fake) => fake.get("rowan", "/").bytes.toString();

describe("the public page", { concurrency: true }, () => {
  test("the upload holds the public posts and nothing else", { timeout: 400_000 }, async (t) => {
    const [rowan, mirren] = [await newKeys(), await newKeys()], held = await siteFor(t, PORT, { me: rowan, page: { title: "A title only friends see", text: "Walks & <b>birds</b>" }, people: { [mirren.pub]: known("Mirren") } });
    const { site: a, fake } = held, theirs = temporary();
    writeFileSync(join(theirs, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: mirren, name: "Mirren", people: { [rowan.pub]: known("Rowan") } }));
    const b = await startSite({ folder: theirs, port: PORT + 1 });
    t.after(() => b.stop());
    await Promise.all([a, b].map(openPage));
    await ok(a, "photo", picture("night"), "image/webp");
    await ok(a, "topic-add", { word: "estuary birds" });
    await ok(a, "topic-add", { word: "4jxt-9k2m-pq7r-w0zc" });
    const [tide, secret, paid] = [picture("dusk"), picture("day"), randomBytes(200_000)], shots = [await upload(a, tide), await upload(a, secret)];
    await ok(a, "post-create", { text: "Low tide this morning", media: [shots[0]], public: true });
    await ok(a, "post-create", { text: "Only for friends", media: [shots[1]] });
    await ok(a, "post-create", { text: "Also only for friends" });
    const open = a.view().posts.find((p) => p.public);
    assert.equal(a.view().posts.filter((p) => p.public).length, 1, "a post is for connections and followers unless told otherwise");
    await ok(a, "comment", { post: open.id, text: "A comment nobody outside reads" });
    await ok(a, "web-on", { token: TOKEN, name: "Rowan" });
    await until(() => isOn(a), "the page is up");
    assert.equal(web(a).address, "https://rowan.pages.dev");

    step(`uploaded: ${Object.keys(fake.files("rowan")).join(" ")}`);
    step(html(fake).split("<main")[1]);
    const names = Object.keys(fake.files("rowan"));
    assert.deepEqual(names.map((name) => name.replace(/photo-[\w-]+/, "photo")).sort(), ["/404.html", "/index.html", `/media/${shots[0]}.webp`, "/moonlight.json", "/photo.webp"]);
    assert.ok(fake.get("rowan", `/media/${shots[0]}.webp`).bytes.equals(tide));
    for (const shows of ["Rowan", "Walks &#38; &#60;b&#62;birds&#60;/b&#62;", "Low tide this morning", "estuary birds", "https://mymoonlight.social", `og:image" content="https://rowan.pages.dev/media/${shots[0]}.webp`]) assert.ok(html(fake).includes(shows), shows);
    assert.ok(!/<script|<form|<iframe|<link rel="stylesheet/i.test(html(fake)));
    assert.match(fake.projects.get("rowan").deployments[0].headers, /default-src 'none'/);
    const leaks = [secret, paid].map((bytes) => bytes.toString("latin1")).concat("nly for friends", shots[1], "only friends see", "Mirren", "nobody outside reads", "4jxt-9k2m", rowan.pub, mirren.pub, a.key);
    for (const leak of leaks) assert.ok(!fake.everything().includes(leak), `never uploaded: ${leak.slice(0, 40)}`);
    assert.ok(fake.everything().includes(tide.toString("latin1")), "the search for leaks reads what was uploaded");
    assert.ok(fake.calls.every((c) => !c.agent.includes("Rowan")));
    assert.ok(!JSON.stringify(a.view()).includes(TOKEN), "the page never gets the token back");
    await until(() => b.view().people[0].posts?.find((p) => p.id === open.id)?.public === true, "Mirren sees which post is public");
    assert.equal(b.view().people[0].posts.filter((p) => p.public).length, 1);

    await a.stop();
    writeFileSync(join(held.folder, "data.json"), JSON.stringify({ ...JSON.parse(readFileSync(join(held.folder, "data.json"))), pay: { key: "rk_test_madeup", currency: "gbp", test: true } }));
    const again = held.site = await held.start();
    assert.ok(isOn(again), "a restart changes nothing, so nothing is uploaded");
    await ok(again, "post-create", { text: "What the buyer reads", price: 350, title: "Dawn from the sea wall", public: true });
    const costly = await upload(again, paid, "image/jpeg");
    await ok(again, "post-create", { text: "Words behind the price", media: [costly], price: 1200, title: "The whole set", preview: PREVIEW, public: true });
    await ok(again, "post-edit", { id: open.id, text: "Low tide this morning", public: false });
    assert.equal(web(again).state, "updating");
    await until(() => fake.uploads().length === 2 && isOn(again), "the next upload");
    const [first, second] = fake.uploads();
    step(`${((second.at - first.at) / 1000).toFixed(0)}s between uploads, for three changes`);
    assert.ok(second.at - first.at >= MINUTE - 1000);
    step(html(fake).split("<main")[1]);
    for (const shows of ["Dawn from the sea wall", "£3.50", "The whole set", "£12"]) assert.ok(html(fake).includes(shows), shows);
    for (const leak of ["What the buyer reads", "Words behind the price", PREVIEW, costly, paid.toString("latin1")]) assert.ok(!fake.everything().includes(leak), "nothing paid is uploaded");
    assert.ok(!html(fake).includes("Low tide"), "the post that is no longer public has gone");
    assert.deepEqual(Object.keys(fake.files("rowan")).filter((name) => name.startsWith("/media/")), []);
    assert.equal(fake.get("rowan", `/media/${shots[0]}.webp`).status, 404);
    assert.equal(fake.projects.get("rowan").deployments.length, 1, "and so has the earlier upload that held it");
  });

  test("an edit made with no network is uploaded once, when it is back", { timeout: 400_000 }, async (t) => {
    const { site: a, fake } = await siteFor(t, PORT + 2);
    await ok(a, "post-create", { text: "First words", public: true });
    await ok(a, "web-on", { token: TOKEN, name: "rowan" });
    await until(() => isOn(a), "the page is up");
    fake.down = true;
    const before = fake.calls.length;
    await ok(a, "post-edit", { id: a.view().posts[0].id, text: "Second words" });
    await ok(a, "post-edit", { id: a.view().posts[0].id, text: "Third words" });
    await until(() => web(a).state === "waiting", "Moonlight tries, and waits");
    assert.ok(fake.calls.length > before);
    assert.equal(web(a).trouble, null);
    assert.ok(html(fake).includes("First words"));
    fake.down = false;
    await until(() => isOn(a), "the page is current again", 200);
    step(`uploads: ${fake.uploads().length}`);
    assert.equal(fake.uploads().length, 2);
    assert.ok(html(fake).includes("Third words"));
  });

  test("a post taken off after an upload whose answer was lost goes from the page", { timeout: 400_000 }, async (t) => {
    const held = await siteFor(t, PORT + 8), { site: a, fake } = held;
    await ok(a, "post-create", { text: "Stays up", public: true });
    await ok(a, "web-on", { token: TOKEN, name: "rowan" });
    await until(() => isOn(a), "the page is up");
    fake.silent = true;
    await ok(a, "post-create", { text: "Taken back", public: true });
    await until(() => html(fake).includes("Taken back") && web(a).state === "waiting", "Cloudflare has the post, and Moonlight heard nothing", 200);
    fake.silent = false;
    await ok(a, "post-edit", { id: a.view().posts[0].id, text: "Taken back", public: false });
    assert.notEqual(web(a).state, "on", "Moonlight doesn't call the page current");
    await a.stop();
    const again = held.site = await held.start();
    await until(() => isOn(again) && !html(fake).includes("Taken back"), "the post is gone, after a restart too", 200);
    assert.ok(html(fake).includes("Stays up"));
    assert.equal(fake.projects.get("rowan").deployments.length, 1, "and so is the upload that held it");
  });

  test("a token that can't do the job is refused by name and not kept", { timeout: 120_000 }, async (t) => {
    const { site: a, fake, folder } = await siteFor(t, PORT + 3), file = () => readFileSync(join(folder, "data.json"), "utf8");
    const refused = async (ask, status = 400) => { const r = await call(a, "web-on", { name: "rowan", ...ask }), why = await said(r); step(why); assert.equal(r.status, status, why); assert.equal(web(a), null); return why; };
    assert.equal(await refused({ token: NO_PAGES }), "That token can't make your page. Get a new one.");
    fake.tokens.set("made-up-token-that-only-reads-03", "read");
    assert.equal(await refused({ token: "made-up-token-that-only-reads-03" }), "That token can't make your page. Get a new one.");
    assert.equal(await refused({ token: "made-up-token-nobody-knows-00004" }), "Cloudflare doesn't recognise that token");
    assert.equal(await refused({ token: "short" }), "That isn't a Cloudflare token");
    assert.equal(await refused({ token: TOKEN, name: "not a name" }), "Use letters, numbers and dashes in the address");
    fake.down = true;
    assert.equal(await refused({ token: TOKEN }), "Cloudflare didn't answer. Try again.");
    fake.down = false;
    fake.projects.set("rowan", { name: "rowan", deployments: [] });
    assert.equal(await refused({ token: TOKEN }), "Your Cloudflare account already uses that name");
    fake.projects.clear();
    fake.accounts = [];
    assert.equal(await refused({ token: TOKEN }), "That token can't reach your Cloudflare account. Get a new one.");
    assert.equal(await refused({ token: TOKEN, account: "12" }), "Choose a Cloudflare account");
    assert.equal(await refused({ token: NO_PAGES, account: ACCOUNT }), "That token can't make your page. Get a new one.");
    assert.ok(!/made-up-token/.test(file()), "no refused token is kept");
    assert.equal(fake.projects.size, 0);
    await ok(a, "web-on", { token: TOKEN, name: "rowan", account: ACCOUNT });
    await until(() => isOn(a), "the page is up");
  });

  test("the saved folder opens with no network", { timeout: 120_000 }, async (t) => {
    const { site: a, out, fake } = await siteFor(t, PORT + 4);
    await ok(a, "post-create", { text: "Low tide this morning", media: [await upload(a, picture("dusk"))], public: true });
    await ok(a, "post-create", { text: "Curlews on the mud", public: true });
    await ok(a, "post-create", { text: "Only for friends" });
    const { folder } = await (await ok(a, "web-save")).json(), second = (await (await ok(a, "web-save")).json()).folder;
    assert.deepEqual([folder, second], [join(out, "Moonlight page"), join(out, "Moonlight page 2")], "an earlier folder is never written over");
    step(`saved: ${readdirSync(folder, { recursive: true }).join(" ")}`);
    const seen = await (await openBrowser(t, 390, 844))(pathToFileURL(join(folder, "index.html")).href, async () => {
      await Promise.all([...document.images].map((img) => { img.loading = "eager"; return img.decode(); }));
      return { posts: [...document.querySelectorAll("article p")].map((p) => p.textContent), pictures: [...document.images].map((img) => img.naturalWidth), needs: [...document.querySelectorAll("img,video,link,script")].map((one) => new URL(one.src || one.href).protocol), fits: document.documentElement.scrollWidth <= innerWidth };
    });
    step(JSON.stringify(seen));
    assert.deepEqual(seen, { posts: ["Curlews on the mud", "Low tide this morning"], pictures: [1344], needs: ["file:"], fits: true });
    assert.equal(fake.calls.length, 0, "saving a folder asks Cloudflare for nothing");
  });

  test("turning the page off deletes it, and a refused token can be changed", { timeout: 400_000 }, async (t) => {
    const { site: a, fake } = await siteFor(t, PORT + 5);
    fake.slow = fake.stale = true;
    await ok(a, "web-on", { token: TOKEN, name: "rowan" });
    await until(() => isOn(a), "a page with no posts is up, though a pass ran out and the page took a moment");
    assert.equal(await said(await call(a, "web-on", { token: TOKEN, name: "other" })), "Your page is already on");
    fake.tokens.delete(TOKEN);
    assert.equal(await said(await call(a, "web-off")), "Cloudflare doesn't recognise that token");
    assert.deepEqual([web(a).refused, fake.projects.size], [true, 1], "a page that wasn't deleted isn't shown as off");
    fake.tokens.set("made-up-token-made-later-0000005", "edit");
    await ok(a, "web-token", { token: "made-up-token-made-later-0000005" });
    assert.equal(web(a).refused, false);
    fake.down = true;
    assert.equal(await said(await call(a, "web-off")), "Cloudflare didn't answer. Try again.");
    assert.equal(web(a).address, "https://rowan.pages.dev");
    fake.down = false;
    await ok(a, "web-off");
    assert.deepEqual([web(a), fake.projects.size], [null, 0]);
    await ok(a, "web-on", { token: "made-up-token-made-later-0000005", name: "rowan" });
    await until(() => isOn(a), "the page is up again");
    fake.tokens.clear();
    await call(a, "web-off");
    await ok(a, "web-off", { forget: true });
    assert.equal(web(a), null);
  });

  test("a post begun before the page is on waits while it is turned on", { timeout: 120_000 }, async (t) => {
    const { site: a, fake } = await siteFor(t, PORT + 7, { pay: { key: "rk_test_madeup", currency: "gbp", test: true } });
    const seen = await (await openBrowser(t, 390, 844))(`${a.url}/#key=${a.key}`, `async () => {
      const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error("never: " + what); };
      const button = (label, within = document) => find(() => [...within.querySelectorAll("button")].find((b) => b.textContent.trim() === label), label), seen = {};
      (await button("New post")).click();
      const maker = document.querySelector(".maker");
      (await button("Post text only", maker)).click();
      const text = await find(() => maker.querySelector("textarea"), "the text");
      text.value = "Curlews on the mud";
      text.dispatchEvent(new Event("input"));
      seen.first = (await button("Connections and followers", maker)).getAttribute("aria-pressed");
      (await button("Public", maker)).click();
      seen.says = maker.querySelector(".audience p")?.textContent ?? null;
      (await button("Settings", maker)).click();
      const token = await find(() => document.querySelector("[data-keep=cloud]"), "the token's place");
      await fetch("/api/open-follow", { method: "POST", headers: { authorization: "Bearer " + localStorage.getItem("key") }, body: '{"on":true}' });
      await find(() => [...document.querySelectorAll("label")].find((one) => one.textContent.startsWith("Let anyone follow you"))?.querySelector("input").checked, "news from the site");
      seen.stays = !maker.open && Boolean(document.querySelector("[data-keep=cloud]"));
      seen.address = document.querySelector("[data-keep=cloud-name]").value;
      document.querySelector("[data-keep=cloud]").value = ${JSON.stringify(TOKEN)};
      (await button("Turn on")).click();
      await find(() => maker.open && maker.querySelector("textarea"), "the post again");
      seen.kept = maker.querySelector("textarea").value;
      (await button("Share", maker)).click();
      await find(() => [...document.querySelectorAll(".post .tiny")].some((one) => one.textContent.endsWith("· Public")), "the public post");
      return seen;
    }`);
    step(JSON.stringify(seen));
    assert.deepEqual(seen, { first: "true", says: null, stays: true, address: "rowan", kept: "Curlews on the mud" });
    assert.deepEqual([web(a).address, a.view().username.handle], ["https://moonlight-rowan.pages.dev", "@rowan"], "the page is at the username's address");
    await until(() => fake.get("moonlight-rowan", "/").bytes.toString().includes("Curlews on the mud"), "the post is on the page");
  });

  test("a file too large for Cloudflare can't be made public", { timeout: 120_000 }, async (t) => {
    const { site: a } = await siteFor(t, PORT + 6), most = 25 * 1024 * 1024, why = "Public takes a photo or video of up to 25 MB";
    const large = await upload(a, Buffer.alloc(most + 1, 1), "image/jpeg");
    assert.equal(await said(await call(a, "post-create", { media: [large], public: true })), why);
    await ok(a, "post-create", { media: [large] });
    assert.equal(await said(await call(a, "post-edit", { id: a.view().posts[0].id, text: "", public: true })), why);
    await ok(a, "post-create", { media: [await upload(a, Buffer.alloc(most, 1), "image/jpeg")], public: true });
    assert.deepEqual(a.view().posts.map((p) => p.public === true), [true, false]);
    const mixed = [await upload(a, picture("day")), await upload(a, Buffer.alloc(most + 1, 1), "image/jpeg")];
    assert.equal(await said(await call(a, "post-create", { media: mixed, public: true })), why, "each file is checked, not only the first");
    await ok(a, "post-create", { media: mixed });
  });

  test("a public post shows all four, in order", { timeout: 120_000 }, async (t) => {
    const { site: a, fake } = await siteFor(t, PORT + 16), shots = [];
    for (const name of ["dusk", "day", "night", "dusk"]) shots.push(await upload(a, picture(name)));
    await ok(a, "post-create", { text: "Four from the sea wall", media: shots, public: true });
    await ok(a, "web-on", { token: TOKEN, name: "Rowan" });
    await until(() => isOn(a), "the page is up");
    assert.deepEqual([...html(fake).matchAll(/<img src="media\/([\w-]+)\.webp" alt="Photo"/g)].map(([, id]) => id), shots);
    for (const [n, name] of ["dusk", "day", "night", "dusk"].entries()) assert.ok(fake.get("rowan", `/media/${shots[n]}.webp`).bytes.equals(picture(name)));
  });
});
