import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import Corestore from "corestore";
import Hyperdrive from "hyperdrive";
import { joinHolepunch } from "../src/holepunch.js";
import { newKeys } from "../src/seal.js";
import { step, until } from "./help.mjs";
import { counted, creatorWith, crowd, film, follows } from "./crowd.mjs";

const PORT = Number(process.env.PORT ?? 12120);

async function changeLastBlock(folder, { key, secret }, id) {
  const store = new Corestore(join(folder, "followed")), drive = new Hyperdrive(store, Buffer.from(key, "hex"), { encryptionKey: Buffer.from(secret, "hex") });
  await drive.ready();
  const { value: { blob } } = await drive.entry(`/media/${id}`), { core } = await drive.getBlobs(), index = blob.blockOffset + blob.blockLength - 1;
  const block = await core.get(index, { wait: false, raw: true });
  block[block.length - 1] ^= 1;
  const batch = core.core.state.storage.write();
  batch.putBlock(index, block);
  await batch.flush();
  assert.ok((await core.get(index, { wait: false, raw: true })).equals(block), "the byte is changed on the disk");
  await drive.close();
  await store.close();
  return (blob.blockLength - 1) * 65_536;
}

test("a follower refuses a changed piece and takes it from someone else", { timeout: 900_000 }, async (t) => {
  const make = await crowd(t, PORT), { rowan, keys, creator } = await creatorWith(make, { followers: 3 }), video = film(3_000_000);
  const [mirren, isla] = await Promise.all([0, 1].map((n) => make(`Follower ${n + 1}`, { me: keys[n], ...follows(creator, { helps: true }) })));
  const id = await rowan.post("The harbour", video);
  await until(() => [mirren, isla].every((one) => one.has(creator.pub, "The harbour")), "both supporters have the video", 240);
  await counted(rowan, ["Follower 1", "Follower 2"]);
  const feeds = mirren.saved().people[creator.pub].feeds;
  await Promise.all([rowan.stop(), mirren.stop(), isla.stop()]);
  const honest = await changeLastBlock(mirren.folder, feeds[0], id);

  await mirren.start();
  const fergus = await make("Follower 3", { me: keys[2], ...follows(creator, { feeds }) }), kept = join(fergus.folder, "kept");
  const part = () => { const [person] = existsSync(kept) ? readdirSync(kept) : [], file = person && join(kept, person, `${id}.part`); return file && existsSync(file) ? statSync(file).size : 0; };
  await until(() => part() === honest, "Fergus takes every piece from Mirren but the changed one", 180);
  assert.ok(!fergus.has(creator.pub, "The harbour"));
  await isla.start();
  await until(() => fergus.has(creator.pub, "The harbour"), "and takes that one from Isla", 240);
  assert.ok((await fergus.file(creator.pub, id)).equals(video), "whole");
});

test("a supporter who has passed on the day's upload stops announcing the feed", { timeout: 900_000 }, async (t) => {
  const make = await crowd(t, PORT + 5), { rowan, keys, creator } = await creatorWith(make, { followers: 2 }), video = film(4_000_000), net = await joinHolepunch();
  t.after(() => net.stop());
  const mirren = await make("Follower 1", { me: keys[0], sharing: { upload: 0.002 }, ...follows(creator, { helps: true }) });
  await rowan.post("The harbour", video);
  await until(() => mirren.has(creator.pub, "The harbour"), "Mirren has the video", 240);
  await counted(rowan, ["Follower 1"]);
  const { feeds } = mirren.saved().people[creator.pub], { discoveryKey } = mirren.site.flock.followed.drive(creator.pub), peer = mirren.site.flock.followed.peer();
  let found = [];
  const announced = async () => { found = (await net.lookup(discoveryKey)).map((key) => key.toString("hex")); return found.includes(peer); };
  while (!(await announced())) await new Promise((again) => setTimeout(again, 500));
  step("Mirren announces the feed");
  await rowan.stop();
  const fergus = await make("Follower 2", { me: keys[1], ...follows(creator, { feeds }) });
  await until(() => mirren.site.view().passed >= 2_000_000, "Mirren passes on the day's 2 MB", 240);
  await until(() => !mirren.site.flock.followed.announcing(creator.pub), "and stops announcing the feed");
  while (await announced()) await new Promise((again) => setTimeout(again, 500));
  step("nobody finds Mirren under the feed any more");
  assert.ok(!fergus.has(creator.pub, "The harbour"), "Fergus waits for someone else");
  assert.ok(mirren.saved().passed.bytes < 4_000_000);
  await rowan.start();
  await until(() => fergus.has(creator.pub, "The harbour"), "and has the video once Rowan is back", 240);
});

test("a supporter on battery passes nothing on until it is on mains power", { timeout: 900_000 }, async (t) => {
  const make = await crowd(t, PORT + 9), { rowan, keys, creator } = await creatorWith(make, { followers: 1 });
  let battery = true;
  const mirren = await make("Follower 1", { me: keys[0], ...follows(creator, { helps: true }) }, { battery: async () => battery });
  await rowan.post("The harbour", film(300_000));
  await until(() => mirren.has(creator.pub, "The harbour"), "Mirren has the video, on battery", 240);
  await rowan.post("Later");
  await until(() => mirren.has(creator.pub, "Later"), "and a later post", 240);
  assert.equal(mirren.site.flock.followed.announcing(creator.pub), false);
  battery = false;
  await mirren.stop();
  await mirren.start();
  await until(() => mirren.site.flock.followed.announcing(creator.pub), "on mains power, Mirren announces the feed");
});
