import test from "node:test";
import assert from "node:assert/strict";
import { alike, suggest, wordsIn } from "../src/referral-match.js";

const TEXT = "I'm looking for a bookkeeper who knows Shopify";
const one = (name, more = {}) => ({ key: name, name, note: "", title: "", about: "", helpful: 0, declined: 0, ...more });
const names = (people, text = TEXT) => suggest({ text, people }).map(({ key }) => key);

test("words match in their common forms, and not by chance", () => {
  assert.deepEqual(wordsIn(TEXT), ["bookkeeper", "shopify"]);
  for (const [a, b] of [["plumb", "plumber"], ["bookkeeper", "bookkeeping"]]) assert.ok(alike(a, b) && alike(b, a), `${a} ${b}`);
  for (const [a, b] of [["content", "contest"], ["internet", "international"], ["art", "artisan"]]) assert.ok(!alike(a, b) && !alike(b, a), `${a} ${b}`);
});

test("a person's own notes come before what others say of themselves", () => {
  const mei = one("Mei", { about: "Bookkeeper for Shopify sellers" }), priya = one("Priya", { about: "Bookkeeper for online shops", note: "Did our Shopify accounts" });
  assert.deepEqual(names([mei, priya, one("Sam", { about: "Joiner in Leeds" })]), ["Priya", "Mei"]);
  assert.deepEqual(suggest({ text: TEXT, people: [priya] })[0], { key: "Priya", says: "Bookkeeper for online shops", note: "Did our Shopify accounts" });
});

test("Helpful raises a person and a decline lowers them", () => {
  const about = "Bookkeeper";
  assert.deepEqual(names([one("Ada", { about }), one("Bea", { about, helpful: 1 }), one("Cai", { about, declined: 1 })]), ["Bea", "Ada", "Cai"]);
  assert.deepEqual(names([one("Bea", { about }), one("Ada", { about })]), ["Ada", "Bea"]);
});

test("at most 5 people, each line up to 160 characters, and nobody for a request of common words", () => {
  const many = Array.from({ length: 9 }, (_, i) => one(`P${i}`, { about: `${"Long words about nothing much. ".repeat(20)}bookkeeper ${"and more words after it ".repeat(20)}` })), found = suggest({ text: TEXT, people: many });
  assert.equal(found.length, 5);
  for (const { says } of found) assert.ok(says.length <= 160 && says.includes("bookkeeper"), says);
  assert.deepEqual(names(many, "Somebody who is good at it"), []);
});

test("a request is matched once with each profile, and again when a note or profile changes", () => {
  const words = "harbour kettle linen rowing bakery violin garden timber pottery sailing".split(" "), about = (seed) => Array.from({ length: 600 }, (_, i) => `${words[(i * 7 + seed) % 10]}${i % 9}${seed}${i % 12 === 11 ? "." : ""}`).join(" ");
  const people = Array.from({ length: 100 }, (_, i) => ({ key: `P${i}`, name: `P${i}`, note: "", about: about(i) })), request = {}, text = "A roofer, a harbour pilot or a linen weaver";
  const timed = (times) => { const from = performance.now(); for (let i = 0; i < times; i++) suggest({ text, people, request }); return performance.now() - from; };
  const first = timed(1), later = timed(20);
  assert.ok(later < first * 5, `the first took ${first.toFixed(1)} ms and the next 20 took ${later.toFixed(1)} ms`);
  people[40] = { ...people[40], note: "Mended our roof. A good roofer" };
  assert.deepEqual(suggest({ text, people, request })[0], { key: "P40", says: suggest({ text, people: [people[40]] })[0].says, note: "A good roofer" });
  people[41] = { ...people[41], about: "Roofer and linen weaver, and a harbour pilot" };
  assert.equal(suggest({ text, people, request })[1].key, "P41");
  assert.equal(suggest({ text, people: people.slice(0, 41), request }).some((one) => one.key === "P41"), false);
});
