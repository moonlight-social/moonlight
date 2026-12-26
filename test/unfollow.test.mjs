import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { call, ok, openBrowser, openPage, step, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 13200);

const unfollowOnPage = async () => {
  const find = async (pick) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${pick}`); };
  const button = (text) => find(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === text)), buttons = () => [...document.querySelectorAll(".ties button")].map((b) => b.textContent);
  (await button("Profile")).click();
  (await button("1 Following")).click();
  await find(() => document.querySelector(".ties"));
  const before = buttons();
  (await button("Unfollow")).click();
  const sure = buttons();
  (await button("Unfollow")).click();
  await find(() => document.querySelector(".main").textContent.includes("You follow no one yet"));
  return { before, sure };
};

test("unfollowing takes someone's posts away, tells their computer, and can be undone", { timeout: 600_000 }, async (t) => {
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-"))), start = (i) => startSite({ folder: folders[i], port: PORT + i }), word = `test-${randomUUID()}`;
  let [a, b] = await Promise.all([start(0), start(1)]);
  t.after(async () => { await Promise.all([a.stop(), b.stop()]); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const follows = () => a.view().people.filter((p) => p.following && !p.left), one = () => follows()[0];
  await Promise.all([a, b].map(openPage));
  await ok(a, "name", { name: "Rowan" }); await ok(b, "name", { name: "Mirren" });
  await ok(a, "open-follow", { on: true }); await ok(b, "open-follow", { on: true });
  const photo = await (await ok(b, "media", new Uint8Array(1000), "image/png")).json();
  await ok(b, "post-create", { text: "From Mirren", media: [photo.id] });
  await ok(a, "look", { words: word, text: "Rowan here" }); await ok(b, "look", { words: word, text: "Mirren here" });
  await until(() => a.view().seen[0]?.open, "Rowan finds Mirren");
  await ok(a, "follow", { pub: a.view().seen[0].pub });
  await until(() => one()?.posts?.[0]?.media[0]?.have && b.view().followers === 1, "Rowan follows Mirren, and has the post and its photo", 150);
  const { key } = one(), mine = b.view().newest[0].key, keptFiles = () => (existsSync(join(folders[0], "kept")) ? readdirSync(join(folders[0], "kept"), { recursive: true }).filter((name) => name.includes(photo.id)) : []);
  assert.equal((await call(b, "unfollow", { key: mine })).status, 409, "Mirren doesn't follow Rowan");

  const open = await openBrowser(t, 1100, 900);
  assert.deepEqual(await open(`${a.url}/#key=${a.key}`, unfollowOnPage), { before: ["Unfollow", "Ask to connect"], sure: ["Unfollow", "Keep"] });
  await until(() => b.view().followers === 0, "Mirren's computer is told");
  await until(() => a.view().people.length === 0 && b.view().people.length === 0 && keptFiles().length === 0, "nothing of it is left on either");
  await new Promise((done) => setTimeout(done, 15_000));
  assert.deepEqual([b.view().followers, a.view().followers, a.view().people.length], [0, 0, 0], "and an old note doesn't bring it back");

  await until(() => a.view().seen[0]?.open, "Search shows Mirren as someone to follow again");
  await ok(a, "follow", { pub: a.view().seen[0].pub });
  await until(() => one()?.posts?.length && b.view().followers === 1, "Rowan follows Mirren again", 150);
  await ok(b, "follow-back", { key: mine });
  await until(() => one()?.followsYou && b.view().people[0]?.followsYou, "and Mirren follows back");
  await ok(a, "unfollow", { key });
  await until(() => b.view().followers === 0 && b.view().people[0]?.following && a.view().people.every((p) => p.follower && !p.following) && a.view().followers === 1, "Rowan unfollows, and Mirren still follows Rowan");
  await ok(a, "post-create", { text: "From Rowan" });
  await until(() => b.view().people[0].posts?.some((post) => post.text === "From Rowan"), "Mirren still gets Rowan's posts");

  await a.stop();
  await ok(b, "unfollow", { key: mine });
  assert.equal(b.view().people.length, 0, "Mirren unfollows while Rowan is offline");
  await b.stop();
  [a, b] = await Promise.all([start(0), start(1)]);
  await Promise.all([a, b].map(openPage));
  assert.equal(b.view().people.length, 0, "and it holds after a restart");
  await until(() => a.view().followers === 0, "Rowan's computer is told once both are back", 150);
  step("done");
});
