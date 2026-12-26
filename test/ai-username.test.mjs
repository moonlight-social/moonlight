import test from "node:test";
import assert from "node:assert/strict";
import { crowd } from "./crowd.mjs";
import { fakeCloudflare, OTHER_TOKEN, TOKEN } from "./fake-cloudflare.mjs";
import { call, ok, until } from "./help.mjs";
import { aiApp } from "./mcp-client.mjs";

const PORT = Number(process.env.PORT ?? 12600), about = (text) => ({ page: { title: "", text }, topics: [] });

async function start(t, port, ...names) {
  const fake = await fakeCloudflare(t), make = await crowd(t, port, undefined, { cloudflare: fake.url, pagesFrom: `${fake.url}/site` }), people = [];
  for (const name of names) people.push(await make(name, about(`Made up, ${name}`)));
  return { fake, people };
}
const reserve = async (one, name, token = TOKEN, account = undefined) => { await one.do("username-reserve", { name, token, account }); await until(() => one.site.view().username.name === name && one.site.view().username.state === "on", `@${name} is online`); };
async function appOf(t, one) {
  await ok(one.site, "ai-switch", { on: true });
  const ai = await aiApp(t, one.folder);
  const approved = async (tool, args) => { const { id, state } = await ai.use(tool, args); assert.equal(state, "waiting"); await ok(one.site, "ai-approve", { id }); return ai.use("approvals", { id }); };
  return { ai, approved };
}

const seen = async (ai, name) => (await ai.use("people", { list: "found" })).people.find((o) => [o.username, o.looked_up].includes(`@${name}`));

test("an AI app finds a person by username, asks them, and messages them by it", { timeout: 450_000 }, async (t) => {
  const { fake, people: [rowan, skye] } = await start(t, PORT, "Rowan", "Skye");
  await reserve(rowan, "rowan");
  const { ai, approved } = await appOf(t, skye);
  const look = async (typed, name) => { await approved("find_people", { username: typed }); await until(() => !["looking", undefined].includes(skye.site.view().sought.find((o) => o.name === name)?.state), `${typed} is looked up`); return seen(ai, name); };
  const { id: _, ...found } = await look("＠rowan", "rowan");
  assert.deepEqual(found, { name: "Rowan", username: "@rowan", state: "found", their_words: "Made up, Rowan" });
  fake.projects.set("moonlight-copied", { ...fake.projects.get("moonlight-rowan"), name: "moonlight-copied", subdomain: "moonlight-copied.pages.dev" });
  for (const name of ["mirren", "copied"]) {
    const { id: _, ...none } = await look(`@${name}`, name);
    assert.deepEqual(none, { name: `@${name}`, looked_up: `@${name}`, state: "none" }, "a page that doesn't prove the name shows no username");
    assert.equal(await ai.refused("manage_person", { person: `@${name}`, do: "ask_to_connect" }), "Nobody has that username");
  }
  assert.equal(await ai.refused("find_people", { topics: ["＠rowan"] }), "A username isn't a topic");
  assert.equal(await ai.refused("find_people", { username: "row an" }), "Use 2 to 30 letters a to z, numbers and single dashes");
  assert.match(await ai.refused("send_message", { to: "@rowan", text: "Too early" }), /^Nobody here is called/);
  await until(() => skye.site.view().state === "online", "Skye is online");
  await approved("manage_person", { person: "@rowan", do: "ask_to_connect" });
  await until(() => rowan.site.view().asking.length > 0, "Rowan is asked", 240);
  await rowan.do("accept", { pub: rowan.site.view().asking[0].pub });
  await until(() => skye.person(rowan.key)?.online, "they connect", 240);
  assert.equal((await seen(ai, "rowan")).state, "contact");
  assert.equal((await ai.use("people")).people[0].username, "@rowan");
  assert.equal(await ai.refused("manage_person", { person: "@rowan", do: "ask_to_connect" }), "They're already connected");
  await approved("send_message", { to: "＠rowan", text: "Hello from the harbour" });
  await until(() => rowan.person(skye.key).messages.at(-1)?.text === "Hello from the harbour", "Rowan has the message", 60);
  await ok(skye.site, "ai-leave-out", { key: rowan.key, on: true });
  assert.equal(await seen(ai, "rowan"), undefined, "someone left out isn't found by their username either");
});

