import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { joinHolepunch } from "../src/holepunch.js";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { fakeStripe, KEY } from "./fake-stripe.mjs";
import { call, lineTo, ok, openBrowser, openPage, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 9120), PREVIEW = "/9j/4AAQSkZJRgABAQAAAQABAAD/wAALCAAIAAgBAREA/9k=";
const known = (name) => ({ name, text: "", mayPhoto: true, shares: true, messages: [] });
const said = async (r) => (await r.json()).error;
const made = (folder, value) => writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), people: {}, ...value }));
const film = Buffer.concat([Buffer.from("1a45dfa3", "hex"), randomBytes(700_000)]);

test("a post holds four, and one payment opens them all", { timeout: 400_000 }, async (t) => {
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-"))), [rowan, mirren, isla] = [await newKeys(), await newKeys(), await newKeys()], fake = await fakeStripe(t);
  made(folders[0], { me: rowan, name: "Rowan", people: { [mirren.pub]: known("Mirren"), [isla.pub]: known("Isla") } });
  made(folders[1], { me: mirren, name: "Mirren", people: { [rowan.pub]: known("Rowan") } });
  const start = (i) => startSite({ folder: folders[i], port: PORT + i, stripe: fake.url }), a = await start(0), net = await joinHolepunch(), line = await lineTo(net, isla, rowan.pub);
  let b = await start(1);
  t.after(async () => { await line.stop(); await Promise.all([a.stop(), b.stop(), net.stop()]); folders.forEach((f) => rmSync(f, { recursive: true })); });
  await Promise.all([a, b].map(openPage));
  await ok(a, "pay-key", { key: KEY, currency: "gbp" });
  const upload = async (bytes, type = "image/jpeg") => (await (await ok(a, "media", bytes, type)).json()).id;
  const setOf = async () => { const files = [randomBytes(500_000), film, randomBytes(30_000), randomBytes(40_000)], ids = []; for (const [n, bytes] of files.entries()) ids.push(await upload(bytes, n === 1 ? "video/webm" : "image/jpeg")); return { files, ids }; };
  const theirs = () => b.view().people[0].posts ?? [], whole = (post, n) => post?.media.length === n && post.media.every((m) => m.have);
  const got = async (id) => Buffer.from(await (await ok(b, "media-get", { key: rowan.pub, id })).arrayBuffer());

  const free = await setOf(), fifth = await upload(randomBytes(20_000));
  assert.equal(await said(await call(a, "post-create", { text: "Five", media: [...free.ids, fifth] })), "A post holds up to 4 photos or videos");
  assert.equal(await said(await call(a, "post-create", { text: "Twice", media: [free.ids[0], free.ids[0]] })), "Add your photos and videos again");
  assert.equal(await said(await call(a, "post-create", { text: "One has gone", media: [free.ids[0], randomUUID()] })), "Add your photos and videos again");
  assert.equal(a.view().posts.length, 0, "nothing refused is posted");
  await ok(a, "post-create", { text: "Four from the estuary", media: free.ids });
  await until(() => whole(theirs()[0], 4), "all four reach Mirren");
  assert.deepEqual(theirs()[0].media.map((m) => [m.id, m.type]), free.ids.map((id, n) => [id, n === 1 ? "video/webm" : "image/jpeg"]), "in the order they were posted");
  for (const [n, id] of free.ids.entries()) assert.ok((await got(id)).equals(free.files[n]), `file ${n + 1} arrived whole`);

  const paid = await setOf();
  await ok(a, "post-create", { text: "The words", media: paid.ids, price: 300, title: "The estuary set", preview: PREVIEW });
  const { id } = a.view().posts[0], seen = () => theirs().find((p) => p.id === id);
  await until(() => seen() && line.open(), "the locked set reaches Mirren");
  assert.deepEqual([seen().locked, seen().kind, seen().holds, seen().media], [true, "photo", { photos: 3, videos: 1 }, []]);
  for (const hidden of ["The words", ...paid.ids]) assert.ok(!readFileSync(join(folders[1], "data.json"), "utf8").includes(hidden));
  const pay = (url) => fake.pay([...fake.links.values()].find((link) => link.url === url));
  pay((await (await ok(b, "unlock", { key: rowan.pub, post: id })).json()).url);
  await until(() => whole(seen(), 4), "one payment opens all four");
  assert.deepEqual(seen().media.map((m) => m.id), paid.ids);
  for (const [n, one] of paid.ids.entries()) assert.ok((await got(one)).equals(paid.files[n]));

  pay((await line.ask({ ask: "buy", post: id })).url);
  await until(() => a.view().posts[0].sold === 2, "Isla has paid too");
  const fetched = async (media, size) => { for (let from = 0; from < size;) { const part = await line.ask({ ask: "media", media, from }); if (!part.ok) return false; from += part.size; } return true; };
  assert.ok(await fetched(paid.ids[0], paid.files[0].length));
  await ok(a, "post-delete", { id });
  assert.ok(existsSync(join(folders[0], "media", paid.ids[3])), "a deleted post is kept until a buyer has every file");
  for (const n of [1, 2, 3]) assert.ok(await fetched(paid.ids[n], paid.files[n].length), `file ${n + 1} after the post was deleted`);
  await until(() => paid.ids.every((one) => !existsSync(join(folders[0], "media", one))), "then its files go");

  const again = await setOf();
  await ok(a, "post-create", { text: "Second set", media: again.ids, price: 300, title: "Second set" });
  const second = a.view().posts[0].id, kept = () => theirs().find((p) => p.id === second);
  await until(() => kept(), "the second set reaches Mirren");
  pay((await (await ok(b, "unlock", { key: rowan.pub, post: second })).json()).url);
  await until(() => whole(kept(), 4), "it opens");
  await b.stop();
  const file = join(folders[1], "data.json"), data = JSON.parse(readFileSync(file)), held = data.people[rowan.pub].posts.find((p) => p.id === second);
  held.media = held.media.slice(0, 1);
  writeFileSync(file, JSON.stringify(data));
  await ok(a, "post-edit", { id: second, text: "Changed after the sale", price: 300, title: "Second set" });
  b = await start(1);
  openPage(b);
  await until(() => whole(kept(), 4), "a buyer whose older copy kept only the first gets the rest");
  assert.deepEqual([kept().text, kept().media.map((m) => m.id)], ["Second set", a.view().posts.find((p) => p.id === second).media.map((m) => m.id)], "in order, with the words they paid for");
});

