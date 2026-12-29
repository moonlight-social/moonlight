import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sodium from "sodium-universal";
import { joinHolepunch, pairOfKeys } from "../src/holepunch.js";
import { derive, newKeys, unb64 } from "../src/seal.js";
import { counted, crowd, film, follows } from "./crowd.mjs";
import { fakeStripe, KEY } from "./fake-stripe.mjs";
import { call, lineTo, ok, openBrowser, openPage, step, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 12300), ROOT = join(import.meta.dirname, "..");
const knows = (...people) => ({ people: Object.fromEntries(people.map(([name, { pub }, more]) => [pub, { name, text: "", mayPhoto: true, messages: [], ...more }])) });
const keysFor = (count) => Promise.all(Array.from({ length: count }, newKeys));
const shared = (one, text) => one.site.view().shared.find((p) => (p.title ?? p.text) === text && p.media.every((m) => m.have));
const postOf = (one, key, text) => one.person(key)?.posts?.find((p) => p.text === text);
const holds = (folder, bytes) => readdirSync(folder, { recursive: true, withFileTypes: true }).some((one) => one.isFile() && readFileSync(join(one.parentPath, one.name)).includes(bytes));
const picture = async (one, p) => Buffer.from(await (await one.do("media-get", { shared: p.media[0].id })).arrayBuffer());
const refused = async (one, action, body) => { const answer = await call(one.site, action, body); return [answer.status, (await answer.json()).error]; };
const passOn = (one, key, text) => one.do("pass-on", { key, post: postOf(one, key, text).id });

const hashOf = (bytes) => createHash("sha256").update(bytes).digest("hex");
const signs = async (me) => pairOfKeys(await derive(unb64(me.secret), "share"));
const claimOf = (pub) => Buffer.from(`moonlight author ${pub}`);
function signed(pair, words) {
  const sign = Buffer.alloc(sodium.crypto_sign_BYTES);
  sodium.crypto_sign_detached(sign, Buffer.from(words), pair.secretKey);
  return sign.toString("hex");
}
async function passBy(me, facts, text = "") {
  const pair = await signs(me), said = JSON.stringify({ by: pair.publicKey.toString("hex"), who: createHash("sha256").update(claimOf(me.pub)).digest("base64url"), id: randomUUID(), rev: Date.now(), at: Date.now(), name: "Ailsa", media: [], ...facts });
  return { said, text, sign: signed(pair, `moonlight share ${said.length}\n${said}\n${text}`), at: Date.now(), hops: 1 };
}

