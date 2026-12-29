import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fitting } from "../src/space.js";
import { creatorWith, crowd, follows } from "./crowd.mjs";
import { fakeStripe, KEY } from "./fake-stripe.mjs";
import { call, mp4, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 13400), sum = (bytes) => createHash("sha256").update(bytes).digest("hex"), NONE = Buffer.alloc(0), film = (size) => mp4(size, NONE).bytes;
const bytesIn = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).reduce((all, one) => all + statSync(join(one.parentPath, one.name)).size, 0);

test("the newest files fit first, bought ones take no room, and one waiting for a press takes none", () => {
  const one = (name, at, size, more) => ({ name, at, size, ...more });
  const files = [one("old", 1, 40), one("new", 3, 50), one("middle", 2, 60), one("bought", 0, 900, { free: true }), one("film", 9, 80, { waits: true }), one("bought film", 9, 80, { free: true, waits: true })];
  assert.deepEqual([...fitting(files, 100)].map((file) => file.name), ["bought", "new", "old"]);
});

test("a follower's space holds the newest, makes room for what they press, and gives up the oldest", { timeout: 400_000 }, async (t) => {
  const make = await crowd(t, PORT), { rowan, keys, creator } = await creatorWith(make, { followers: 1 }), mirren = await make("Mirren", { me: keys[0], ...follows(creator) });
  const up = async (bytes, type) => (await (await rowan.do("media", bytes, type)).json()).id, photos = [40_000_000, 45_000_000].map((size) => randomBytes(size)), long = film(70_000_000), longer = film(110_000_000);
  const post = async (text, bytes, type) => { const id = await up(bytes, type); await rowan.do("post-create", { text, media: [id] }); return { text, id, key: creator.pub }; };
  const media = ({ text }) => mirren.person(creator.pub)?.posts?.find((one) => one.text === text)?.media[0], states = (...all) => all.map((one) => (media(one).have ? "here" : media(one).press ? "press" : "coming"));
  const older = await post("Older", photos[0], "image/jpeg"), newer = await post("Newer", photos[1], "image/jpeg"), walk = await post("Walk", long, "video/mp4"), march = await post("March", longer, "video/mp4");
  await until(() => [older, newer, walk, march].every(media) && media(older).have && media(newer).have, "both photos arrive by themselves", 270);
  assert.deepEqual(states(older, newer, walk, march), ["here", "here", "press", "press"]);

  for (const kept of [0.05, 1001, "5"]) assert.equal((await call(mirren.site, "sharing", { kept })).status, 400, String(kept));
  await mirren.do("sharing", { kept: 0.1 });
  assert.deepEqual(states(older, newer), ["here", "here"], "85 MB fits in 100");
  const refused = await call(mirren.site, "post-get", { key: march.key, id: march.id });
  assert.deepEqual([refused.status, (await refused.json()).error], [409, "Larger than your 0.1 GB limit"]);
  await mirren.do("post-get", { key: walk.key, id: walk.id });
  assert.deepEqual(states(older, newer, walk), ["press", "press", "coming"], "the photos make room at once");
  await until(() => media(walk).have, "the video arrives");
  assert.equal(sum(await mirren.file(walk.key, walk.id)), sum(long), "whole");
  assert.deepEqual([mirren.site.view().keeping, bytesIn(join(mirren.folder, "kept"))], [long.length, long.length]);
  await until(() => bytesIn(join(mirren.folder, "followed")) < 5_000_000, "and no second copy stays in the feed", 30);

  await mirren.do("post-get", { key: older.key, id: older.id });
  await until(() => media(older).have, "a photo comes back when pressed");
  assert.deepEqual(states(older, walk), ["here", "press"], "in place of the video");
  await mirren.do("sharing", { kept: 1 });
  await until(() => media(newer).have, "with more space the other photo comes back by itself");
  assert.equal(states(walk)[0], "press", "and the video still waits for a press");
  await mirren.stop();
  await mirren.start();
  assert.deepEqual([states(older, newer, walk), mirren.site.view().sharing.kept], [["here", "here", "press"], 1], "all kept through a restart");
});

test("a large video that was bought waits for Download, takes none of the space, and is kept for the buyer until it arrives", { timeout: 400_000 }, async (t) => {
  const fake = await fakeStripe(t), make = await crowd(t, PORT + 5, fake.url), { rowan, keys, creator } = await creatorWith(make, { followers: 1 }), mirren = await make("Mirren", { me: keys[0], ...follows(creator) }), bytes = film(120_000_000);
  await rowan.do("pay-key", { key: KEY, currency: "gbp" });
  await mirren.do("sharing", { kept: 0.1 });
  const id = (await (await rowan.do("media", bytes, "video/mp4")).json()).id, sale = () => mirren.person(creator.pub)?.posts?.find((post) => post.title === "Estuary at dawn");
  await rowan.do("post-create", { text: "The words", media: [id], price: 300, title: "Estuary at dawn" });
  await until(() => sale()?.locked, "it is on sale", 270);
  const { url } = await (await mirren.do("unlock", { key: creator.pub, post: sale().id })).json();
  fake.pay([...fake.links.values()].find((link) => link.url === url));
  await until(() => sale()?.media.length, "it opens once paid", 270);
  assert.deepEqual([sale().media[0].have, sale().media[0].press, rowan.saved().posts[0].got], [false, true, undefined]);
  await mirren.do("post-get", { key: creator.pub, id });
  await until(() => sale().media[0].have, "it comes when asked for, though it is larger than the space", 200);
  assert.equal(sum(await mirren.file(creator.pub, id)), sum(bytes));
  assert.equal(mirren.site.view().keeping, 0);
  await until(() => rowan.saved().posts[0].got?.[mirren.key], "and Rowan's computer hears that it arrived");
});
