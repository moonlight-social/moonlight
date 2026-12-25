import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Corestore from "corestore";
import Hyperdrive from "hyperdrive";
import { followedFeeds } from "../src/feed.js";
import { joinHolepunch } from "../src/holepunch.js";
import { newKeys } from "../src/seal.js";
import { step, until } from "./help.mjs";
import { creatorWith, crowd, film, follows } from "./crowd.mjs";

const claim = async (drive, path, blob) => {
  const blobs = await drive.getBlobs(), { put } = blobs;
  blobs.put = async () => blob;
  await drive.put(path, Buffer.from("x"));
  blobs.put = put;
};

const PORT = Number(process.env.PORT ?? 12240);

test("a creator can't hand out another creator's feed as their own", { timeout: 900_000 }, async (t) => {
  const make = await crowd(t, PORT), { rowan, keys, creator } = await creatorWith(make, { followers: 1 });
  const me = await newKeys(), mallory = await make("Mallory", { me, people: { [keys[0].pub]: { name: "Mirren", text: "", mayPhoto: true, messages: [], follower: true } } });
  const stolen = await rowan.site.flock.own.keyOf("followers");
  let answers = 0;
  mallory.site.flock.own.keyOf = async () => { answers++; return stolen; };
  const people = { ...follows({ pub: me.pub, visits: mallory.site.flock.myVisits }, { feeds: [stolen] }).people, ...follows(creator, { helps: true }).people };
  const mirren = await make("Mirren", { me: keys[0], people });
  assert.equal(mirren.site.flock.followed.drive(me.pub), undefined, "nor from what Mirren's computer kept");
  await until(() => answers > 2, "Mallory has handed out Rowan's feed, and Mirren has come back since");
  await rowan.post("The harbour", film(200_000));
  await until(() => mirren.has(creator.pub, "The harbour"), "Mirren still gets Rowan's post", 240);
  assert.deepEqual([mirren.saved().people[me.pub].feeds, mirren.person(me.pub).posts ?? [], mirren.person(creator.pub).helps], [undefined, [], true]);
});

test("a follower takes nothing from a feed beyond what it may hold", { timeout: 200_000 }, async (t) => {
  const net = await joinHolepunch(), folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-"))), store = new Corestore(folders[0]);
  let calls = 0;
  const server = net.dht.createServer((socket) => { calls++; socket.on("error", () => {}); store.replicate(socket); });
  await server.listen();
  const followed = followedFeeds({ folder: folders[1], changed() {}, spent() {}, mayPass: () => true, diskMax: () => 1e9 });
  await followed.connect(net);
  t.after(async () => { await followed.disconnect(); await followed.close(); await server.close(); await store.close(); await net.stop(); folders.forEach((folder) => rmSync(folder, { recursive: true })); });
  const drive = async (name, fill) => {
    const secret = randomBytes(32), one = new Hyperdrive(store.namespace(name), { encryptionKey: secret });
    await one.ready();
    await fill(one);
    await followed.set(name, [{ name, key: one.key.toString("hex"), secret: secret.toString("hex") }], { helps: true });
    followed.dial(name, server.publicKey);
    return one;
  };
  const video = film(200_000), good = randomUUID(), to = join(folders[1], "out"), lies = { byteLength: 1, blockLength: 100_000, blockOffset: 0, byteOffset: 0 };
  const liar = await drive("liar", async (one) => {
    await one.put(`/media/${good}`, video);
    for (const [path, blob] of [["/media/lie", lies], ["/media/minus", { ...lies, byteLength: -5, blockLength: 1 }], ["/media/far", { ...lies, blockLength: 1, blockOffset: Number.MAX_SAFE_INTEGER - 1 }], ["/posts/huge.json", { ...lies, byteLength: 2_000_000, blockLength: 31 }], ["/posts/none.json", null]]) await claim(one, path, blob);
    await one.put("/posts/fine.json", Buffer.from('{"text":"The harbour"}'));
  });
  await until(() => followed.notes("liar").length, "the honest note is read");
  assert.deepEqual([followed.notes("liar").map(({ value }) => value.text), ["lie", "minus", "far", good].map((id) => followed.file("liar", id)), followed.carried("liar")], [["The harbour"], [false, false, false, true], 4 * 65_536]);
  await assert.rejects(followed.bring("liar", good, video.length - 1, to, null, AbortSignal.timeout(20_000)), /another size/);
  await followed.bring("liar", good, video.length, to, null, AbortSignal.timeout(20_000));
  assert.ok(readFileSync(to).equals(video));

  const feeds = calls;
  await drive("big", async (one) => {
    const { core } = await one.getBlobs();
    await core.append(randomBytes(1_000_000));
    await claim(one, "/media/big", { byteOffset: 0, blockOffset: 0, blockLength: 1, byteLength: 60_000 });
  });
  await until(() => followed.file("big", "big"), "the piece that is too big is asked for");
  await until(() => calls > feeds + 1, "and the line it came on is closed, then opened again", 60);
  assert.equal(await (await followed.drive("big").getBlobs()).core.has(0), false);
  await followed.set("big", []);

  const crowdedDrive = await drive("many", async (one) => { const batch = one.batch(); for (let n = 0; n < 501; n++) await batch.put(`/media/${n}`, Buffer.from("x")); await batch.flush(); });
  await until(() => followed.drive("many").core.length === crowdedDrive.core.length, "a feed of 501 files has arrived");
  await assert.rejects(followed.bring("many", "0", 1, to, null, AbortSignal.timeout(20_000)));

  const theirs = await drive("borrower", async (one) => {
    one.db.metadata.contentFeed = (await liar.getBlobs()).core.key;
    await claim(one, "/posts/a.json", { byteOffset: 0, blockOffset: 0, blockLength: 1, byteLength: 10 });
  });
  await until(() => followed.drive("borrower").core.length === theirs.core.length && followed.drive("borrower").blobs, "a feed that names another feed's files has arrived");
  await followed.set("borrower", []);
  assert.equal(await (await followed.drive("liar").getBlobs()).core.has(0), true);
  await followed.bring("liar", good, video.length, to, null, AbortSignal.timeout(20_000));
  assert.ok(readFileSync(to).equals(video), "whose own files stay");
  step("done");
});