test("a shared post reaches connections and followers with its author away, and so do its edits, withdrawal and deletion", { timeout: 600_000 }, async (t) => {
  const make = await crowd(t, PORT), [r, m, i, f, a] = await keysFor(5);
  const raised = { id: randomUUID(), at: Date.now() - 1000, text: "Raised elsewhere", media: [], rev: Date.now() + 3_600_000 };
  const [rowan, mirren] = await Promise.all([make("Rowan", { me: r, posts: [raised], ...knows(["Mirren", m]) }), make("Mirren", { me: m, ...knows(["Rowan", r], ["Isla", i], ["Fergus", f, { follower: true }]) })]);
  const [isla, fergus, ailsa] = await Promise.all([make("Isla", { me: i, ...knows(["Mirren", m], ["Ailsa", a]) }), make("Fergus", { me: f, ...follows({ pub: m.pub, visits: mirren.site.flock.myVisits }) }), make("Ailsa", { me: a, ...knows(["Isla", i]) })]);
  const readers = [isla, fergus, ailsa], video = film(1_500_000), all = (text) => readers.every((one) => shared(one, text));
  await rowan.do("post-edit", { id: raised.id, text: raised.text, share: true });
  const signedNow = rowan.saved().posts.find((p) => p.id === raised.id);
  assert.deepEqual([signedNow.rev, JSON.parse(signedNow.pass.said).rev], [raised.rev + 1, raised.rev + 1], "the first signed version is above anything said of the post before");
  await rowan.post("Not for sharing");
  await rowan.post("The harbour", video, { share: true });
  await until(() => mirren.has(r.pub, "The harbour") && postOf(mirren, r.pub, "The harbour").share && mirren.has(r.pub, "Not for sharing"), "Mirren has both posts");
  assert.equal(postOf(mirren, r.pub, "Not for sharing").share, undefined, "one shows no Share button");
  assert.deepEqual(await refused(mirren, "pass-on", { key: r.pub, post: postOf(mirren, r.pub, "Not for sharing").id }), [409, "Sharing is off for this post"]);

  await rowan.stop();
  await passOn(mirren, r.pub, "The harbour");
  await until(() => shared(isla, "The harbour") && shared(fergus, "The harbour"), "with Rowan's computer off, a connection and a follower have it");
  const theirs = shared(isla, "The harbour");
  assert.deepEqual([theirs.name, theirs.key, theirs.sharers, postOf(mirren, r.pub, "The harbour").share.mine], ["Rowan", null, [m.pub], true]);
  await isla.do("pass-on", { by: theirs.by, id: theirs.id });
  await until(() => all("The harbour"), "Isla shares it on to Ailsa");
  for (const one of readers) assert.ok((await picture(one, shared(one, "The harbour"))).equals(video), "whole");

  await rowan.start();
  const { id } = rowan.site.view().posts[0], edit = (more) => rowan.do("post-edit", { id, text: "The harbour at dawn", ...more }), none = () => readers.every((one) => !one.site.view().shared.length);
  await edit();
  await until(() => all("The harbour at dawn"), "an edit reaches all three");
  assert.ok(readers.every((one) => shared(one, "The harbour at dawn").edited && one.site.view().shared.length === 1));
  await edit({ share: false });
  await until(() => none() && !postOf(mirren, r.pub, "The harbour at dawn").share, "sharing withdrawn, it leaves all three, and Mirren's button goes");
  for (const one of [mirren, ...readers]) assert.deepEqual(readdirSync(join(one.folder, "shared")), [], "with its file");

  await edit({ share: true });
  await until(() => postOf(mirren, r.pub, "The harbour at dawn").share, "allowed again");
  await passOn(mirren, r.pub, "The harbour at dawn");
  await until(() => shared(isla, "The harbour at dawn") && shared(fergus, "The harbour at dawn"), "shared again");
  await isla.do("pass-on", { by: theirs.by, id });
  await until(() => all("The harbour at dawn"), "and on to Ailsa");
  await mirren.do("pass-undo", { by: theirs.by, id });
  await until(none, "Mirren undoes it, and it leaves all three");
  await passOn(mirren, r.pub, "The harbour at dawn");
  await until(() => shared(isla, "The harbour at dawn") && shared(fergus, "The harbour at dawn"), "shared a third time");
  await rowan.do("post-delete", { id });
  await until(() => none() && !mirren.site.view().shared.length, "deleted, it leaves everyone");
});

