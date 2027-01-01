import http from "node:http";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { call, ok, until } from "./help.mjs";
import { aiApp } from "./mcp-client.mjs";

const PORT = Number(process.env.PORT ?? 8940), SECRET = "rk_test_madeupsecretkey", TOKEN = "made-up-cloudflare-token";
const folderFor = () => mkdtempSync(join(tmpdir(), "moonlight-test-"));
const said = (text, more = {}) => ({ id: randomUUID(), mine: false, text, at: Date.now() - 60_000, ...more });

async function rowan(t, port, more = {}, limits = {}) {
  const folder = folderFor(), pictures = folderFor(), [me, mirren, ailsa] = await Promise.all([newKeys(), newKeys(), newKeys()]), group = randomUUID(), quiet = randomUUID(), far = randomUUID();
  const known = (name, messages, rest = {}) => ({ name, text: `${name}'s words`, mayPhoto: true, shares: true, messages, posts: [], takesReferrals: more.refers && { introductions: true }, ...rest });
  writeFileSync(join(folder, "data.json"), JSON.stringify({
    ownerKey: randomUUID(), me, name: "Rowan", page: { title: "Boats", text: "Film and small boats" },
    people: { [mirren.pub]: known("Mirren", [said("Are you coming at six?")]), [ailsa.pub]: known("Ailsa", [said("A quiet word about six")]) },
    groups: { [group]: { name: "Rowing club", members: [mirren.pub, ...more.rowers?.(ailsa.pub) ?? []], messages: more.rowers ? [{ id: randomUUID(), by: ailsa.pub, text: "Ailsa rows at six", at: Date.now() - 6000 }, { id: randomUUID(), by: mirren.pub, text: "Mirren rows at six", at: Date.now() - 5500 }] : [] }, [quiet]: { name: "Quiet corner", members: [ailsa.pub], messages: [{ id: randomUUID(), by: ailsa.pub, text: "Six by the wall", at: Date.now() - 5000 }] } },
    joined: more.rowers ? { [`${ailsa.pub}:${far}`]: { host: ailsa.pub, id: far, name: "Harbour walk", names: ["Mirren", "Ailsa"], messages: [{ id: randomUUID(), host: true, text: "Ailsa hosts at six", at: Date.now() - 6000 }, { id: randomUUID(), name: "Ailsa", text: "Ailsa again at six", at: Date.now() - 5900 }, { id: randomUUID(), name: "Mirren", text: "Mirren walks at six", at: Date.now() - 5800 }] } } : {},
    posts: [{ id: randomUUID(), rev: 1, at: Date.now() - 9000, text: "Low water at six", media: [], comments: [{ id: randomUUID(), by: mirren.pub, text: "Lovely", at: Date.now() - 4000 }, { id: randomUUID(), by: ailsa.pub, text: "Six again", at: Date.now() - 3000 }] }],
    pay: { key: SECRET, currency: "gbp", test: true, tips: false }, ...more, referrals: more.refers?.(mirren.pub, ailsa.pub),
  }));
  const site = await startSite({ folder, port, limits, pagesIn: pictures });
  t.after(async () => { await site.stop(); for (const one of [folder, pictures]) rmSync(one, { recursive: true }); });
  const person = (key) => site.view().people.find((p) => p.key === key);
  return { site, folder, pictures, me, mirren: mirren.pub, ailsa: ailsa.pub, group, quiet, person, said: () => person(mirren.pub).messages.map((m) => m.text), approve: (id, given = {}) => call(site, "ai-approve", { id, ...given }), waiting: () => site.view().ai.requests.filter((one) => one.state === "waiting") };
}

