import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { socketOwner, startSite } from "../src/site.js";

test("a one-time link opens the owner's page once, for a program the same user runs", { timeout: 30_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8905) });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const at = `http://127.0.0.1:${new URL(a.url).port}`, get = async (id) => fetch(`${at}/open/${id}`, { redirect: "manual" });
  const id = a.ticket(), opened = await get(id);
  assert.deepEqual([opened.status, opened.headers.get("location"), opened.headers.get("cache-control")], [303, `/#key=${a.key}`, "no-store"], "a one-time link opens the owner's page");
  assert.deepEqual([(await get(id)).status, (await get(`${a.ticket()}x`)).status], [403, 403], "once, and only with the link given");

  const table = [
    "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode",
    "   0: 0100007F:22B3 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 14665603 1 0000000000000000 100 0 0 10 0",
    "   1: 0100007F:C350 0100007F:22B3 01 00000000:00000000 00:00000000 00000000  1000        0 14665611 1 0000000000000000 20 4 30 10 -1",
    "   2: 0100007F:22B3 0100007F:C350 01 00000000:00000000 00:00000000 00000000  1000        0 14665612 1 0000000000000000 20 4 30 10 -1",
    "   3: 0100007F:C351 0100007F:22B3 01 00000000:00000000 00:00000000 00000000  1001        0 14665620 1 0000000000000000 20 4 30 10 -1",
  ].join("\n");
  assert.deepEqual(["C350", "C351", "C352"].map((port) => socketOwner(table, `0100007F:${port}`, "0100007F:22B3")), ["1000", "1001", undefined], "the user is read from the caller's end of the connection");
});