test("a username is registered and given up only once approved, and a page counts as off once it is", { timeout: 300_000 }, async (t) => {
  const { fake, people: [rowan, other] } = await start(t, PORT + 10, "Rowan", "Mallory"), { ai, approved } = await appOf(t, rowan), name = () => rowan.site.view().username.handle, page = async () => (await ai.use("my_moonlight")).public_page;
  assert.match(await ai.refused("change_settings", { setting: "username", value: "rowan" }), /needs their Cloudflare token/);
  await reserve(other, "taken", OTHER_TOKEN);
  fake.accounts.push("b".repeat(32));
  const asks = await call(rowan.site, "username-reserve", { name: "rowan", token: TOKEN }), { accounts } = await asks.json();
  assert.deepEqual([asks.status, accounts.map((one) => one.name)], [409, ["Made up", "Made up too"]]);
  await reserve(rowan, "rowan", TOKEN, accounts[0].id);
  const before = fake.calls.length, asked = await ai.use("change_settings", { setting: "username", value: "@rowan-2" });
  assert.deepEqual([asked.state, fake.calls.length, name()], ["waiting", before, "@rowan"], "nothing is asked of Cloudflare before approval");
  await ok(rowan.site, "ai-approve", { id: asked.id });
  await until(() => name() === "@rowan-2" && rowan.site.view().username.state === "on", "the new one is up");
  assert.equal(await ai.refused("change_settings", { setting: "username", value: "taken" }), "They can keep one old username. Give it up first");
  const old = await ai.use("change_settings", { setting: "give_up_username", value: "@rowan" });
  assert.ok(fake.projects.has("moonlight-rowan"), "an old name is kept until giving it up is approved");
  await ok(rowan.site, "ai-approve", { id: old.id });
  assert.ok(!fake.projects.has("moonlight-rowan"));
  const taken = await ai.use("change_settings", { setting: "username", value: "taken" });
  assert.equal((await call(rowan.site, "ai-approve", { id: taken.id })).status, 400);
  assert.equal((await ai.use("approvals", { id: taken.id })).why, "That username looks taken, so nothing was registered");
  await approved("change_settings", { setting: "public_page", on: true });
  await until(() => rowan.site.view().web?.state === "on", "the page is up", 200);
  assert.deepEqual(await page(), { address: "https://moonlight-rowan-2.pages.dev", state: "on" });
  assert.equal(await ai.refused("change_settings", { setting: "give_up_username", value: "rowan-2" }), "Turn off the public page first");

  fake.slow = true;
  const off = await ai.use("change_settings", { setting: "public_page", on: false }), sent = fake.uploads().length, ending = ok(rowan.site, "ai-approve", { id: off.id });
  await until(() => fake.uploads().length > sent, "Cloudflare is putting up the card");
  assert.deepEqual([rowan.site.view().web?.address, (await page()).address], Array(2).fill("https://moonlight-rowan-2.pages.dev"), "until Cloudflare has the card, the page counts as on");
  fake.down = true;
  await assert.rejects(ending);
  assert.equal((await ai.use("approvals", { id: off.id })).state, "failed");
  assert.deepEqual([rowan.site.view().web?.address, (await page()).address], Array(2).fill("https://moonlight-rowan-2.pages.dev"), "and after a failure too");
  fake.down = fake.slow = false;
  assert.equal((await approved("change_settings", { setting: "public_page", on: false })).state, "approved");
  assert.deepEqual([rowan.site.view().web, await page()], [null, "off"]);
  await approved("change_settings", { setting: "give_up_username", value: "rowan-2" });
  assert.deepEqual([name(), fake.projects.has("moonlight-rowan-2"), (await ai.use("my_moonlight")).username], ["", false, undefined]);
  assert.ok(![TOKEN, OTHER_TOKEN].some((token) => ai.heard().includes(token)), "no answer holds a Cloudflare token");
});
