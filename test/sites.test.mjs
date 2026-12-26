import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isNear, tidyAddress } from "../src/get-page.js";
import { joinHolepunch, pairOfKeys } from "../src/holepunch.js";
import { newKeys } from "../src/seal.js";
import { followThrough } from "../src/page-door.js";
import { authorOf, tagOf } from "../src/signed.js";
import { startStamps } from "../src/stamp.js";
import { crowd, creatorWith, film, follows } from "./crowd.mjs";
import { fakeCloudflare, TOKEN } from "./fake-cloudflare.mjs";
import { fakeStripe, KEY } from "./fake-stripe.mjs";
import { call, lineTo, openBrowser, step, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 12200), QUICK = { pageEvery: 2000, pageSettles: 3000 }, ADDRESS = "https://rowan.pages.dev";
const said = async (reply) => (await reply.json()).error;
const about = { page: { title: "", text: "Walks along the estuary" } };
const isOn = (one) => one.site.view().web?.state === "on";
const listIn = (fake) => fake.get("rowan", "/moonlight.json").bytes.toString();
const lines = (posts = []) => posts.map((post) => post.title ?? post.text);
const reader = (one) => ({ site: () => one.site.view().sites[0], posts: () => one.site.view().sites[0]?.posts ?? [] });
const lists = (fake) => fake.reads.filter((read) => read.path === "/moonlight.json").length;
const readAgain = async (fake, times = 2) => { const before = lists(fake); await until(() => lists(fake) >= before + times, "the page is read again"); };
async function start(t, port, stripe) {
  const fake = await fakeCloudflare(t), make = await crowd(t, port, stripe?.url, { cloudflare: fake.url, pagesFrom: `${fake.url}/site` });
  return { fake, make: (name, more, limits) => make(name, more, { ...QUICK, ...limits }) };
}
async function turnOn(one) {
  await one.do("web-on", { token: TOKEN, name: "rowan" });
  await until(() => isOn(one), "the page is up");
}
const uploaded = (one, fake, holds) => until(() => isOn(one) && holds(listIn(fake)), "the page has the change", 200);

