import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { ok, openPage, until } from "./help.mjs";

test("a computer without Tor says so, and the page is told which computer it is", { timeout: 180_000 }, async (t) => {
  const [folder, empty] = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-"))), path = process.env.PATH;
  process.env.PATH = empty;
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8894) });
  t.after(async () => { process.env.PATH = path; await a.stop(); for (const made of [folder, empty]) rmSync(made, { recursive: true }); });
  await openPage(a);
  assert.equal(a.view().platform, process.platform);
  await ok(a, "phone-switch", { on: true });
  await until(() => a.view().link?.missing, "phone access reports that Tor is missing");
  assert.deepEqual([a.view().link.trouble, a.view().link.address], ["Tor isn't installed on this computer", null]);
});
