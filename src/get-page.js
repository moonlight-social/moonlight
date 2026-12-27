import { createHash } from "node:crypto";
import { lookup } from "node:dns";
import { createWriteStream } from "node:fs";
import { request as plainRequest } from "node:http";
import { request as safeRequest } from "node:https";
import { BlockList } from "node:net";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";

const IDLE = 20_000, SLOWEST = 20_000, KNOWN = "pages.dev";
const NEAR = ["localhost", "local", "internal", "intranet", "lan", "home", "corp", "arpa", "onion"];
const near = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]]) near.addSubnet(net, bits, "ipv4");
const open = new BlockList();
open.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) near.addSubnet(net, bits, "ipv6");
export const isNear = (address, family) => (family === 6 ? !open.check(address, "ipv6") || near.check(address, "ipv6") : near.check(address, "ipv4"));

export class PageTrouble extends Error { constructor(kind) { super(kind); this.kind = kind; } }

export function tidyAddress(text) {
  if (typeof text !== "string" || text.length > 300) return null;
  const said = text.trim();
  let url;
  try { url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(said) ? said : `https://${said}`); } catch { return null; }
  const { protocol, hostname, username, password, port } = url, parts = hostname.split(".");
  if (!["https:", "http:"].includes(protocol) || username || password || port || parts.length < 2 || !/^([a-z\d-]+\.)+[a-z][a-z\d-]+$/.test(hostname) || NEAR.includes(parts.at(-1))) return null;
  const path = url.pathname.replace(/\/(index\.html)?$/, "");
  return /^(\/[\w.~%-]+)*$/.test(path) && !path.includes("..") ? `https://${hostname}${path}` : null;
}

const farOnly = (resolve) => (host, options, done) => resolve(host, { ...options, all: true }, (error, found) => {
  if (error) return done(error);
  const far = found.filter(({ address, family }) => !isNear(address, family));
  if (!far.length) return done(new PageTrouble("near"));
  if (options.all) done(null, far); else done(null, far[0].address, far[0].family);
});

const answers = (resolve) => new Promise((done) => resolve(KNOWN, (error) => done(!error)));

export function pageGetter(from, resolve = lookup) {
  return async function get(address, path, { most, exactly, to, signal }) {
    const url = new URL(from ? `${from}/${address.slice(8)}/${path}` : `${address}/${path}`), stop = new AbortController(), whole = setTimeout(() => stop.abort(), 30_000 + ((exactly ?? most) / SLOWEST) * 1000);
    try {
      const reply = await new Promise((done, failed) => {
        const asked = (from ? plainRequest : safeRequest)(url, { agent: false, signal: AbortSignal.any([stop.signal, ...(signal ? [signal] : [])]), ...(!from && { lookup: farOnly(resolve) }) }, done);
        asked.setTimeout(IDLE, () => asked.destroy(new PageTrouble("away")));
        asked.on("error", failed);
        asked.end();
      });
      if (reply.statusCode !== 200) { reply.destroy(); throw new PageTrouble([404, 410].includes(reply.statusCode) ? "gone" : reply.statusCode < 400 ? "moved" : "away"); }
      if (Number(reply.headers["content-length"] ?? 0) > most) { reply.destroy(); throw new PageTrouble("large"); }
      const sum = createHash("sha256"), parts = [];
      let size = 0;
      await pipeline(reply, async function* (chunks) {
        for await (const chunk of chunks) { size += chunk.length; if (size > most) throw new PageTrouble("large"); sum.update(chunk); yield chunk; }
      }, to ? createWriteStream(to, { mode: 0o600 }) : new Writable({ write(chunk, _, next) { parts.push(chunk); next(); } }));
      const bytes = Buffer.concat(parts);
      return { size, hash: sum.digest("hex"), bytes, get text() { return bytes.toString("utf8"); } };
    } catch (e) {
      if (e instanceof PageTrouble) throw e;
      throw new PageTrouble(e.code === "ENOTFOUND" && (await answers(resolve)) ? "lost" : "away");
    } finally { clearTimeout(whole); }
  };
}
