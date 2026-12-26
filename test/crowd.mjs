import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { ok, openPage, until } from "./help.mjs";

export const film = (size) => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), randomBytes(size - 4)]);

export async function crowd(t, port, stripe, web = {}) {
  const folders = [], sites = new Set();
  t.after(async () => { await Promise.all([...sites].map((site) => site.stop())); for (const folder of folders) rmSync(folder, { recursive: true, force: true }); });
  return async (name, more = {}, limits = {}) => {
    const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), file = join(folder, "data.json"), at = port + folders.length, me = more.me ?? (await newKeys());
    folders.push(folder);
    writeFileSync(file, JSON.stringify({ ownerKey: randomUUID(), broadcast: true, people: {}, ...more, name, me }));
    const one = {
      folder, me, key: me.pub, site: null,
      saved: () => JSON.parse(readFileSync(file)),
      async start() { one.site = await startSite({ folder, port: at, stripe, ...web, limits: { visitEvery: 5000, battery: async () => false, ...limits } }); sites.add(one.site); await openPage(one.site); },
      async stop() { sites.delete(one.site); await one.site.stop(); },
      do: (action, body, type) => ok(one.site, action, body, type),
      person: (key) => one.site.view().people.find((p) => p.key === key),
      has: (key, text) => one.person(key)?.posts?.find((post) => post.text === text && post.media.every((m) => m.have)),
      async file(key, id) { return Buffer.from(await (await one.do("media-get", { key, id })).arrayBuffer()); },
      async post(text, bytes, more = {}) {
        const id = bytes && (await (await one.do("media", bytes, "video/webm")).json()).id;
        await one.do("post-create", { text, media: id ? [id] : [], ...more });
        return id;
      },
    };
    await one.start();
    return one;
  };
}

export const follows = (creator, more = {}) => ({ people: { [creator.pub]: { name: "Rowan", text: "", mayPhoto: false, shares: true, messages: [], following: true, visits: creator.visits, ...more } } });

export async function creatorWith(make, { followers, places = 3, ...more }, limits) {
  const me = await newKeys(), keys = await Promise.all(Array.from({ length: followers }, newKeys));
  const people = Object.fromEntries(keys.map(({ pub }, n) => [pub, { name: `Follower ${n + 1}`, text: "", mayPhoto: true, messages: [], follower: true }]));
  const rowan = await make("Rowan", { me, people, sharing: { places }, ...more }, limits);
  return { rowan, keys, creator: { pub: me.pub, visits: rowan.site.flock.myVisits } };
}
export const counted = (rowan, names) => until(() => names.every((name) => rowan.site.view().supporters.some((one) => one.name === name)), `${names.join(" and ")} hold${names.length > 1 ? "" : "s"} the feed`, 240);