test("a paid post is shared locked, and 0.7.0 copies keep working and learn nothing", { timeout: 600_000 }, async (t) => {
  const fake = await fakeStripe(t), make = await crowd(t, PORT + 10, fake.url), [r, m, i, f, o] = await keysFor(5);
  const before = realpathSync(mkdtempSync(join(tmpdir(), "moonlight-before-"))), folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
  execFileSync("tar", ["-x", "-C", before], { input: execFileSync("git", ["archive", "609ee09", "src", "public", "package.json"], { cwd: ROOT, maxBuffer: 1e9 }) });
  symlinkSync(realpathSync(join(ROOT, "node_modules")), join(before, "node_modules"));
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), broadcast: true, name: "Finn", me: o, ...knows(["Mirren", m]) }));
  const old = await (await import(pathToFileURL(join(before, "src/site.js")))).startSite({ folder, port: PORT + 19 });
  t.after(async () => { await old.stop(); for (const one of [before, folder]) rmSync(one, { recursive: true }); });
  await openPage(old);
  const [rowan, mirren] = await Promise.all([make("Rowan", { me: r, ...knows(["Mirren", m]) }), make("Mirren", { me: m, ...knows(["Rowan", r], ["Isla", i], ["Finn", o], ["Fergus", f, { follower: true }]) })]);
  const [isla, fergus] = await Promise.all([make("Isla", { me: i, ...knows(["Mirren", m]) }), make("Fergus", { me: f, ...follows({ pub: m.pub, visits: mirren.site.flock.myVisits }) })]);
  await rowan.do("pay-key", { key: KEY, currency: "gbp" });
  const video = film(700_000), hash = hashOf(video), media = await rowan.post("the-secret-caption", video, { price: 300, title: "Estuary at dawn", share: true });
  const bought = () => mirren.person(r.pub)?.posts?.[0];
  await until(() => bought()?.locked && bought().share, "Mirren sees it locked, with a Share button");
  const { url } = await (await mirren.do("unlock", { key: r.pub, post: bought().id })).json();
  fake.pay([...fake.links.values()].find((link) => link.url === url));
  await until(() => mirren.has(r.pub, "the-secret-caption") && bought().share, "Mirren has bought it");
  await mirren.do("pass-on", { key: r.pub, post: bought().id });
  await until(() => shared(isla, "Estuary at dawn") && shared(fergus, "Estuary at dawn"), "a connection and a follower see it");
  for (const one of [isla, fergus]) {
    const { locked, price, text, media: files, kind } = shared(one, "Estuary at dawn");
    assert.deepEqual([locked, price, text, files, kind], [true, { amount: 300, currency: "gbp" }, "", [], "video"]);
  }

  await ok(old, "post-create", { text: "From 0.7.0", media: [] });
  await ok(old, "message", { key: m.pub, text: "Still here" });
  await mirren.post("From Mirren", null, { share: true });
  const seen = () => old.view().people[0];
  await until(() => seen().posts?.some((p) => p.text === "From Mirren") && postOf(mirren, o.pub, "From 0.7.0") && mirren.person(o.pub).messages.some((x) => x.text === "Still here"), "posts and messages pass to and from 0.7.0");
  assert.equal(postOf(mirren, o.pub, "From 0.7.0").share, undefined, "whose posts show no Share button");
  assert.deepEqual([seen().posts.map((p) => p.text), JSON.stringify(old.view()).includes("Estuary")], [["From Mirren"], false]);
  for (const place of [isla.folder, fergus.folder, folder]) for (const secret of ["the-secret-caption", media, hash, String(video.length), video.subarray(300_000, 300_100)]) assert.ok(!holds(place, secret));
  assert.ok(holds(mirren.folder, "the-secret-caption") && holds(mirren.folder, video.subarray(300_000, 300_100)), "which are found where they belong");
  for (const secret of ["the-secret-caption", media, hash]) assert.ok(!JSON.stringify(mirren.saved().passing).includes(secret), "and not in what Mirren passes on");

  await rowan.do("share", { key: m.pub, on: false });
  await until(() => !isla.site.view().shared.length && !fergus.site.view().shared.length && !bought().share, "Rowan takes Mirren's access away, and the share and its button go");
  assert.equal(bought().text, "the-secret-caption", "though Mirren keeps what they bought");
  assert.deepEqual(await refused(mirren, "pass-on", { key: r.pub, post: bought().id }), [409, "Sharing is off for this post"]);
});

