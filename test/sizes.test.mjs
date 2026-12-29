import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readdirSync } from "node:fs";
import { newKeys } from "../src/seal.js";
import { crowd } from "./crowd.mjs";
import { call, mp4, openBrowser, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 13500), sum = (bytes) => createHash("sha256").update(bytes).digest("hex"), film = (size) => mp4(size, Buffer.alloc(0)).bytes;
const known = (name) => ({ name, text: "", mayPhoto: true, shares: true, messages: [] }), json = async (r) => (await r).json();
const names = (one) => readdirSync(one.folder, { recursive: true });
const up = async (one, bytes, type) => (await json(one.do("media", bytes, type))).id;
async function pair(t, at) {
  const make = await crowd(t, at), [me, them, last] = [await newKeys(), await newKeys(), await newKeys()];
  const rowan = await make("Rowan", { me, people: { [them.pub]: known("Mirren") } }), mirren = await make("Mirren", { me: them, people: { [me.pub]: known("Rowan"), [last.pub]: known("Isla") } });
  return { make, rowan, mirren, last, them, me };
}

test("a photo, a story and a view-once video of over 50 MB each wait for Download, and the video opens once", { timeout: 400_000 }, async (t) => {
  const { rowan, mirren, them, me } = await pair(t, PORT), at = me.pub, them_ = () => mirren.person(at);
  await until(() => them_().online && rowan.person(them.pub).online, "they are connected", 270);
  const photo = randomBytes(55_000_000), tale = film(60_000_000), secret = film(65_000_000);
  await rowan.do("post-create", { text: "Every grain", media: [await up(rowan, photo, "image/jpeg")] });
  await rowan.do("story-create", { text: "The long way home", media: await up(rowan, tale, "video/mp4") });
  await rowan.do("message", { key: them.pub, text: "Only once", media: await up(rowan, secret, "video/mp4"), once: true });
  await until(() => them_().posts?.[0]?.media[0]?.press && them_().stories?.[0]?.media[0]?.press && them_().messages.length === 1, "all three wait");
  assert.deepEqual([them_().messages[0].once, them_().messages[0].media.have, mirren.site.view().keeping], [true, false, 0]);
  const shot = them_().posts[0].media[0], scene = them_().stories[0].media[0], note = them_().messages[0];
  await Promise.all([mirren.do("post-get", { key: at, id: shot.id }), mirren.do("post-get", { key: at, id: scene.id }), mirren.do("file-get", { key: at, id: note.id })]);
  await until(() => them_().posts[0].media[0].have && them_().stories[0].media[0].have && them_().messages[0].media.have, "all three come", 200);
  assert.deepEqual([sum(await mirren.file(at, shot.id)), sum(await mirren.file(at, scene.id))], [sum(photo), sum(tale)]);
  assert.equal((await call(mirren.site, "file-open", { key: at, id: note.media.id })).status, 404, "a view-once video can't be saved");
  const { url } = await json(mirren.do("once-open", { key: at, id: note.id }));
  assert.equal((await call(mirren.site, "once-open", { key: at, id: note.id })).status, 404, "it opens once");
  assert.equal(sum(Buffer.from(await (await fetch(mirren.site.url + url)).arrayBuffer())), sum(secret));
  await mirren.do("once-close", { url });
  assert.equal((await fetch(mirren.site.url + url)).status, 404);
  assert.ok(!names(mirren).some((name) => name.includes(note.media.id)), "and closing it deletes the last copy");
  await until(() => rowan.person(them.pub).messages[0].opened && !names(rowan).some((name) => name.includes(note.media.id)), "from both computers");
});

test("a post with a video of over 50 MB is shared on, comes when asked for, and carries on after a stop", { timeout: 400_000 }, async (t) => {
  const { make, rowan, mirren, last, them, me } = await pair(t, PORT + 10), isla = await make("Isla", { me: last, people: { [them.pub]: known("Mirren") } }), bytes = film(150_000_000);
  await until(() => mirren.person(me.pub).online && isla.person(them.pub).online, "they are connected", 270);
  await rowan.do("post-create", { text: "The whole walk", media: [await up(rowan, bytes, "video/mp4")], share: true });
  const theirs = () => mirren.person(me.pub).posts?.[0], seen = () => isla.site.view().shared[0], got = () => isla.site.view().getting[seen()?.media[0].id] ?? 0;
  await until(() => theirs()?.media[0].press && theirs().share, "Mirren has the post");
  const ask = { key: me.pub, post: theirs().id };
  assert.equal((await call(mirren.site, "pass-on", ask)).status, 409, "she can't share a video she hasn't got");
  await mirren.do("post-get", { key: me.pub, id: theirs().media[0].id });
  await until(() => theirs().media[0].have, "she downloads it", 200);
  await mirren.do("pass-on", ask);
  await until(() => seen()?.media[0].press, "Isla sees it wait");
  const { id } = seen().media[0];
  await isla.do("post-get", { shared: id, size: bytes.length });
  await until(() => got() > 5, "it comes once Isla asks");
  assert.equal(seen().media[0].asked, true);
  await isla.do("post-stop", { shared: id, size: bytes.length });
  await until(() => !names(isla).some((name) => name.endsWith(".part")), "Cancel leaves nothing behind");
  assert.deepEqual([seen().media[0].have, seen().media[0].press], [false, true]);
  await isla.do("post-get", { shared: id, size: bytes.length });
  await until(() => got() > 20, "it is part of the way");
  await isla.stop();
  assert.ok(names(isla).some((name) => name.includes(id) && name.endsWith(".part")));
  await isla.start();
  const from = [];
  await until(() => { if (got()) from.push(got()); return seen()?.media[0].have; }, "after a restart it finishes", 270);
  assert.ok(from[0] >= 15, `it carried on from ${from[0]}%`);
  const { url } = await json(isla.do("media-link", { shared: id }));
  assert.equal(sum(Buffer.from(await (await fetch(isla.site.url + url)).arrayBuffer())), sum(bytes));
});

