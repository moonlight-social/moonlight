import test from "node:test";
import assert from "node:assert/strict";
import { newKeys } from "../src/seal.js";
import { crowd, film } from "./crowd.mjs";
import { fakeCloudflare, TOKEN } from "./fake-cloudflare.mjs";
import { fakeStripe, KEY } from "./fake-stripe.mjs";
import { call, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 12700), QUICK = { pageEvery: 2000, pageSettles: 3000 }, ADDRESS = "https://rowan.pages.dev";
const knows = (...people) => ({ people: Object.fromEntries(people.map(([name, { pub }]) => [pub, { name, text: "", mayPhoto: true, shares: true, messages: [] }])) });
const refused = async (one, action, body) => { const answer = await call(one.site, action, body); return [answer.status, (await answer.json()).error]; };
const versionOf = (pass) => JSON.parse(pass.said).rev;

test("one post on the page and shared, and posts for subscribers in neither", { timeout: 600_000 }, async (t) => {
  const [stripe, cloud] = [await fakeStripe(t), await fakeCloudflare(t)], make = await crowd(t, PORT, stripe.url, { cloudflare: cloud.url, pagesFrom: `${cloud.url}/site` }), [r, m, i] = await Promise.all([newKeys(), newKeys(), newKeys()]);
  const [rowan, mirren, isla] = await Promise.all([
    make("Rowan", { me: r, pay: { key: KEY, currency: "gbp", test: true }, ...knows(["Mirren", m]) }, QUICK), make("Mirren", { me: m, ...knows(["Rowan", r], ["Isla", i]) }, QUICK), make("Isla", { me: i, ...knows(["Mirren", m]) }, QUICK)]);
  const own = (text) => rowan.saved().posts.find((post) => post.text === text), onPage = () => JSON.parse(cloud.get("rowan", "/moonlight.json").bytes.toString()), passed = (text) => onPage().posts.find((post) => post.text === text);
  const inHome = (one, text) => [...one.site.view().people, ...one.site.view().sites].flatMap((who) => who.posts ?? []).filter((post) => post.text === text).length + one.site.view().shared.filter((post) => post.text === text && post.sharers.length && !post.original).length;
  await rowan.do("pay-monthly", { on: true, amount: 500, page: "https://billing.stripe.com/p/login/test_madeup" });
  await rowan.do("web-on", { token: TOKEN, name: "rowan" });
  await rowan.post("Only for subscribers", null, { subscribers: true });
  const paid = own("Only for subscribers");
  assert.deepEqual(await refused(rowan, "post-create", { text: "Both", subscribers: true, public: true }), [400, "Choose subscribers or public"]);
  assert.deepEqual(await refused(rowan, "post-create", { text: "Both", subscribers: true, share: true }), [400, "Posts for subscribers can't be shared"]);
  assert.deepEqual(await refused(rowan, "post-edit", { id: paid.id, text: "Moved", public: true }), [400, "Choose subscribers or public"]);
  assert.deepEqual(await refused(rowan, "post-edit", { id: paid.id, text: "Moved", share: true }), [400, "Posts for subscribers can't be shared"]);
  assert.deepEqual(own("Only for subscribers"), paid, "a refused edit changes nothing");
  assert.equal(rowan.site.view().allowShare, false);

  const video = film(200_000);
  await rowan.post("The harbour", video, { public: true, share: true });
  await until(() => rowan.site.view().web?.state === "on" && passed("The harbour"), "the post is on the page", 200);
  assert.deepEqual([versionOf(own("The harbour").pass), versionOf(passed("The harbour"))], [own("The harbour").rev, own("The harbour").rev], "the shared copy and the page carry one version");
  await until(() => mirren.has(r.pub, "The harbour") && mirren.person(r.pub).posts[0].share, "Mirren may share it");
  assert.ok(!JSON.stringify(mirren.saved()).includes(paid.id) && !cloud.everything().includes("Only for subscribers") && !cloud.everything().includes(paid.id), "nobody is told of the subscribers' post");
  assert.equal(mirren.saved().people[r.pub].whole, true, "or that a post is missing");
  await mirren.do("pass-on", { key: r.pub, post: own("The harbour").id });
  await until(() => inHome(isla, "The harbour") === 1 && isla.site.view().shared[0].media[0].have, "Isla has the share");
  await isla.do("site-follow", { address: ADDRESS });
  assert.deepEqual([isla.site.view().sites[0].posts.map((post) => post.text), inHome(isla, "The harbour")], [["The harbour"], 1], "following the page too, she sees it once");

  await rowan.do("post-edit", { id: own("The harbour").id, text: "The harbour at dawn", public: true, share: true });
  await until(() => passed("The harbour at dawn"), "the page has the edit", 200);
  assert.deepEqual([versionOf(own("The harbour at dawn").pass), versionOf(passed("The harbour at dawn"))], [own("The harbour at dawn").rev, own("The harbour at dawn").rev], "and both still carry one version");
  await until(() => inHome(isla, "The harbour at dawn") === 1 && inHome(isla, "The harbour") === 0, "Isla has the edit, once");
  await rowan.do("post-edit", { id: own("The harbour at dawn").id, text: "The harbour at dawn", share: false });
  await until(() => !isla.site.view().shared.length && !mirren.person(r.pub).posts[0].share, "sharing withdrawn, the share goes");
  await until(() => inHome(isla, "The harbour at dawn") === 1 && inHome(mirren, "The harbour at dawn") === 1, "and the page's copy and the original stay");
  await rowan.do("post-edit", { id: own("The harbour at dawn").id, text: "The harbour at dawn", public: false });
  await until(() => !isla.site.view().sites[0].posts.length && inHome(mirren, "The harbour at dawn") === 1, "no longer Public, it leaves the page alone", 200);
});
