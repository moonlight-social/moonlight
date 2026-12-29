import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { crowd } from "./crowd.mjs";
import { call, mp4, openBrowser, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 13300), sum = (bytes) => createHash("sha256").update(bytes).digest("hex"), NONE = Buffer.alloc(0);
const known = (name) => ({ name, text: "", mayPhoto: true, shares: true, messages: [] });
const error = async (r) => [r.status, (await r.json()).error];

test("a video of over 50 MB in a post waits for Download, can be cancelled, carries on after a restart, and plays without being read whole", { timeout: 400_000 }, async (t) => {
  const make = await crowd(t, PORT), [me, them] = [await newKeys(), await newKeys()];
  const rowan = await make("Rowan", { me, people: { [them.pub]: known("Mirren") } }), mirren = await make("Mirren", { me: them, people: { [me.pub]: known("Rowan") } });
  await until(() => mirren.person(me.pub).online && rowan.person(them.pub).online, "they are connected", 270);
  const up = async (bytes, type) => (await (await rowan.do("media", bytes, type)).json()).id, { bytes } = mp4(150_000_000, NONE), photo = randomBytes(60_000);
  const [film, shot] = [await up(bytes, "video/mp4"), await up(photo, "image/jpeg")], file = await up(randomBytes(100), "application/octet-stream");
  assert.deepEqual(await error(await call(rowan.site, "post-create", { text: "", media: [file] })), [400, "Use a JPEG, PNG or WebP photo, or an MP4 video"]);
  assert.deepEqual(await error(await call(rowan.site, "story-create", { text: "", media: film })), [400, "A story holds a photo or video of up to 50 MB"]);
  assert.deepEqual(await error(await call(rowan.site, "post-create", { text: "", media: [film], public: true })), [400, "Public takes a photo or video of up to 25 MB"]);
  await rowan.do("post-create", { text: "The whole walk", media: [film, shot], share: true });
  assert.equal(rowan.site.view().posts[0].sharing, false, "a post holding one can't be shared on");
  const media = () => mirren.person(me.pub).posts?.find((post) => post.text === "The whole walk")?.media, got = () => mirren.site.view().getting[film] ?? 0, at = { key: me.pub, id: film };
  await until(() => media()?.[1].have, "the photo comes by itself");
  assert.deepEqual([media()[0].have, media()[0].press, mirren.site.view().keeping], [false, true, photo.length], "and the video waits");

  const dir = join(mirren.folder, "kept"), part = () => readdirSync(dir, { recursive: true }).find((name) => name.endsWith(`${film}.part`));
  await mirren.do("post-get", at);
  await until(() => got() > 5, "it comes once Mirren asks");
  await mirren.do("post-stop", at);
  await until(() => !part() && !mirren.site.view().getting[film], "Cancel stops it and leaves nothing behind");
  assert.deepEqual([media()[0].have, media()[0].press, media()[0].asked], [false, true, undefined]);

  await mirren.do("post-get", at);
  await until(() => got() > 20, "it is part of the way");
  await mirren.stop();
  const had = statSync(join(dir, part())).size;
  assert.ok(had > 20_000_000 && had < bytes.length, `${had} bytes are kept`);
  await mirren.start();
  const from = [];
  await until(() => { if (got()) from.push(got()); return media()?.[0].have; }, "after a restart it finishes", 270);
  assert.ok(from[0] >= Math.floor((had / bytes.length) * 100), `it carried on from ${from[0]}%`);

  const { url } = await (await mirren.do("media-link", at)).json(), whole = await fetch(mirren.site.url + url), some = await fetch(mirren.site.url + url, { headers: { range: "bytes=1000-1999" } });
  assert.deepEqual([whole.status, sum(Buffer.from(await whole.arrayBuffer()))], [200, sum(bytes)], "whole");
  assert.deepEqual([some.status, some.headers.get("content-range"), some.headers.get("content-type")], [206, `bytes 1000-1999/${bytes.length}`, "video/mp4"]);
  assert.ok(Buffer.from(await some.arrayBuffer()).equals(bytes.subarray(1000, 2000)));
  assert.equal((await fetch(mirren.site.url + url, { headers: { range: `bytes=${bytes.length}-` } })).status, 416);
  assert.equal((await fetch(`${mirren.site.url}/play/${"x".repeat(32)}`)).status, 404, "a link nobody made plays nothing");
  assert.equal((await (await mirren.do("media-link", at)).json()).url, url, "one video has one link");
  await rowan.do("post-delete", { id: rowan.site.view().posts[0].id });
  await until(() => !media() && !readdirSync(dir, { recursive: true }).some((name) => name.endsWith(film)), "deleting the post deletes the copy");
  assert.equal((await fetch(mirren.site.url + url)).status, 404);
});

test("the page posts a large video, and shows its size, its progress and its player", { timeout: 300_000 }, async (t) => {
  const make = await crowd(t, PORT + 5), [me, them] = [await newKeys(), await newKeys()];
  const rowan = await make("Rowan", { me, people: { [them.pub]: known("Mirren") } }), mirren = await make("Mirren", { me: them, people: { [me.pub]: known("Rowan") } });
  await until(() => mirren.person(me.pub).online, "they are connected", 270);
  const open = await openBrowser(t, 1100, 800), id = (await (await rowan.do("media", mp4(60_000_000, NONE).bytes, "video/mp4")).json()).id;
  await rowan.do("post-create", { text: "The whole walk", media: [id] });
  await until(() => mirren.person(me.pub).posts?.length, "the post arrives");
  const seen = await open(`${mirren.site.url}/#key=${mirren.site.key}`, async () => {
    const find = async (what) => { for (const end = Date.now() + 60_000; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) { const met = what(); if (met) return met; } throw new Error(`never: ${what}`); };
    const one = (at) => document.querySelector(at), out = {};
    await find(() => one(".media.press"));
    out.waits = [one(".media.press small").textContent, one(".media.press button").ariaLabel];
    one(".media.press button").click();
    await find(() => one(".media.press[data-getting]"));
    out.comes = [/^\d+% of 60 MB$/.test(one(".media.press small").textContent), one(".media.press button").ariaLabel, one(".media.press .got").getBoundingClientRect().height > 0];
    const video = await find(() => one("video.media"));
    out.plays = new URL(video.src).pathname.startsWith("/play/");
    history.replaceState({ name: "settings" }, "");
    dispatchEvent(new PopStateEvent("popstate", { state: { name: "settings" } }));
    const space = await find(() => one("[data-keep='sharing kept']"));
    out.space = [space.closest("label").textContent, space.value];
    space.value = "2"; space.dispatchEvent(new Event("change"));
    return out;
  });
  assert.deepEqual(seen, { waits: ["60 MB", "Download"], comes: [true, "Cancel", true], plays: true, space: ["Other people's posts, GB60 MB used", "5"] });
  await until(() => mirren.site.view().sharing.kept === 2, "Settings keeps the space", 15);
  assert.ok(existsSync(join(mirren.folder, "kept")));
});