describe("followers read the public page", { concurrency: true }, () => {
  test("a follow from the page's address brings the public posts, and completes when the creator is back", { timeout: 900_000 }, async (t) => {
    const stripe = await fakeStripe(t), { fake, make } = await start(t, PORT, stripe), rowan = await make("Rowan", { openFollow: true, ...about }), video = film(300_000), hidden = film(200_000), friends = film(100_000);
    await rowan.do("pay-key", { key: KEY, currency: "gbp" });
    const id = await rowan.post("Low tide", video, { public: true });
    await rowan.post("For friends", friends);
    await rowan.post("Behind the price", hidden, { public: true, price: 350, title: "Dawn from the sea wall" });
    await rowan.do("story-create", { text: "A story for today" });
    await turnOn(rowan);
    const everything = fake.everything();
    for (const secret of [hidden, friends].map((bytes) => bytes.toString("latin1")).concat("For friends", "Behind the price", "A story for today", rowan.key, rowan.me.secret)) assert.ok(!everything.includes(secret), secret.slice(0, 40));
    assert.ok(everything.includes("Low tide") && everything.includes("Dawn from the sea wall") && everything.includes(video.toString("latin1")));
    await rowan.stop();

    fake.domains.set("walks.example.org", "rowan");
    const mirren = await make("Mirren"), page = reader(mirren);
    await mirren.do("site-follow", { address: "walks.example.org" });
    assert.deepEqual(lines(page.posts()), ["Dawn from the sea wall", "Low tide"], "the posts are there as soon as the follow answers");
    assert.equal(page.posts()[0].locked, true);
    await until(() => page.posts()[1].media[0].have, "the video comes from the page");
    assert.ok((await mirren.file(page.site().key, id)).equals(video), "whole");
    step(`Mirren's computer asked: ${fake.reads.map((read) => `${read.host}${read.path} ${JSON.stringify(Object.keys(read.headers))}`).slice(0, 2).join(", ")}`);
    for (const read of fake.reads) assert.deepEqual([read.host, Object.keys(read.headers).sort()], ["walks.example.org", ["connection", "host"]], "nothing in the request says who reads");
    assert.deepEqual(mirren.site.view().people, []);

    await rowan.start();
    const person = () => mirren.site.view().people[0];
    await until(() => lines(person()?.posts).includes("For friends"), "the follow completes, and followers' posts come", 300);
    assert.deepEqual(lines(person().posts), ["Dawn from the sea wall", "For friends", "Low tide"], "each post once");
    assert.deepEqual([mirren.site.view().sites, mirren.site.view().people.length, person().key, person().following, rowan.site.view().followers], [[], 1, rowan.key, true, 1]);
    assert.ok((await mirren.file(rowan.key, id)).equals(video));

    await mirren.do("react", { key: rowan.key, post: person().posts[2].id, emoji: "❤️" });
    await mirren.do("comment", { key: rowan.key, post: person().posts[2].id, text: "Lovely light" });
    const { url } = await (await mirren.do("unlock", { key: rowan.key, post: person().posts[0].id })).json();
    stripe.pay([...stripe.links.values()].find((link) => link.url === url));
    await until(() => person().posts[0].text === "Behind the price" && person().posts[0].media.every((m) => m.have) && person().posts[2].liked === "❤️" && person().posts[2].comments.length === 1, "Mirren has bought one post and answered another", 240);

    await mirren.stop();
    const low = rowan.site.view().posts[2], dawn = rowan.site.view().posts[0];
    await rowan.do("post-edit", { id: low.id, text: "Low tide at seven" });
    await rowan.do("post-edit", { id: dawn.id, text: "Behind the price", title: "Dawn, again" });
    await uploaded(rowan, fake, (list) => list.includes("Low tide at seven") && list.includes("Dawn, again"));
    await rowan.stop();
    await mirren.start();
    await until(() => person().posts[2].text === "Low tide at seven", "the edit comes from the page while Rowan is off");
    const [bought, , answered] = person().posts;
    assert.deepEqual([person().posts.length, answered.liked, answered.comments[0].text, answered.edited], [3, "❤️", "Lovely light", true]);
    assert.deepEqual([bought.title, bought.text, bought.bought, bought.media[0].have], ["Dawn, again", "Behind the price", true, true], "and what was bought stays open");
    await rowan.start();
    await until(() => mirren.saved().people[rowan.key].posts.some((post) => post.text === "Low tide at seven"), "Rowan's own copy of the edit comes later", 240);
    assert.deepEqual([lines(person().posts), person().posts[2].liked, person().posts[2].comments.length], [["Dawn, again", "For friends", "Low tide at seven"], "❤️", 1], "and it is still one post");
  });

  test("a page takes few follows a day from computers that did no work, and every one that did", { timeout: 600_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 50), rowan = await make("Rowan", { openFollow: true, ...about }, { plainFollows: 2 });
    await rowan.post("Low tide", null, { public: true });
    await turnOn(rowan);
    const net = await joinHolepunch(), working = startStamps(), page = JSON.parse(JSON.parse(listIn(fake)).said), idle = { make: async () => "1-made-up" };
    t.after(() => Promise.all([net.stop(), working.stop()]));
    const follow = async (stamps) => Boolean(await followThrough(net, page, { me: await newKeys(), name: "Visitor", isPub: () => true, mayAsk: () => true, stamps }));
    const answers = [];
    for (const end = Date.now() + 120_000; !(await follow(working)); ) assert.ok(Date.now() < end, "never: the page takes a follow");
    for (const stamps of [idle, idle, idle, idle, working]) answers.push(await follow(stamps));
    step(JSON.stringify(answers));
    assert.deepEqual([answers, rowan.site.view().followers], [[true, true, false, false, true], 4]);
  });

  test("changes on the page reach a follower and a reader of the page, each in their own way", { timeout: 900_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 10), { rowan, keys: [me], creator } = await creatorWith(make, { followers: 1, ...about });
    for (const text of ["Stays", "To delete", "To take back", "To edit"]) await rowan.post(text, null, { public: true });
    await turnOn(rowan);
    const mirren = await make("Follower 1", { me, ...follows(creator) }), fergus = await make("Fergus"), page = reader(fergus), theirs = () => lines(mirren.person(rowan.key)?.posts), post = (text) => rowan.site.view().posts.find((one) => one.text === text).id;
    await fergus.do("site-follow", { address: `${ADDRESS}/` });
    await until(() => theirs().length === 4 && mirren.saved().people[rowan.key].posts?.length === 4, "Mirren has all four", 240);
    assert.equal(page.site().asking, false, "Rowan lets no one follow, so nobody asks");

    await mirren.stop();
    await rowan.do("post-delete", { id: post("To delete") });
    await rowan.do("post-edit", { id: post("To take back"), text: "To take back", public: false });
    await rowan.do("post-edit", { id: post("To edit"), text: "Edited" });
    await uploaded(rowan, fake, (list) => list.includes("Edited"));
    await rowan.stop();
    await until(() => lines(page.posts()).join() === "Edited,Stays", "the page alone tells Fergus all three");
    await mirren.start();
    await until(() => theirs().join() === "Edited,To take back,Stays", "and tells Mirren, who keeps the post that only left the page");

    await rowan.start();
    await until(() => mirren.saved().people[rowan.key].posts.length === 3 && theirs().join() === "Edited,To take back,Stays", "Rowan says the same when back", 240);
    await rowan.do("post-delete", { id: post("Stays") });
    await until(() => !theirs().includes("Stays"), "a deletion reaches Mirren from Rowan first", 240);
    assert.ok(listIn(fake).includes("Stays"), "while the page still has the post");
    await rowan.stop();
    await readAgain(fake, 4);
    assert.deepEqual(theirs(), ["Edited", "To take back"], "the page's older list doesn't bring it back");

    await rowan.start();
    await uploaded(rowan, fake, (list) => !list.includes("Stays"));
    await rowan.do("web-off");
    await until(() => page.site().off && !page.posts().length, "Fergus's page is off");
    assert.deepEqual(theirs(), ["Edited", "To take back"], "and Mirren still follows Rowan");
    await fergus.do("site-leave", { key: page.site().key });
    assert.deepEqual(fergus.site.view().sites, []);
  });

  test("a changed, forged, older, larger or moved file is refused", { timeout: 900_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 20), rowan = await make("Rowan", { openFollow: true, ...about }), video = film(50_000);
    await rowan.post("Words Rowan wrote", null, { public: true });
    await turnOn(rowan);
    const first = listIn(fake), list = "/moonlight.json";
    await rowan.post("A second post", video, { public: true });
    await uploaded(rowan, fake, (now) => now.includes("A second post"));
    await rowan.stop();
    const mallory = await authorOf(await newKeys()), give = (text) => (response) => response.writeHead(200).end(text), now = JSON.parse(listIn(fake)), told = JSON.parse(now.said);
    const other = (body) => { const { said: words, sign } = mallory.sign("page list", { ...told, by: mallory.by, posts: [], ...body }); return JSON.stringify({ said: words, sign, posts: [] }); };
    const swapped = { ...now, posts: now.posts.map((pass) => ({ ...pass, text: pass.text && "Words Rowan never wrote" })) };
    const forged = {
      "a changed post": give(JSON.stringify(swapped)),
      "a changed list": give(JSON.stringify({ ...now, said: now.said.replace("Rowan", "Rowan the Liar") })),
      "posts in another order": give(JSON.stringify({ ...now, posts: now.posts.toReversed() })),
      "a list signed by someone else": give(other({})),
      "a list that names Rowan's signing key": give(other({ by: told.by })),
      "a page of anything": give("<h1>Hello</h1>"),
      "a file that never ends": (response) => { response.writeHead(200); const more = setInterval(() => response.write(Buffer.alloc(200_000, 97)), 5); response.on("close", () => clearInterval(more)); },
      "a move to another address": (response) => response.writeHead(302, { location: `${fake.url}/site/rowan.pages.dev/other.json` }).end(),
    };
    const mirren = await make("Mirren"), page = reader(mirren), newcomer = await make("Fergus");
    fake.swaps.set(`/media/${rowan.saved().posts[0].media[0].id}.webm`, give(film(50_000)));
    await mirren.do("site-follow", { address: ADDRESS });
    const before = lines(page.posts());
    assert.deepEqual(before, ["A second post", "Words Rowan wrote"]);
    await until(() => fake.reads.some((read) => read.path.endsWith(".webm")), "Mirren is offered another video in its place");
    for (const [what, swap] of Object.entries({ ...forged, "an older list": give(first) })) {
      fake.swaps.set(list, swap);
      await readAgain(fake);
      assert.deepEqual(lines(page.posts()), before, what);
      if (["an older list", "a list signed by someone else"].includes(what)) continue;
      const refused = await call(newcomer.site, "site-follow", { address: ADDRESS });
      assert.equal(refused.status, 400, what);
      step(`${what}: ${await said(refused)}`);
    }
    assert.equal(page.posts()[0].media[0].have, undefined, "and a video that isn't the one Rowan signed isn't shown");
    assert.deepEqual(newcomer.site.view().sites, []);
    fake.swaps.clear();
    await readAgain(fake);
    assert.deepEqual(lines(page.posts()), before);
  });

  test("nobody can stand in for a creator the reader knows", { timeout: 600_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 30), { rowan, keys: [me], creator } = await creatorWith(make, { followers: 1, ...about });
    await rowan.post("Words Rowan wrote", null, { public: true });
    await turnOn(rowan);
    const mirren = await make("Follower 1", { me, ...follows(creator) }), theirs = () => mirren.person(rowan.key), fergus = await make("Fergus");
    await until(() => theirs()?.posts.length === 1 && mirren.saved().people[rowan.key].signs, "Mirren knows Rowan's signing key", 240);
    const mallory = await authorOf({ ...(await newKeys()), pub: rowan.key }), door = pairOfKeys(Buffer.alloc(32, 7)), heard = [], net = await joinHolepunch();
    t.after(() => net.stop());
    assert.equal(mallory.who, tagOf(rowan.key));
    const entrance = await net.open(door, { most: 5, waiting: 5, onCaller: (socket) => socket.on("data", (frame) => {
      const ask = JSON.parse(frame);
      heard.push(ask);
      socket.end(Buffer.from(JSON.stringify(ask.who ? { key: rowan.key, ...mallory.claim, visits: creator.visits } : { ok: true, proof: "made up" })));
    }) });
    t.after(() => entrance.stop());
    const pass = mallory.sign("page", { id: "00000000-0000-4000-8000-000000000001", rev: 5, at: Date.now(), name: "Rowan", media: [] }, "Words Rowan never wrote");
    const { said: words, sign } = mallory.sign("page list", { rev: Date.now(), name: "Rowan", about: "", door: door.publicKey.toString("hex"), photo: null, posts: [[pass.sign, []]], gone: [] });
    fake.swaps.set("/moonlight.json", (response, real) => response.writeHead(200).end(fake.reads.at(-1).host === "liar.example.org" ? JSON.stringify({ said: words, sign, posts: [pass] }) : real.bytes));
    fake.domains.set("liar.example.org", "rowan");
    const refused = await call(mirren.site, "site-follow", { address: "liar.example.org" });
    assert.deepEqual([refused.status, await said(refused)], [400, "That page can't be checked"]);
    assert.deepEqual(lines(theirs().posts), ["Words Rowan wrote"]);

    await fergus.do("site-follow", { address: "liar.example.org" });
    await until(() => heard.filter((ask) => ask.follow).length >= 2, "Fergus's computer asks at the door Mallory opened, twice", 200);
    assert.deepEqual([fergus.site.view().people, fergus.site.view().sites.length], [[], 1], "and never takes Mallory for Rowan");
  });

  test("nobody can put a page in the Home of someone who didn't choose to follow them", { timeout: 400_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 35), [mallory, isla] = [await newKeys(), await newKeys()], knows = (name, more) => ({ name, text: "", mayPhoto: true, messages: [], ...more });
    const rowan = await make("Rowan", { people: { [mallory.pub]: knows("Mallory", { follower: true, note: "Met at the harbour" }), [isla.pub]: knows("Isla") } }), net = await joinHolepunch();
    const lines = await Promise.all([mallory, isla].map((me) => lineTo(net, me, rowan.key)));
    t.after(async () => { await Promise.all(lines.map((line) => line.stop())); await net.stop(); });
    await until(() => lines.every((line) => line.open()) && rowan.site.view().people.every((one) => one.online), "Mallory, a follower, and Isla, a connection, are connected", 240);
    const greet = async (line, name, { claim }) => assert.equal((await line.ask({ ask: "hello", name, shares: false, signs: claim, page: `https://${name.toLowerCase()}.example.org` })).ok, true);
    const first = await authorOf(isla), others = await Promise.all([1, 2, 3].map(async () => authorOf({ ...(await newKeys()), pub: isla.pub })));
    await greet(lines[0], "Mallory", await authorOf(mallory));
    await greet(lines[1], "Isla", first);
    for (const other of others) await greet(lines[1], "Isla", other);
    await until(() => fake.reads.some((read) => read.host === "isla.example.org"), "Isla's page is read, for a connection");
    assert.deepEqual(Object.keys(rowan.saved().sites), [first.by], "one page for Isla, whatever other keys sign for them, and none for Mallory");
    assert.ok(!fake.reads.some((read) => read.host === "mallory.example.org"));
    await rowan.do("block", { key: isla.pub });
    assert.deepEqual([rowan.saved().sites, rowan.site.view().sites], [{}, []], "blocking Isla leaves no page of theirs");
  });

  test("the page is read only when the creator gives nothing", { timeout: 600_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 40), { rowan, keys: [me], creator } = await creatorWith(make, { followers: 1, ...about });
    fake.domains.set("walks.example.org", "rowan");
    await rowan.post("Low tide", null, { public: true });
    await rowan.post("For followers");
    await turnOn(rowan);
    const mirren = await make("Follower 1", { me, ...follows(creator) }), fergus = await make("Fergus"), from = (host) => fake.reads.filter((read) => read.host === host && read.path === "/moonlight.json").length;
    await until(() => mirren.person(rowan.key)?.posts.length === 2, "Mirren has both posts from Rowan", 240);
    const before = from("rowan.pages.dev");
    await fergus.do("site-follow", { address: "walks.example.org" });
    await until(() => from("walks.example.org") >= 6, "Fergus, who has only the page, reads it six times");
    assert.equal(from("rowan.pages.dev"), before, "and Mirren never does");

    await rowan.do("share", { key: me.pub, on: false });
    await until(() => from("rowan.pages.dev") > before, "without access, Mirren reads the page though Rowan is online", 240);
    await rowan.post("New on the page", null, { public: true });
    await until(() => lines(mirren.person(rowan.key).posts).includes("New on the page"), "and still gets what anyone can read", 200);
  });

  test("a blocked person's follow never completes", { timeout: 600_000 }, async (t) => {
    const keys = await newKeys(), { fake, make } = await start(t, PORT + 55), rowan = await make("Rowan", { openFollow: true, ...about, blocked: { [keys.pub]: { name: "Mirren", text: "", at: Date.now(), messages: [] } } });
    await rowan.post("Low tide", null, { public: true });
    await turnOn(rowan);
    const mirren = await make("Mirren", { me: keys }), fergus = await make("Fergus"), angus = await make("Angus", { blocked: { [rowan.key]: { name: "Rowan", text: "", at: Date.now(), messages: [] } } });
    await Promise.all([mirren, fergus].map((one) => one.do("site-follow", { address: ADDRESS })));
    await until(() => fergus.site.view().people.length === 1, "Fergus's follow completes", 200);
    await readAgain(fake, 3);
    assert.deepEqual([lines(reader(mirren).posts()), mirren.site.view().people, rowan.site.view().followers], [["Low tide"], [], 1], "Mirren, who is blocked, reads the page like anyone");
    const refused = await call(angus.site, "site-follow", { address: ADDRESS });
    assert.deepEqual([refused.status, await said(refused)], [409, "Unblock them first"]);
    await fergus.do("block", { key: rowan.key });
    assert.deepEqual([fergus.site.view().people, fergus.site.view().sites, Object.keys(fergus.saved().sites)], [[], [], []], "blocking a creator ends the page too");
    assert.equal(await said(await call(rowan.site, "site-follow", { address: ADDRESS })), "That's your own page");
  });

  test("the page says how to follow, and the address is followed from Search", { timeout: 300_000 }, async (t) => {
    const { fake, make } = await start(t, PORT + 60), rowan = await make("Rowan", { openFollow: true, ...about });
    await rowan.post("Low tide", null, { public: true });
    await turnOn(rowan);
    assert.match(fake.get("rowan", "/").bytes.toString(), /Follow me on Moonlight<\/h2><p class="soft">Paste this page's address into Search/);
    await rowan.stop();
    const { site } = await make("Mirren"), seen = await (await openBrowser(t, 390, 844))(`${site.url}/#key=${site.key}`, `async () => {
      const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error("never: " + what); };
      const button = (label) => find(() => [...document.querySelectorAll("button")].find((one) => (one.getAttribute("aria-label") ?? one.textContent).trim() === label), label), seen = {};
      const place = async () => { (await button("Search")).click(); return find(() => document.querySelector("[data-keep=site]"), "the place for an address"); };
      (await place()).value = "not an address";
      (await button("Follow")).click();
      seen.refused = await find(() => document.querySelector(".toast .sr")?.textContent, "why it was refused");
      (await place()).value = "rowan.pages.dev";
      (await button("Follow")).click();
      const post = await find(() => document.querySelector(".post"), "the post in Home");
      seen.post = post.querySelector(".body").textContent;
      seen.answers = post.querySelectorAll(".react").length;
      (await button("Profile")).click();
      (await button("1 Following")).click();
      seen.row = (await find(() => document.querySelector(".sites .contact"), "the page in Following")).textContent;
      seen.fits = document.documentElement.scrollWidth <= innerWidth;
      (await button("Unfollow")).click();
      (await find(() => [...document.querySelectorAll(".sites .btn.red")][0], "the second press")).click();
      await find(() => !document.querySelector(".sites"), "the page is gone");
      return seen;
    }`);
    step(JSON.stringify(seen));
    assert.deepEqual(seen, { refused: "That isn't a web address", post: "Low tide", answers: 0, row: "RRowan Public postsrowan.pages.devUnfollow", fits: true });
    assert.deepEqual(site.view().sites, []);
  });
});

test("only a web address on the open internet is read", () => {
  const read = { "rowan.pages.dev": ADDRESS, " https://rowan.pages.dev/index.html ": ADDRESS, "http://walks.example.org/rowan/": "https://walks.example.org/rowan" };
  for (const [typed, address] of Object.entries(read)) assert.equal(tidyAddress(typed), address);
  for (const typed of ["", "rowan", "localhost", "127.0.0.1", "http://[::1]/", "printer.local", "https://me:word@walks.example.org", "walks.example.org:8080", "file:///etc/hosts", null]) assert.equal(tidyAddress(typed), null, String(typed));
  for (const [address, family] of [["127.0.0.1", 4], ["10.0.0.1", 4], ["192.168.1.1", 4], ["169.254.169.254", 4], ["::1", 6], ["fd00::1", 6], ["::ffff:10.0.0.1", 6]]) assert.equal(isNear(address, family), true, address);
  for (const [address, family] of [["104.16.0.1", 4], ["2606:4700::1", 6]]) assert.equal(isNear(address, family), false, address);
});