test("a changed, forged or replayed share from a hostile copy is refused, and one person can push only so much", { timeout: 600_000 }, async (t) => {
  const make = await crowd(t, PORT + 20), [r, m, i, a, x, n] = await keysFor(6), net = await joinHolepunch();
  const [rowan, isla] = await Promise.all([make("Rowan", { me: r, ...knows(["Isla", i, { mayPhoto: false }]) }), make("Isla", { me: i, ...knows(["Rowan", r], ["Mallory", m], ["Nell", n]) })]);
  const photo = film(300_000), other = film(300_000);
  let sends = [], file = photo, asked = 0;
  const mallory = await lineTo(net, m, i.pub, (value) => (value.ask === "posts" ? [{ ok: true, posts: [], shares: sends }] : value.ask === "shared" ? (asked++, [{ ok: true }, file.subarray(value.from, value.from + 400_000)]) : [{ ok: true }]));
  let larger = [];
  const nell = await lineTo(net, n, i.pub, (value) => [value.ask === "posts" ? { ok: true, posts: [], shares: larger } : { ok: true }]);
  t.after(async () => { await Promise.all([mallory.stop(), nell.stop()]); await net.stop(); });
  await rowan.post("First words", photo, { share: true });
  await rowan.post("Never allowed");
  const passNow = () => { const { said, text, sign } = rowan.saved().posts.find((p) => p.pass).pass; return { said, text, sign, at: Date.now(), hops: 1 }; };
  const first = passNow(), told = JSON.parse(first.said), kept = rowan.saved().posts.find((p) => p.text === "Never allowed");
  await until(() => mallory.open() && isla.person(r.pub).online && isla.saved().people[r.pub].signs === told.by, "Mallory and Rowan reach Isla");
  const view = () => isla.site.view().shared.map((p) => p.text), wave = async (list, marker) => {
    sends = [...list, await passBy(a, {}, marker)];
    await mallory.ask({ ask: "news" });
    await until(() => view().includes(marker), marker);
  };
  const rowansClaim = signed(await signs(r), claimOf(r.pub));
  await mallory.ask({ ask: "hello", name: "Mallory", shares: true, signs: { by: told.by, proof: rowansClaim } });
  assert.equal(isla.saved().people[m.pub].signs, undefined, "Mallory can't claim Rowan's key");

  const with_ = (facts, more = {}) => ({ ...first, said: JSON.stringify({ ...told, ...facts }), ...more }), mine = (await signs(m)).publicKey.toString("hex");
  const asRowan = await passBy(m, { who: told.who, name: "Rowan" }, "Signed by Mallory as Rowan"), unallowed = JSON.stringify({ by: told.by, who: told.who, id: kept.id, rev: Date.now(), at: kept.at, name: "Rowan", media: [] });
  await wave([with_({}, { text: "Changed words" }), with_({ name: "Mallory" }), with_({ by: mine }), with_({ at: 5 }), with_({ rev: told.rev + 5 }), with_({ media: [{ ...told.media[0], hash: hashOf(other) }] }), { ...first, sign: "0".repeat(128) }, { ...first, said: unallowed, text: kept.text }, { said: unallowed, text: kept.text, sign: signed(await signs(m), `moonlight share ${unallowed.length}\n${unallowed}\n${kept.text}`) }, asRowan, null, 7, {}, { said: "{", text: "", sign: first.sign }], "Only this one is sound");
  assert.deepEqual(view(), ["Only this one is sound"]);

  file = other;
  await wave([first], "With another file in its place");
  await until(() => asked > 0, "Isla asks for the file");
  file = photo;
  await until(() => shared(isla, "First words"), "and shows one once the right file comes");
  assert.ok((await picture(isla, shared(isla, "First words"))).equals(photo), "never the other");

  await rowan.do("post-edit", { id: told.id, text: "Second words" });
  const second = passNow();
  await wave([second], "Edited");
  assert.ok(view().includes("Second words") && !view().includes("First words"));
  await wave([first], "The older one again");
  assert.ok(!view().includes("First words"), "the first words don't come back");
  await rowan.do("post-delete", { id: told.id });
  const [{ said, text, sign }] = rowan.saved().passing.gone;
  await wave([{ said, text, sign }], "Deleted");
  assert.ok(!view().includes("Second words"), "Rowan's signed deletion takes it away");
  await wave([second], "The deleted one again");
  assert.deepEqual(view(), ["The deleted one again"]);

  await wave([{ ...(await passBy(x, {}, "Eight people away")), hops: 8 }], "Too far");
  const far = isla.site.view().shared.find((p) => p.text === "Eight people away");
  assert.deepEqual(await refused(isla, "pass-on", { by: far.by, id: far.id }), [409, "This post can't be shared further"]);
  const large = () => ({ hash: hashOf(randomUUID()), type: "video/webm", size: 45_000_000 });
  file = Buffer.alloc(0);
  sends = [...(await Promise.all(Array.from({ length: 6 }, (_, n) => passBy(x, { media: [large()] }, `Large ${n}`)))), ...(await Promise.all(Array.from({ length: 60 }, (_, n) => passBy(x, {}, `Small ${n}`))))];
  await mallory.ask({ ask: "news" });
  await until(() => view().includes("Small 0"), "a flood arrives");
  const larges = () => isla.site.view().shared.filter((p) => p.text.startsWith("Large"));
  assert.deepEqual([view().length, larges().length, larges().filter((p) => p.media[0].press).length], [30, 6, 2], "30 posts, and what is past 200 MB of files waits for Download");
  const small = sends.slice(6, 9).map((one) => JSON.parse(one.said).id);
  larger = await Promise.all(small.map((id, k) => passBy(x, { id, rev: Date.now() + 1000, media: [large()] }, `Grown ${k}`)));
  await until(() => nell.open(), "a second hostile copy is there");
  await nell.ask({ ask: "hello", name: "Nell", shares: true });
  await nell.ask({ ask: "news" });
  await until(() => view().includes("Grown 2"), "and sends newer versions of three small ones, each with a large file");
  const alone = isla.site.view().shared.filter((p) => p.sharers.length === 1 && p.sharers[0] === m.pub).flatMap((p) => p.media).filter((one) => !one.press).reduce((sum, one) => sum + one.size, 0);
  step(`${alone / 1e6} MB may come from Mallory alone by itself`);
  assert.ok(alone > 0 && alone <= 200_000_000, "which doesn't raise what comes from Mallory unasked");
});