test("the page takes a photo file of over 50 MB, and downloads a large story from the story itself", { timeout: 300_000 }, async (t) => {
  const { rowan, mirren, me } = await pair(t, PORT + 20), open = await openBrowser(t, 1100, 800);
  await until(() => mirren.person(me.pub).online, "they are connected", 270);
  await rowan.do("story-create", { text: "", media: await up(rowan, film(60_000_000), "video/mp4") });
  await until(() => mirren.person(me.pub).stories?.length, "the story is there");
  const seen = await open(`${mirren.site.url}/#key=${mirren.site.key}`, async () => {
    const find = async (what) => { for (const end = Date.now() + 60_000; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) { const met = what(); if (met) return met; } throw new Error(`never: ${what}`); };
    const one = (at) => document.querySelector(at), out = {}, press = (words) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === words && b.offsetParent).click();
    (await find(() => one("[aria-label^=\"Rowan's story\"]"))).click();
    out.waits = [(await find(() => one(".viewer .media.press small"))).textContent, one(".viewer .media.press button").ariaLabel];
    one(".viewer .media.press button").click();
    await find(() => one(".viewer .media.press[data-getting]"));
    out.plays = new URL((await find(() => one(".viewer .scene video"))).src).pathname.startsWith("/play/");
    one(".viewer [aria-label=Close]").click();
    const canvas = Object.assign(document.createElement("canvas"), { width: 120, height: 100 });
    canvas.getContext("2d").fillRect(0, 0, 120, 100);
    const png = await new Promise((done) => canvas.toBlob(done, "image/png")), big = new File([png, new Uint8Array(51_000_000)], "big.png", { type: "image/png" }), held = new DataTransfer();
    held.items.add(big);
    press("New post");
    out.hint = (await find(() => one(".maker .drop .soft"))).textContent;
    one(".maker .drop").dispatchEvent(new DragEvent("drop", { dataTransfer: held, bubbles: true, cancelable: true }));
    await find(() => one(".maker .strip img"));
    press("Next");
    await find(() => one(".maker textarea"));
    press("Share");
    await find(() => !one(".maker").open);
    return out;
  });
  assert.deepEqual(seen, { waits: ["60 MB", "Download"], plays: true, hint: "Up to 4" });
  assert.equal(mirren.site.view().posts[0].media.length, 1, "the photo is posted");
});

test("a play link ends with its post, and a press counts for one size only", { timeout: 60_000 }, async (t) => {
  const make = await crowd(t, PORT + 30), them = await newKeys(), id = "0b0f8a52-7a86-4a39-9c93-3d1a7a7b1c01", post = (size) => ({ id: "0b0f8a52-7a86-4a39-9c93-3d1a7a7b1c02", at: 1, text: "Walk", media: [{ id, type: "video/mp4", size, have: false }] });
  const rowan = await make("Rowan", { pressed: { [id]: { at: 5, size: 60_000_000 } }, people: { [them.pub]: { ...known("Mirren"), posts: [post(90_000_000)] } } });
  assert.equal(rowan.person(them.pub).posts[0].media[0].press, true, "a file that changed size waits again");
  const film_ = await up(rowan, film(51_000_000), "video/mp4");
  await rowan.do("post-create", { text: "", media: [film_] });
  const { url } = await json(rowan.do("media-link", { id: film_ }));
  assert.equal((await json(rowan.do("media-link", { id: film_ }))).url, url);
  assert.equal((await fetch(rowan.site.url + url, { headers: { range: "bytes=0-9" } })).status, 206);
  await rowan.do("post-delete", { id: rowan.site.view().posts[0].id });
  assert.equal((await fetch(rowan.site.url + url)).status, 404);
});