test("the post maker takes a set, and Stripe's steps open in a pop-up", { timeout: 120_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), fake = await fakeStripe(t);
  made(folder, { me: await newKeys(), name: "Mirren", hidden: true });
  const b = await startSite({ folder, port: PORT + 3, stripe: fake.url }), open = await openBrowser(t, 390, 844);
  t.after(async () => { await b.stop(); rmSync(folder, { recursive: true }); });
  const seen = await open(`${b.url}/#key=${b.key}`, async () => {
    const find = async (ready) => { for (let i = 0; i < 200; i++) { const found = ready(); if (found) return found; await new Promise((r) => setTimeout(r, 50)); } throw new Error(`never: ${ready}`); };
    const one = (css) => document.querySelector(css), press = (words, within = document) => [...within.querySelectorAll("button, a")].find((b) => b.textContent.trim() === words && b.offsetParent !== null).click(), type = (box, words) => { box.value = words; box.dispatchEvent(new Event("input")); }, out = {};
    const photo = async (wide) => { const canvas = Object.assign(document.createElement("canvas"), { width: wide, height: 100 }); canvas.getContext("2d").fillRect(0, 0, wide, 100); return new File([await new Promise((done) => canvas.toBlob(done, "image/png"))], "photo.png", { type: "image/png" }); };
    const choose = (...files) => { const held = new DataTransfer(); files.forEach((file) => held.items.add(file)); one(".maker .drop").dispatchEvent(new DragEvent("drop", { dataTransfer: held, bubbles: true, cancelable: true })); };
    const set = () => [...document.querySelectorAll(".strip .one[data-item] img")].map((img) => img.naturalWidth), chosen = () => [...document.querySelectorAll(".strip [data-item]")].findIndex((x) => x.getAttribute("aria-pressed") === "true");
    await find(() => one(".head .btn.red"));
    press("New post");
    choose(await photo(101), new File(["x"], "notes.txt", { type: "text/plain" }), new File([new Uint8Array(50_000_001)], "big.png", { type: "image/png" }));
    await find(() => set().length === 1);
    out.unread = one(".maker .note").textContent;
    one("[aria-label='Add more']").click();
    choose(await photo(102), await photo(103), await photo(104), await photo(105));
    await find(() => set().length === 4 && set().every(Boolean));
    out.full = [one(".maker .note").textContent, set(), chosen(), one("[aria-label='Add more']")];
    one("[aria-label='Move left']").click();
    await find(() => set().every(Boolean));
    out.moved = [set(), chosen(), document.activeElement.ariaLabel];
    one("[data-item='0']").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true, cancelable: true }));
    await find(() => set().every(Boolean));
    out.keyed = [set(), chosen(), document.activeElement.ariaLabel];
    one("[aria-label='Remove']").click();
    await find(() => set().every(Boolean));
    out.removed = [set(), Boolean(one("[aria-label='Add more']"))];
    one("[data-shape=Square]").click();
    press("Next");
    await find(() => one(".maker textarea"));
    out.shown = await find(() => { const all = [...document.querySelectorAll(".maker .shots.n3 img")].map((img) => [img.naturalWidth, img.naturalHeight]); return all.every(([wide]) => wide) && all; });
    press("24-hour story");
    out.story = one(".maker .note").textContent;
    type(one(".maker textarea"), "Three from the hill");
    press("Share");
    await find(() => !one(".maker").open && one(".post .shots.n3"));
    history.replaceState({ name: "settings" }, "");
    dispatchEvent(new PopStateEvent("popstate", { state: { name: "settings" } }));
    const steps = (name) => { const sheet = one(".tip[open]"), link = sheet.querySelector("a"), told = [sheet.ariaLabel, link.href, link.target, [...sheet.querySelectorAll("ol > li > strong")].map((x) => x.textContent), sheet.scrollWidth <= innerWidth]; link.addEventListener("click", (e) => e.preventDefault()); link.click(); return find(() => [...sheet.querySelectorAll("button")].find((x) => x.textContent === name)).then((x) => { x.click(); return [...told, sheet.open, document.activeElement.name]; }); };
    await find(() => one("[name=stripe]"));
    press("Get a key");
    out.key = await steps("Paste key");
    one("[name=stripe]").value = "rk_test_madeupforthistest01";
    press("Save key");
    await find(() => !one("[name=stripe]"));
    [...document.querySelectorAll("#app button")].find((x) => x.textContent === "Set up" && x.closest("div").textContent.startsWith("Subscriptions")).click();
    press("Get the link");
    out.portal = await steps("Paste link");
    return out;
  });
  assert.deepEqual(seen, {
    unread: "That photo can't be opened", full: ["Up to 4 per post", [101, 102, 103, 104], 1, null], moved: [[102, 101, 103, 104], 0, "Move left"], keyed: [[101, 102, 103, 104], 1, "Photo 2 of 4"], removed: [[101, 103, 104], true],
    shown: [[101, 100], [100, 100], [104, 100]], story: "A story holds one",
    key: ["Get a Stripe key", "https://dashboard.stripe.com/apikeys/create?name=Moonlight&permissions%5B%5D=rak_payment_links_write&permissions%5B%5D=rak_checkout_session_read&permissions%5B%5D=rak_product_write&permissions%5B%5D=rak_plan_write&permissions%5B%5D=rak_subscription_read&permissions%5B%5D=rak_charge_read", "_blank", ["Create key"], true, false, "stripe"],
    portal: ["Get the Stripe link", "https://dashboard.stripe.com/test/settings/billing/portal", "_blank", ["Cancel subscription", "Activate link"], true, false, "page"],
  });
  assert.deepEqual(b.view().posts.map((p) => [p.text, p.media.length]), [["Three from the hill", 3]]);
});