test("a hostile copy can't start a large download nobody asked for, nor spoil one that somebody did", { timeout: 200_000 }, async (t) => {
  const make = await crowd(t, PORT + 40), [m, n, i, x] = await keysFor(4), net = await joinHolepunch();
  const isla = await make("Isla", { me: i, ...knows(["Mallory", m], ["Nell", n]) }), real = film(60_000_000), junk = film(60_000_000), froms = { mallory: [], nell: [] }, sends = { mallory: [], nell: [] };
  let most = Infinity;
  const copy = (who, me, bytes) => lineTo(net, me, i.pub, (value) => {
    if (value.ask === "posts") return [{ ok: true, posts: [], shares: sends[who] }];
    if (value.ask !== "shared") return [{ ok: true }];
    froms[who].push(value.from);
    return [{ ok: true }, who === "mallory" && value.from >= most ? Buffer.alloc(0) : bytes.subarray(value.from, value.from + 400_000)];
  });
  const [mallory, nell] = await Promise.all([copy("mallory", m, junk), copy("nell", n, real)]);
  t.after(async () => { await Promise.all([mallory.stop(), nell.stop()]); await net.stop(); });
  await until(() => mallory.open() && nell.open(), "both hostile and honest copies are there");
  await Promise.all([mallory.ask({ ask: "hello", name: "Mallory", shares: true }), nell.ask({ ask: "hello", name: "Nell", shares: true })]);
  const view = () => isla.site.view().shared, one = (text) => view().find((p) => p.text === text), hash = hashOf(real);
  const says = (size, text) => passBy(x, { media: [{ hash, type: "video/webm", size }] }, text);

  sends.mallory = [await says(1000, "Said to be small"), await says(60_000_000, "Said to be large")];
  await mallory.ask({ ask: "news" });
  await until(() => one("Said to be large") && froms.mallory.length, "Mallory gives one file two sizes", 30);
  await new Promise((done) => setTimeout(done, 3000));
  step(`furthest byte asked of Mallory: ${Math.max(...froms.mallory)}`);
  assert.equal(Math.max(...froms.mallory), 0, "only the small one is asked for");
  assert.equal(one("Said to be large").media[0].press, true, "the large one waits for Download");

  const sound = await says(60_000_000, "The real one");
  sends.mallory = [sound];
  await mallory.ask({ ask: "news" });
  await until(() => one("The real one")?.media[0].press && view().length === 1, "a sound post arrives through Mallory", 30);
  most = 4_000_000;
  await isla.do("post-get", { shared: hash, size: 60_000_000 });
  await until(() => froms.mallory.includes(most), "she sends the start of another file, then stops");
  sends.nell = [sound];
  await nell.ask({ ask: "news" });
  await until(() => one("The real one").media[0].have, "Nell's copy finishes it", 90);
  step(`Nell was first asked from byte ${froms.nell[0]}, ${froms.nell.length} times`);
  assert.equal(froms.nell[0], 0, "nothing of Mallory's is kept in it");
  assert.equal(froms.nell.length, 150, "and she sends it once");
  assert.equal(hashOf(readFileSync(join(isla.folder, "shared", hash))), hash);
  assert.deepEqual(readdirSync(join(isla.folder, "shared")), [hash], "and no part is left behind");
  await isla.stop();
  await isla.start();
  assert.equal(one("The real one").media[0].have, true, "it is still there after a restart");
});

