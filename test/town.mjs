import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { ok, openPage } from "./help.mjs";

const QUICK = { after: 1500, again: 4000, every: 500 };
const knows = (name) => ({ name, text: "", mayPhoto: true, messages: [] });
export async function town(t, names, links, port, held = QUICK, limits = {}) {
  const keys = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await newKeys()]))), all = {};
  names.forEach((name, i) => {
    const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), people = Object.fromEntries(links.filter((pair) => pair.includes(name)).map((pair) => pair.find((one) => one !== name)).map((other) => [keys[other].pub, knows(other)]));
    writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: keys[name], name, people }));
    let site = null;
    all[name] = { name,
      folder, key: keys[name].pub, secret: keys[name].secret,
      async start() { site = await startSite({ folder, port: port + i, limits: { held, ...limits } }); Object.assign(all[name], { url: site.url, at: { url: site.url, key: site.key } }); await openPage(site); },
      async stop() { const was = site; site = null; await was?.stop(); },
      view: () => site.view(),
      with: (other) => site.view().people.find((p) => p.key === keys[other].pub),
      messages: (other) => all[name].with(other).messages,
      say: (other, text) => ok(all[name].at, "message", { key: keys[other].pub, text }),
      state: () => { const file = join(folder, "held", "state.json"); return existsSync(file) ? JSON.parse(readFileSync(file)) : { holders: {}, holds: {}, outs: {} }; },
      files: () => readdirSync(join(folder, "held"), { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => readFileSync(join(one.parentPath, one.name))),
      file: (other) => { const at = join(folder, "held", "people"); return existsSync(at) ? readdirSync(at).filter((name) => !name.endsWith(".new")).map((name) => JSON.parse(readFileSync(join(at, name)))).find((one) => one.key === keys[other].pub) : undefined; },
      waits: (other) => all[name].state().holds[keys[other].pub]?.waits ?? [],
    };
    t.after(async () => { await all[name].stop(); rmSync(folder, { recursive: true, force: true, maxRetries: 5 }); });
  });
  await Promise.all(names.map((name) => all[name].start()));
  return all;
}
