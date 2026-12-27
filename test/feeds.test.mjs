import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ok, step, until } from "./help.mjs";
import { fakeStripe, KEY } from "./fake-stripe.mjs";
import { counted, creatorWith, crowd, film, follows } from "./crowd.mjs";

const PORT = Number(process.env.PORT ?? 12140);
const holds = (folder, bytes) => readdirSync(folder, { recursive: true, withFileTypes: true }).some((one) => one.isFile() && readFileSync(join(one.parentPath, one.name)).includes(bytes));

test("a supporter carries a paid post they can't open, and the buyer opens it once it is paid", { timeout: 900_000 }, async (t) => {
  const fake = await fakeStripe(t), make = await crowd(t, PORT, fake.url), { rowan, keys, creator } = await creatorWith(make, { followers: 2, places: 1 }), video = film(3_000_000), free = film(1_000_000);
  await rowan.do("pay-key", { key: KEY, currency: "gbp" });
  const [mirren, fergus] = await Promise.all([0, 1].map((n) => make(`Follower ${n + 1}`, { me: keys[n], ...follows(creator, n === 0 && { helps: true }) })));
  await rowan.post("A free one", free);
  const id = await rowan.post("the-secret-caption", video, { price: 300, title: "Estuary at dawn" });
  const locked = (one) => one.person(creator.pub)?.posts?.find((post) => post.title === "Estuary at dawn");
  await until(() => mirren.has(creator.pub, "A free one") && locked(mirren)?.locked && locked(fergus)?.locked, "both see the locked post", 240);
  await counted(rowan, ["Follower 1"]);
  await until(() => mirren.site.flock.followed.carried(creator.pub) > 4_000_000 && mirren.site.flock.followed.complete(creator.pub), "Mirren holds all of the feed");
  assert.ok(holds(mirren.folder, free.subarray(10_000, 10_100)), "the free file's bytes are found in Mirren's folder");
  for (const at of [0, 1_000_000, 2_900_000]) assert.ok(!holds(mirren.folder, video.subarray(at, at + 100)), "the paid file's are not");
  assert.ok(!holds(mirren.folder, "the-secret-caption"));

  const { url } = await (await ok(fergus.site, "unlock", { key: creator.pub, post: locked(fergus).id })).json(), sent = rowan.site.flock.own.sent(), passed = mirren.site.view().passed;
  assert.ok(url.startsWith("https://buy.stripe.com/test_"));
  fake.pay([...fake.links.values()].find((link) => link.url === url));
  await until(() => fergus.has(creator.pub, "the-secret-caption"), "Fergus opens it once Stripe says it is paid", 240);
  assert.ok((await fergus.file(creator.pub, id)).equals(video), "whole");
  const own = rowan.site.flock.own.sent() - sent, theirs = mirren.site.view().passed - passed;
  step(`Rowan's computer sent ${own} bytes of it, and Mirren's ${theirs}`);
  assert.ok(theirs >= video.length && own < 100_000, "Mirren carried it");
  assert.ok(locked(mirren).locked, "and it stays locked for Mirren");
  await until(() => rowan.saved().posts[0].got?.[fergus.key], "Rowan's computer hears that it arrived");
});

test("a follower whose access is taken away gets no later post, and keeps what arrived", { timeout: 900_000 }, async (t) => {
  const make = await crowd(t, PORT + 5), { rowan, keys, creator } = await creatorWith(make, { followers: 2 });
  await rowan.post("Before", film(500_000));
  const [mirren, fergus] = await Promise.all([0, 1].map((n) => make(`Follower ${n + 1}`, { me: keys[n], ...follows(creator) })));
  await until(() => [mirren, fergus].every((one) => one.has(creator.pub, "Before")), "both have the first post", 240);
  const [before] = fergus.saved().people[creator.pub].feeds;
  await rowan.do("share", { key: fergus.key, on: false });
  await rowan.post("After");
  await until(() => mirren.has(creator.pub, "After"), "Mirren has the later post", 240);
  const [after] = mirren.saved().people[creator.pub].feeds;
  assert.ok(after.key !== before.key && after.secret !== before.secret, "it is in a new feed with a new key");
  await until(() => fergus.person(creator.pub).shares === false, "Fergus has visited since");
  await rowan.do("connect", { key: fergus.key });
  await until(() => fergus.site.view().asking.length, "and visited again");
  assert.ok(!fergus.has(creator.pub, "After") && fergus.has(creator.pub, "Before"));
  const held = () => fergus.saved().people[creator.pub].feeds;
  assert.ok(!held()?.some((feed) => feed.key === after.key), "with no key for the new feed");
  await until(() => held() === undefined, "and none for the old one", 30);
  await rowan.do("share", { key: fergus.key, on: true });
  await until(() => fergus.has(creator.pub, "After"), "given access again, Fergus has it", 240);
});