test("a post shared by two people shows once, never beside the original, and blocking its author hides it", { timeout: 600_000 }, async (t) => {
  const make = await crowd(t, PORT + 30), [r, m, a, i, f] = await keysFor(5);
  const [rowan, mirren, ailsa, isla, finn] = await Promise.all([
    make("Rowan", { me: r, ...knows(["Mirren", m], ["Ailsa", a], ["Finn", f]) }), make("Mirren", { me: m, ...knows(["Rowan", r], ["Isla", i], ["Finn", f]) }), make("Ailsa", { me: a, ...knows(["Rowan", r], ["Isla", i]) }),
    make("Isla", { me: i, ...knows(["Mirren", m], ["Ailsa", a]) }), make("Finn", { me: f, ...knows(["Rowan", r], ["Mirren", m]) }),
  ]);
  await rowan.post("The ferry", film(200_000), { share: true });
  await rowan.do("story-create", { text: "A story" });
  await until(() => [mirren, ailsa, finn].every((one) => postOf(one, r.pub, "The ferry")?.share && one.has(r.pub, "The ferry") && one.person(r.pub).stories.length), "three people have Rowan's post and story");
  assert.deepEqual(await refused(mirren, "pass-on", { key: r.pub, post: mirren.person(r.pub).stories[0].id }), [409, "Sharing is off for this post"]);
  await Promise.all([passOn(mirren, r.pub, "The ferry"), passOn(ailsa, r.pub, "The ferry")]);
  await until(() => shared(isla, "The ferry")?.sharers.length === 2, "both shares reach Isla");
  await until(() => finn.saved().people[m.pub].relayed?.length, "and Mirren's reaches Finn");
  assert.deepEqual([isla.site.view().shared.length, finn.site.view().shared.length, finn.person(r.pub).posts.length], [1, 0, 1], "Isla sees it once, and Finn only the original");
  assert.equal(rowan.site.view().shared.length, 0, "Rowan doesn't get it back");

  await finn.do("block", { key: r.pub });
  await mirren.post("Later from Mirren");
  await until(() => finn.has(m.pub, "Later from Mirren"), "Finn has blocked Rowan, and heard from Mirren since");
  assert.deepEqual([finn.site.view().shared, finn.saved().people[m.pub].relayed], [[], []]);
  await finn.do("unblock", { key: r.pub });
  await until(() => shared(finn, "The ferry") || postOf(finn, r.pub, "The ferry"), "unblocked, it is back");

  const { by, id } = shared(isla, "The ferry");
  await isla.do("pass-block", { by, id });
  await mirren.post("And later still");
  await until(() => isla.has(m.pub, "And later still"), "Isla has blocked an author she never met, and heard from Mirren since");
  const [barred] = isla.site.view().blocked;
  assert.deepEqual([isla.site.view().shared, barred.name], [[], "Rowan"]);
  await isla.do("unblock", { key: barred.key });
  await until(() => shared(isla, "The ferry")?.sharers.length === 2, "unblocked, it is back");
  await rowan.post("The quay", null, { share: true });
  await until(() => [mirren, finn].every((one) => postOf(one, r.pub, "The quay")?.share), "Mirren and Finn may share another post");
  await passOn(mirren, r.pub, "The quay");
  await finn.stop();
  const quay = rowan.site.view().posts[0].id;
  await rowan.do("post-edit", { id: quay, text: "The quay", share: false });
  await until(() => !postOf(mirren, r.pub, "The quay").share, "Rowan withdraws it while Finn is away");
  await rowan.stop();
  await finn.start();
  await until(() => !postOf(finn, r.pub, "The quay").share, "Finn hears of it from Mirren, with Rowan away, and the button goes");
  assert.deepEqual(await refused(finn, "pass-on", { key: r.pub, post: quay }), [409, "Sharing is off for this post"]);

  await mirren.do("block", { key: r.pub });
  await until(() => shared(isla, "The ferry")?.sharers.join() === a.pub, "Mirren blocks Rowan, and stops sharing the post");
  assert.equal(mirren.site.view().shared.length, 0);
});