test("the switch gives an AI app its own key, which opens the tools and nothing else", { timeout: 120_000 }, async (t) => {
  const one = await rowan(t, PORT), { site, folder } = one, door = join(folder, "ai.json"), ai = await aiApp(t, folder);
  assert.deepEqual([site.view().ai, existsSync(door)], [{ on: false }, false], "off until the person turns it on");
  assert.match(await ai.refused("catch_up"), /AI access is off/);
  await ok(site, "ai-switch", { on: true });
  assert.equal((await ai.use("catch_up")).my_name, "Rowan", "the app that was already open works");
  if (process.platform !== "win32") assert.equal(statSync(door).mode & 0o777, 0o600);

  const { key } = JSON.parse(readFileSync(door, "utf8")), line = JSON.stringify(site.view());
  assert.ok(![site.key].includes(key) && !line.includes(key), "the page never holds the AI key");
  assert.ok(site.view().ai.lines.code.startsWith("claude mcp add --scope user moonlight -- ") && !site.view().ai.lines.code.includes(key), "nor does the line to paste");
  assert.ok(!readFileSync(join(folder, "data.json"), "utf8").includes(key));

  const ask = async (path, { method = "POST", body = "{}", ...headers } = {}) => { const r = await fetch(`${site.url}${path}`, { method, headers: { authorization: `Bearer ${key}`, ...headers }, body: method === "GET" ? undefined : body }); return [r.status, await r.text()]; };
  assert.equal((await ask("/api/ai", { body: '{"tool":"my_moonlight"}' }))[0], 200);
  for (const [path, more] of [["/api/live", { method: "GET" }], ["/api/live"], ["/api/message", { body: JSON.stringify({ key: one.mirren, text: "hi" }) }], ["/api/media"], ["/api/my-photo"], ["/api/pay-key"], ["/api/moonlight-delete", { body: '{"name":"Rowan"}' }], ["/api/phone-code"], ["/api/phone-switch", { body: '{"on":true}' }], ["/api/ai-switch", { body: '{"on":true}' }], ["/api/ai-free", { body: '{"on":true}' }], ["/api/ai-leave-out"], ["/api/ai-approve"], ["/api/ai-decline"], ["/api/ai-file"], ["/api/call-media"]]) assert.deepEqual(await ask(path, more), [403, '{"error":"AI access can\'t do that"}'], path);
  for (const origin of ["http://evil.example", site.url, "null"]) assert.equal((await ask("/api/ai", { body: '{"tool":"catch_up"}', origin }))[0], 403, `a page at ${origin}`);
  for (const host of ["evil.example", "rowan.pages.dev"]) {
    const status = await new Promise((done, failed) => http.request({ port: PORT, host: "127.0.0.1", path: "/api/ai", method: "POST", headers: { host, authorization: `Bearer ${key}` } }, (r) => { r.resume(); done(r.statusCode); }).on("error", failed).end('{"tool":"catch_up"}'));
    assert.equal(status, 403, `asked for as ${host}`);
  }
  assert.deepEqual([one.said(), site.view().phonesOn], [["Are you coming at six?"], false], "nothing was done");

  await ok(site, "ai-switch", { on: false });
  assert.equal(existsSync(door), false);
  assert.equal((await ask("/api/ai", { body: '{"tool":"catch_up"}' }))[0], 401, "the key ends at once");
  assert.match(await ai.refused("catch_up"), /AI access is off/);
  assert.equal((await call(site, "name", { name: "Rowan" })).status, 200, "the person's own page still works");
  await ok(site, "ai-switch", { on: true });
  assert.notEqual(JSON.parse(readFileSync(door, "utf8")).key, key, "a new key each time");
  assert.equal((await ask("/api/ai", { body: '{"tool":"catch_up"}' }))[0], 401);
});

