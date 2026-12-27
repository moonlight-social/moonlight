import test from "node:test";
import assert from "node:assert/strict";
import { pageGetter } from "../src/get-page.js";

const none = () => Object.assign(new Error("no such host"), { code: "ENOTFOUND" });
const kindOf = (resolve) => pageGetter(undefined, resolve)("https://moonlight-rowan.pages.dev", "moonlight.json", { most: 1000 }).then(() => "found", (e) => e.kind);

test("an address nobody has is told from a computer that can't look addresses up", async () => {
  const asked = [];
  assert.equal(await kindOf((host, ...rest) => { asked.push(host); rest.at(-1)(host === "pages.dev" ? null : none(), [{ address: "104.18.20.135", family: 4 }]); }), "lost");
  assert.deepEqual(asked, ["moonlight-rowan.pages.dev", "pages.dev"]);
  assert.equal(await kindOf((host, ...rest) => rest.at(-1)(none())), "away");
});