test("a follower shares a creator's post, their supporter carries it while both are away, and it goes when the creator takes their access away", { timeout: 600_000 }, async (t) => {
  const make = await crowd(t, PORT + 50), [r, m, a, f, i] = await keysFor(5), video = film(1_500_000);
  const rowan = await make("Rowan", { me: r, ...knows(["Mirren", m, { follower: true }]) });
  const mirren = await make("Mirren", { me: m, sharing: { places: 3 }, people: { ...follows({ pub: r.pub, visits: rowan.site.flock.myVisits }).people, ...knows(["Ailsa", a], ["Fergus", f, { follower: true }], ["Isla", i, { follower: true }]).people } });
  const creator = { pub: m.pub, visits: mirren.site.flock.myVisits };
  const [ailsa, fergus] = await Promise.all([make("Ailsa", { me: a, ...knows(["Mirren", m]) }), make("Fergus", { me: f, ...follows(creator, { helps: true }) })]);
  await rowan.post("The estuary", video, { share: true });
  await until(() => mirren.has(r.pub, "The estuary") && postOf(mirren, r.pub, "The estuary").share, "Mirren has the post of the creator they follow");
  await passOn(mirren, r.pub, "The estuary");
  await until(() => shared(ailsa, "The estuary") && shared(fergus, "The estuary"), "Mirren's connection and follower have it");
  await rowan.do("post-edit", { id: rowan.site.view().posts[0].id, text: "The estuary at dusk" });
  await until(() => shared(ailsa, "The estuary at dusk") && shared(fergus, "The estuary at dusk"), "and the edit");
  await counted(mirren, ["Fergus"]);
  await Promise.all([rowan.stop(), mirren.stop()]);
  const isla = await make("Isla", { me: i, ...follows(creator, { feeds: fergus.saved().people[m.pub].feeds }) });
  await until(() => shared(isla, "The estuary at dusk"), "with both computers off, another follower gets it from Fergus", 240);
  assert.ok((await picture(isla, shared(isla, "The estuary at dusk"))).equals(video), "whole");
  assert.equal(isla.person(m.pub).online, false);

  await Promise.all([rowan.start(), mirren.start()]);
  await rowan.do("share", { key: m.pub, on: false });
  await until(() => [ailsa, fergus, isla].every((one) => !one.site.view().shared.length), "Rowan takes Mirren's access away, and it leaves all three", 240);
  assert.equal(postOf(mirren, r.pub, "The estuary at dusk")?.share, undefined, "nor can Mirren share it again");
});