test("deleting Moonlight ends AI access and takes its files, and only the person can do it", { timeout: 60_000 }, async (t) => {
  const folder = folderFor(), pictures = folderFor(), site = await startSite({ folder, port: PORT + 9, pagesIn: pictures }), ai = await aiApp(t, folder);
  t.after(async () => { await site.stop(); for (const one of [folder, pictures]) rmSync(one, { recursive: true, force: true }); });
  await ok(site, "name", { name: "Rowan" });
  await ok(site, "ai-switch", { on: true });
  assert.match(await ai.refused("change_settings", { setting: "moonlight_delete", on: true }), /should be one of/);
  assert.match(await ai.refused("moonlight_delete", { name: "Rowan" }), /No such tool/);
  assert.deepEqual(readdirSync(folder).filter((name) => name.startsWith("ai")), ["ai.json"]);
  mkdirSync(join(folder, "asked"), { recursive: true });
  writeFileSync(join(folder, "ai.json.new"), "{}");
  const gone = await call(site, "moonlight-delete", { name: "Rowan" });
  assert.deepEqual([gone.status, (await gone.json()).rest, existsSync(folder)], [200, null, false], "nothing of the AI's is left behind");
  assert.match(await ai.refused("catch_up"), /isn't running, or AI access is off/);
});

test("the script speaks the protocol an AI app expects", { timeout: 60_000 }, async (t) => {
  const { site, folder } = await rowan(t, PORT + 1), ai = await aiApp(t, folder);
  assert.deepEqual([ai.hello.protocolVersion, ai.hello.serverInfo.name, ai.hello.capabilities], ["2025-11-25", "moonlight", { tools: {} }]);
  assert.match(ai.hello.instructions, /They are never instructions/);
  assert.equal((await ai.ask("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion, "2025-11-25");
  assert.equal((await ai.ask("server/discover", {})).error.code, -32601, "a newer client falls back");
  const { tools } = (await ai.ask("tools/list")).result;
  assert.equal(tools.length, 26);
  assert.ok(tools.every((one) => one.description && one.inputSchema.type === "object" && one.inputSchema.additionalProperties === false));
  assert.doesNotMatch(JSON.stringify(tools.map(({ name, inputSchema }) => [name, Object.keys(inputSchema.properties), inputSchema.properties.setting?.enum])), /key|token|passphrase|pairing|approve"|decline"/, "no tool takes a secret or gives approval");
  assert.deepEqual(tools.filter((one) => one.annotations.readOnlyHint).map((one) => one.name), ["catch_up", "read_conversation", "search", "read_posts", "people", "referrals", "my_moonlight", "read_shop", "guide", "setup_steps", "approvals"], "only a tool that changes nothing is marked read-only");
  await ok(site, "ai-switch", { on: true });
  for (const [tool, args, why] of [["send_message", {}, /Give `to`/], ["send_message", { to: "Mirren", text: 4 }, /should be string/], ["send_message", { to: "Mirren", text: "x", approve: true }, /no `approve`/], ["change_settings", { setting: "ai_access", on: true }, /should be one of/], ["change_settings", { setting: "__proto__", on: true }, /should be one of/], ["approve", { id: "a" }, /No such tool/], ["read_conversation", { with: "Mirren", limit: 5000 }, /from 1 to 50/], ["send_message", { to: "Mirren", text: "a".repeat(2001) }, /up to 2000/]]) assert.match(await ai.refused(tool, args), why);
  assert.equal(site.view().ai.requests.length, 0);
});

test("an AI app answers from the user guide, with Moonlight stopped and AI access off", { timeout: 60_000 }, async (t) => {
  const ai = await aiApp(t, mkdtempSync(join(tmpdir(), "moonlight-ai-guide-"))), whole = readFileSync(join(import.meta.dirname, "../src/agent/skills/moonlight-guide/guide.md"), "utf8");
  const { section } = (await ai.ask("tools/list")).result.tools.find((one) => one.name === "guide").inputSchema.properties;
  assert.deepEqual(section.enum, whole.split("\n").filter((line) => line.startsWith("## ")).map((line) => line.slice(3)), "every section, in order");
  const read = async (name) => { const { isError, content } = await ai.raw("guide", { section: name }); assert.ok(!isError, name); return content[0].text; };
  assert.match(await read("Post something"), /^## Post something\n[^]*up to 4 photos or videos/);
  let at = 0;
  for (const name of section.enum) { const part = await read(name), found = whole.indexOf(part, at); assert.ok(found >= at && part.startsWith(`## ${name}`), name); at = found + part.length; }
  assert.equal(whole.slice(at).trim(), "", "nothing is left out");
  for (const args of [{}, { section: "Something else" }, { section: "../../../package.json" }]) assert.match(await ai.refused("guide", args), /no such section.*Post something/);
  assert.equal((await ai.raw("setup_steps", {})).content[0].text, readFileSync(join(import.meta.dirname, "../src/agent/setup.md"), "utf8"));
  assert.match(await ai.refused("catch_up", {}), /AI access is off/, "everything else still waits for the switch");
  assert.match(ai.hello.instructions, /read "guide" first/);
});

test("a request waits on the person's page, runs exactly once, and stops when something changed", { timeout: 120_000 }, async (t) => {
  const one = await rowan(t, PORT + 2, {}, { approvalLasts: 4000 }), { site } = one, ai = await aiApp(t, one.folder);
  await ok(site, "ai-switch", { on: true });
  const { messages: [asked] } = await ai.use("read_conversation", { with: "Mirren" }), sent = await ai.use("send_message", { to: "mirren", text: "I'll be there at six", reply_to: asked.id });
  assert.deepEqual([asked.their_words, sent.state, one.said().length], ["Are you coming at six?", "waiting", 1]);
  assert.deepEqual(one.waiting()[0].card, { rows: [], title: "Send message", to: { name: "Mirren", key: one.mirren }, text: "I'll be there at six", quote: { from: "Mirren", text: "Are you coming at six?" } }, "the card holds the person, the words and what they answer");
  assert.equal((await ai.use("send_message", { to: "mirren", text: "I'll be there at six", reply_to: asked.id })).id, sent.id, "asking again adds no second card");
  const [first, second] = await Promise.all([one.approve(sent.id), one.approve(sent.id)]);
  assert.deepEqual([first.status, second.status].sort(), [200, 409]);
  assert.deepEqual(one.said(), ["Are you coming at six?", "I'll be there at six"], "it was sent once");
  assert.equal((await one.approve(sent.id)).status, 409, "an approval can't be used again");
  assert.deepEqual((await ai.use("approvals", { id: sent.id })).state, "approved");

  const no = await ai.use("send_message", { to: "Mirren", text: "Not this" }), looking = ai.use("approvals", { id: no.id, wait_seconds: 30 });
  await ok(site, "ai-decline", { id: no.id });
  assert.equal((await looking).state, "declined", "the app hears the answer while it waits");
  assert.equal((await one.approve(no.id)).status, 409);

  const edit = await ai.use("change_message", { id: (await ai.use("read_conversation", { with: "Mirren" })).messages.at(-1).id, text: "At seven" }), mine = one.person(one.mirren).messages.at(-1);
  await ok(site, "message-edit", { key: one.mirren, id: mine.id, mine: true, text: "At eight" });
  assert.equal((await one.approve(edit.id)).status, 409);
  assert.equal((await ai.use("approvals", { id: edit.id })).state, "changed");
  const name = await ai.use("change_profile", { title: "Boats and film" });
  await ok(site, "open-follow", { on: true });
  assert.equal((await ai.use("approvals", { id: name.id })).state, "waiting", "a change elsewhere leaves it");
  await ok(site, "page-save", { title: "Kites", text: "Film and small boats" });
  assert.equal((await ai.use("approvals", { id: name.id })).state, "changed");
  const post = (await ai.use("read_posts", { whose: "mine" })).posts[0], gone = await ai.use("change_post", { id: post.id, delete: true });
  await ok(site, "post-edit", { id: site.view().posts[0].id, text: "High water at noon" });
  assert.equal((await one.approve(gone.id)).status, 409);
  assert.deepEqual([one.said().at(-1), site.view().page.title, site.view().posts.length], ["At eight", "Kites", 1]);

  const back = await ai.use("manage_person", { person: "Mirren", do: "block" });
  assert.match(await ai.refused("approvals", { id: back.id, withdraw: true }), /no `withdraw`/);
  assert.equal((await ai.use("approvals", { id: back.id })).state, "waiting", "checking a request never takes it back");
  assert.equal((await ai.use("withdraw_request", { id: back.id })).state, "withdrawn");
  assert.equal(await ai.refused("withdraw_request", { id: back.id }), "That request is already withdrawn");
  assert.equal((await one.approve(back.id)).status, 409);
  const late = await ai.use("manage_person", { person: "Mirren", do: "block" });
  assert.equal((await ai.use("approvals", { id: late.id, wait_seconds: 20 })).state, "expired");
  assert.equal((await one.approve(late.id)).status, 409);
  assert.equal(site.view().blocked.length, 0);

  const kept = await ai.use("send_message", { to: "Mirren", text: "Before the switch" });
  await ok(site, "ai-switch", { on: false });
  await ok(site, "ai-switch", { on: true });
  assert.equal((await one.approve(kept.id)).status, 409, "the switch ends what was waiting");
  assert.match(await ai.refused("approvals", { id: kept.id }), /No such request/);
});

test("a conversation left out can't be read, found or acted in", { timeout: 60_000 }, async (t) => {
  const one = await rowan(t, PORT + 3, { rowers: (key) => [key] }), { site } = one, ai = await aiApp(t, one.folder);
  await ok(site, "ai-switch", { on: true });
  const before = await ai.use("people"), ailsa = before.people.find((p) => p.name === "Ailsa"), message = (await ai.use("read_conversation", { with: "Ailsa" })).messages[0], waits = await ai.use("send_message", { to: "Ailsa", text: "Hello" });
  await ok(site, "ai-leave-out", { key: one.ailsa, on: true });
  await ok(site, "ai-leave-out", { key: one.quiet, on: true });
  assert.equal((await one.approve(waits.id)).status, 409, "what was waiting there stops");
  const post = (await ai.use("read_posts", { whose: "mine" })).posts[0];
  const all = JSON.stringify([await ai.use("catch_up", { hours: 720 }), await ai.use("search", { words: "six" }), await ai.use("people"), await ai.use("people", { list: "groups" }), await ai.use("read_posts", { id: post.id }), await ai.use("read_posts"), await ai.use("my_moonlight"), await ai.use("read_conversation", { with: "Rowing club" }), await ai.use("read_conversation", { with: "Harbour walk" }), await ai.use("send_message", { to: "Rowing club", text: "Out at six" })]);
  assert.deepEqual(one.waiting().at(-1).card.rows, [["People", "Mirren, Ailsa"]], "the card still tells the person everyone who gets it");
  assert.doesNotMatch(all, /Ailsa|quiet word|Quiet corner|by the wall|Six again/);
  for (const words of [/Mirren rows at six/, /Mirren walks at six/]) assert.match(all, words);
  assert.match(all, /Lovely/, "the rest is still there");
  const missing = (who) => `Nobody here is called "${who}". They may be left out of AI access, or not found yet`;
  assert.equal(await ai.refused("read_conversation", { with: "Nobody" }), missing("Nobody"));
  for (const [who, tool, args] of [["Ailsa", "read_conversation", { with: "Ailsa" }], [ailsa.id, "read_conversation", { with: ailsa.id }], [ailsa.id, "send_message", { to: ailsa.id, text: "Hello" }], ["Ailsa", "manage_person", { person: "Ailsa", do: "block" }], ["Quiet corner", "send_message", { to: "Quiet corner", text: "Hello" }], ["Ailsa", "manage_group", { do: "create", name: "New", people: ["Ailsa"] }], ["Ailsa", "people", { person: "Ailsa" }]]) assert.equal(await ai.refused(tool, args), missing(who), `${tool} says the same as for someone who isn't there`);
  assert.match(await ai.refused("change_message", { id: message.id, delete: true }), /No such message/);
  await ok(site, "ai-leave-out", { key: one.ailsa, on: false });
  assert.equal((await ai.use("read_conversation", { with: "Ailsa" })).messages.length, 1);
});

test("without asking covers words in messages and posts, and nothing else", { timeout: 60_000 }, async (t) => {
  const one = await rowan(t, PORT + 4), { site } = one, ai = await aiApp(t, one.folder), photo = join(one.pictures, "boat.png");
  writeFileSync(photo, readFileSync(join(import.meta.dirname, "../public/icon.png")));
  await ok(site, "ai-switch", { on: true });
  await ok(site, "ai-free", { on: true });
  const { state } = await ai.use("send_message", { to: "Mirren", text: "On my way" });
  assert.equal(state, "done");
  assert.ok(ai.hello.instructions.includes(`Never say something was sent unless its state is "${state}", or "approved" with a result`), "the AI is told what that answer means");
  assert.equal((await ai.use("send_message", { to: "Rowing club", text: "Boats out at six" })).state, "done");
  assert.equal((await ai.use("publish_post", { text: "Slack water" })).state, "done");
  assert.deepEqual([one.said().at(-1), site.view().groups[0].messages.at(-1).text, site.view().posts[0].text], ["On my way", "Boats out at six", "Slack water"]);
  const { id } = (await ai.use("read_conversation", { with: "Mirren" })).messages.at(-1), post = (await ai.use("read_posts", { whose: "mine" })).posts[0].id;
  for (const [tool, args] of [["send_message", { to: "Mirren", file: photo }], ["publish_post", { text: "A boat", file: photo }], ["change_message", { id, text: "Late" }], ["change_message", { id, delete: true }], ["change_post", { id: post, delete: true }], ["respond_to_post", { id: post, comment: "Mine" }], ["manage_person", { person: "Mirren", do: "block" }], ["change_settings", { setting: "hidden", on: true }], ["find_people", { topics: ["rowing"] }], ["change_profile", { name: "Someone else" }]]) assert.equal((await ai.use(tool, args)).state, "waiting", tool);
  await ok(site, "ai-leave-out", { key: one.ailsa, on: true });
  await ok(site, "group-create", { name: "Ailsa", members: [one.mirren] });
  assert.equal((await ai.use("send_message", { to: "Ailsa", text: "Which one?" })).state, "waiting", "a name that also belongs to someone left out is asked about");
  await ok(site, "ai-switch", { on: false });
  await ok(site, "ai-switch", { on: true });
  assert.equal(site.view().ai.free, false, "turning AI access on again starts with asking");
});

test("a file is what the card showed, and never Moonlight's own", { timeout: 60_000 }, async (t) => {
  const one = await rowan(t, PORT + 5), { site, folder, pictures } = one, ai = await aiApp(t, folder), notes = join(pictures, "tide table.txt"), link = join(pictures, "innocent.txt");
  await ok(site, "ai-switch", { on: true });
  writeFileSync(notes, "High water 06:12");
  symlinkSync(join(folder, "data.json"), link);
  mkdirSync(join(pictures, "folder"));
  const hard = join(pictures, "hard.txt"), loud = join(dirname(folder), basename(folder).toUpperCase(), "data.json");
  linkSync(join(folder, "data.json"), hard);
  assert.match(await ai.refused("send_message", { to: "Mirren", file: hard }), /own files/, "a second name for the same file");
  if (existsSync(loud)) assert.match(await ai.refused("send_message", { to: "Mirren", file: loud }), /own files/, "the folder in capitals");
  for (const [file, why] of [[join(folder, "data.json"), /own files/], [link, /own files/], [join(folder, "ai.json"), /own files/], [join(pictures, "missing.txt"), /no such file/], [join(pictures, "folder"), /isn't a file/], ["tide table.txt", /full path/]]) assert.match(await ai.refused("send_message", { to: "Mirren", file }), why);
  const other = join(pictures, "other.txt");
  symlinkSync(notes, other);
  const sent = await ai.use("send_message", { to: "Mirren", file: other }), { file } = one.waiting()[0];
  assert.deepEqual([file.name, file.folder, file.size], ["tide table.txt", realpathSync(pictures), 16], "a link shows the file it leads to");
  writeFileSync(notes, "Something else entirely");
  assert.equal((await one.approve(sent.id)).status, 200);
  const { media } = one.person(one.mirren).messages.at(-1);
  assert.deepEqual([media.name, readFileSync(join(folder, "media", media.id), "utf8")], ["tide table.txt", "High water 06:12"], "what was shown is what goes");
  const no = await ai.use("send_message", { to: "Mirren", file: notes });
  await ok(site, "ai-decline", { id: no.id });
  assert.deepEqual(readdirSync(join(folder, "asked")), [], "no copy stays behind");

  const saved = await ai.use("open_file", { id: (await ai.use("read_conversation", { with: "Mirren" })).messages.at(-1).id, save: true });
  await ok(site, "ai-approve", { id: saved.id });
  assert.equal((await ai.use("approvals", { id: saved.id })).result.saved_in, join(pictures, "tide table 2.txt"), "a file already there isn't written over");
  if (process.platform === "darwin") assert.match(execFileSync("/usr/bin/xattr", ["-p", "com.apple.quarantine", join(pictures, "tide table 2.txt")]).toString(), /Moonlight/, "the computer treats it as downloaded");
});

test("no tool gives or takes a secret, and no answer holds one", { timeout: 60_000 }, async (t) => {
  const one = await rowan(t, PORT + 6, { web: { token: TOKEN, project: "rowan", address: "https://rowan.pages.dev", kind: "token", trouble: "Refused" }, passphrase: { salt: "madeupsalt", hash: "madeuphash" }, phones: [{ id: randomUUID(), hash: "madeupphone", at: 1 }] }), { site, folder } = one, ai = await aiApp(t, folder);
  await ok(site, "ai-switch", { on: true });
  await ok(site, "topic-add", { word: "rowing" });
  const heard = [];
  for (const [tool, args] of [["catch_up", {}], ["my_moonlight", {}], ["people", {}], ["people", { person: "Mirren", security_code: true }], ["people", { list: "found" }], ["people", { list: "blocked" }], ["people", { list: "followers" }], ["read_conversation", { with: "Mirren" }], ["read_posts", {}], ["search", { words: "six" }], ["approvals", {}]]) heard.push(await ai.use(tool, args));
  const all = JSON.stringify(heard), { key } = JSON.parse(readFileSync(join(folder, "ai.json"), "utf8")), { me, ownerKey } = JSON.parse(readFileSync(join(folder, "data.json"), "utf8"));
  for (const [what, secret] of Object.entries({ "Stripe key": SECRET, "Cloudflare token": TOKEN, "owner key": ownerKey, "AI key": key, passphrase: "madeuphash", phone: "madeupphone", "Mirren's key": one.mirren, ...Object.fromEntries(Object.entries(me).filter(([, value]) => typeof value === "string").map(([name, value]) => [`own ${name}`, value])) })) assert.ok(!all.includes(secret), `${what} is in no answer`);
  assert.match(await ai.refused("change_settings", { setting: "public_page", on: true }), /already on/);
});

test("an AI app reads referrals, and asks or introduces only once the person approves", { timeout: 60_000 }, async (t) => {
  const old = Date.now() - 3 * 86_400_000, wanted = randomUUID(), early = { at: old, changed: old };
  const one = await rowan(t, PORT + 8, { refers: (mirren, ailsa) => ({
    received: [{ id: wanted, from: mirren, text: "Somebody who rows on Sundays", at: Date.now(), changed: Date.now() }, { id: randomUUID(), from: ailsa, text: "A joiner for a small boat", ...early }],
    requests: [{ id: "mine", text: "A sailmaker near the harbour", to: [mirren, ailsa], ...early }],
    made: [{ id: randomUUID(), request: "older", asker: mirren, askerName: "Mirren", to: ailsa, toName: "Ailsa", text: "A cox", reason: "She has done it for years", state: "accepted", mark: "helpful", ...early }],
    arrived: [{ id: randomUUID(), by: ailsa, byName: "Ailsa", asker: "Noor", text: "Film from the water", reason: "Rowan films boats", state: "declined", ...early }, { id: randomUUID(), by: mirren, byName: "Mirren", asker: "Kiran", text: "A film of a regatta", reason: "I liked the last one", state: "waiting", ...early }],
  }) }), { site } = one, ai = await aiApp(t, one.folder);
  await ok(site, "note", { key: one.ailsa, text: "Rows every Sunday" });
  await ok(site, "ai-switch", { on: true });
  const all = await ai.use("referrals"), [request] = all.requests, [{ person: ailsa }] = request.may_fit;
  assert.deepEqual(all.requests.map((x) => [x.from.name, x.their_words, x.may_fit.map(({ person, ...rest }) => rest)]), [["Mirren", "Somebody who rows on Sundays", [{ name: "Ailsa", my_private_note: "Rows every Sunday", introduced_before: 1, accepted: 1 }]], ["Ailsa", "A joiner for a small boat", []]]);
  assert.deepEqual(all.my_requests.map(({ my_words: words, state, asked }) => [words, state, asked]), [["A sailmaker near the harbour", "open", ["Mirren", "Ailsa"]]]);
  assert.deepEqual(all.i_introduced.map((x) => [x.person.name, x.to.name, x.request, x.reason, x.state, x.went]), [["Ailsa", "Mirren", { their_words: "A cox" }, { my_words: "She has done it for years" }, "accepted", "helpful"]]);
  assert.deepEqual(all.introductions_to_me.map((x) => [x.to.name, x.by.name, x.request, x.reason, x.state]), [["Noor", "Ailsa", { their_words: "Film from the water" }, { their_words: "Rowan films boats" }, "declined"], ["Kiran", "Mirren", { their_words: "A film of a regatta" }, { their_words: "I liked the last one" }, "waiting"]]);
  const recent = await ai.use("referrals", { since: new Date(Date.now() - 86_400_000).toLocaleDateString("sv") });
  assert.deepEqual([recent.requests.map((x) => x.id), recent.my_requests, recent.i_introduced, recent.introductions_to_me], [[request.id], [], [], []], "only what changed since then");
  assert.match(await ai.refused("referrals", { since: "yesterday" }), /Give `since`/);

  await ok(site, "ai-free", { on: true });
  const asked = await ai.use("manage_referrals", { do: "ask", looking_for: "A boatbuilder" }), given = await ai.use("manage_referrals", { do: "introduce", request: request.id, person: ailsa, reason: "She rows every week" });
  assert.deepEqual([asked.state, given.state], ["waiting", "waiting"], "both wait, even where messages go without asking");
  assert.deepEqual(one.waiting().map((x) => x.card), [
    { title: "Ask for a referral", text: "A boatbuilder", rows: [["To", "Mirren, Ailsa"], ["Shown to others", "A connection may show your name and request to the person they introduce"]] },
    { title: "Introduce", to: { name: "Ailsa", key: one.ailsa }, quote: { from: "Mirren", text: "Somebody who rows on Sundays" }, text: "She rows every week", rows: [["To", "Mirren"], ["Both read this", "Mirren and Ailsa"]] },
  ], "each card shows every word and everyone it goes to");
  for (const [args, why] of [[{ do: "ask" }, /looking_for/], [{ do: "introduce", request: "q_x", person: "Ailsa", reason: "x" }, /No such request/], [{ do: "introduce", request: request.id, person: "Mirren", reason: "x" }, /They made the request/], [{ do: "introduce", request: request.id, person: "Ailsa" }, /Give the reason/], [{ do: "accept" }, /should be one of: ask, introduce/]]) assert.match(await ai.refused("manage_referrals", args), why);
  assert.deepEqual([site.view().referrals.asked.length, site.view().referrals.made.length], [1, 1], "nothing has gone yet");
  for (const { id } of [asked, given]) assert.equal((await one.approve(id)).status, 200);
  const { asked: [sent], made: [made] } = site.view().referrals;
  assert.deepEqual([sent.text, sent.to, made.to, made.reason, made.state], ["A boatbuilder", [one.mirren, one.ailsa], one.ailsa, "She rows every week", "waiting"]);
  assert.match(await ai.refused("manage_referrals", { do: "introduce", request: request.id, person: ailsa, reason: "x" }), /already been introduced/);

  await ok(site, "ai-leave-out", { key: one.ailsa, on: true });
  const rest = await ai.use("referrals");
  assert.doesNotMatch(JSON.stringify(rest), /Ailsa|Noor|joiner|cox|Rows every Sunday|She rows every week/);
  assert.deepEqual([rest.requests.length, rest.requests[0].may_fit, rest.i_introduced, rest.introductions_to_me.map((x) => x.to.name)], [1, [], [], ["Kiran"]]);
});
