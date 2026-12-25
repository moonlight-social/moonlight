import test from "node:test";
import assert from "node:assert/strict";
import { step, until } from "./help.mjs";
import { counted, creatorWith, crowd, film, follows } from "./crowd.mjs";

const PORT = Number(process.env.PORT ?? 12100), SIZE = 20_000_000;

test("supporters carry a creator's posts to everyone else, and when the creator is away", { timeout: 600_000 }, async (t) => {
  const make = await crowd(t, PORT), { rowan, keys, creator } = await creatorWith(make, { followers: 13 }), [last, ...first] = keys;
  await rowan.post("Morning on the estuary");
  const crew = await Promise.all(first.map((me, n) => make(`Follower ${n + 2}`, { me, ...follows(creator, n < 2 && { helps: true }) })));
  await until(() => crew.every((one) => one.has(creator.pub, "Morning on the estuary")), "all 12 have the first post", 240);
  await counted(rowan, ["Follower 2", "Follower 3"]);

  const video = film(SIZE), before = rowan.site.flock.own.sent(), id = await rowan.post("The whole walk", video);
  await until(() => crew.every((one) => one.has(creator.pub, "The whole walk")), "all 12 have the video", 240);
  for (const one of crew) assert.ok((await one.file(creator.pub, id)).equals(video), "whole");
  const copies = (rowan.site.flock.own.sent() - before) / SIZE;
  step(`Rowan's computer sent ${copies.toFixed(2)} copies to 12 followers`);
  assert.ok(copies < 6);

  await rowan.stop();
  const feeds = crew[5].saved().people[creator.pub].feeds, late = await make("Follower 1", { me: last, ...follows(creator, { feeds }) });
  await until(() => late.has(creator.pub, "The whole walk") && late.has(creator.pub, "Morning on the estuary"), "with Rowan's computer off, the thirteenth has both posts", 240);
  assert.ok((await late.file(creator.pub, id)).equals(video), "whole");
  assert.equal(late.person(creator.pub).online, false, "and never reached Rowan");
});