const lookAtShares = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let n = 0; n < 150; n++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const pressed = (text, within = document) => find(() => [...within.querySelectorAll("button")].find((b) => b.textContent.trim() === text), text);
  const card = (text) => find(() => [...document.querySelectorAll(".post")].find((p) => p.textContent.includes(text)), text), key = (post) => post.querySelector('.rx[title$="hare"]');
  const tick = () => find(() => [...document.querySelectorAll(".maker[open] .check, .rewrite .check")].find((l) => l.textContent === "Allow sharing")?.querySelector("input"), "the tick");
  const write = async (text, change) => {
    (await pressed("New post")).click();
    (await pressed("Post text only")).click();
    const box = document.querySelector(".maker textarea"), before = (await tick()).checked;
    box.value = text;
    box.dispatchEvent(new Event("input"));
    if (change) (await tick()).click();
    (await pressed("Share", document.querySelector(".maker header"))).click();
    await card(text);
    return before;
  };
  const says = async (text) => { const post = await card(text); return [post.querySelector(".from")?.textContent, post.querySelector(".who strong").textContent, post.querySelector(".kind")?.textContent, key(post)?.title, post.querySelectorAll(".rx").length]; };
  const seen = { stranger: await says("From a stranger"), paid: await says("The locked one"), allowed: await says("Allowed"), off: await says("Kept close"), fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
  key(await card("From a stranger")).click();
  seen.passed = await find(() => [...document.querySelectorAll(".post")].find((p) => p.textContent.includes("From a stranger") && key(p).title === "Undo share"), "Undo share").then((p) => key(p).getAttribute("aria-pressed"));
  seen.first = await write("One", true);
  seen.second = await write("Two");
  (await card("One")).querySelector('[title="Edit"]').click();
  seen.edit = (await tick()).checked;
  (await tick()).click();
  (await pressed("Save")).click();
  await find(() => !document.querySelector(".rewrite"), "saved");
  (await card("From a stranger")).querySelector('[title^="Block"]').click();
  (await pressed("Block")).click();
  await find(() => ![...document.querySelectorAll(".post")].some((p) => p.textContent.includes("From a stranger")), "it goes");
  return seen;
};

test("the page shows who shared a post, a Share button only where its author allows it, and a tick that keeps its last choice", { timeout: 270_000 }, async (t) => {
  const make = await crowd(t, PORT + 40), [me, m, a] = await keysFor(3), preview = null, pass = await passBy(m, { name: "Mirren" }, "Allowed");
  const post = (text, more) => ({ id: randomUUID(), at: Date.now() - 60_000, text, media: [], likes: {}, liked: null, comments: [], ...more });
  const relayed = [await passBy(a, {}, "From a stranger"), await passBy(a, { media: undefined, price: { amount: 300, currency: "gbp" }, title: "The locked one", kind: "photo", preview })];
  const rowan = await make("Rowan", { me, ...knows(["Mirren", m, { signs: JSON.parse(pass.said).by, relayed, posts: [post("Allowed", { id: JSON.parse(pass.said).id, pass }), post("Kept close")] }]) });
  const seen = await (await openBrowser(t, 390, 844))(`${rowan.site.url}/#key=${rowan.site.key}`, lookAtShares);
  step(JSON.stringify(seen));
  assert.deepEqual(seen, {
    stranger: ["Shared by Mirren", "Ailsa", "Not connected", "Share", 1], paid: ["Shared by Mirren", "Ailsa", "Not connected", "Share", 1],
    allowed: [null, "Mirren", null, "Share", 2], off: [null, "Mirren", null, null, 1], fits: true, passed: "true", first: false, second: true, edit: true,
  });
  assert.deepEqual(rowan.site.view().posts.map((p) => [p.text, p.sharing, p.edited]), [["Two", true, undefined], ["One", false, undefined]]);
});
