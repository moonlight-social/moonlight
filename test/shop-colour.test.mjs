import test from "node:test";
import assert from "node:assert/strict";
import { contrast, isColour, shadesOf } from "../src/shop-colour.js";

test("words and links stay readable on every colour a seller can choose", () => {
  const steps = [0, 51, 102, 153, 204, 255], hex = (n) => n.toString(16).padStart(2, "0"), poor = [];
  for (const r of steps) for (const g of steps) for (const b of steps) {
    const { fill, words, light, dark } = shadesOf(`#${hex(r)}${hex(g)}${hex(b)}`), least = Math.min(contrast(fill, words), contrast(light, "#f7f7f8"), contrast(dark, "#1c1e22"));
    if (least < 4.2) poor.push([fill, words, least.toFixed(2)]);
  }
  assert.deepEqual(poor, []);
  assert.deepEqual(["#1f6f54", "#1F6F54", "red", "#fff", "#1f6f54;", null].map(isColour), [true, false, false, false, false, false]);
});
