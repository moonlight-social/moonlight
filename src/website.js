import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList } from "node:net";
import { readHandle } from "../public/handle.js";

const SITE_TEXT = 100, HOPS = 3, PAGE_MAX = 1_000_000, WITHIN = 12_000, HEADERS_MAX = 32_768;
const NEAR = ["localhost", "local", "internal", "intranet", "lan", "home", "corp", "arpa", "onion", "test", "invalid"];
const near = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]]) near.addSubnet(net, bits, "ipv4");
const open = new BlockList();
open.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) near.addSubnet(net, bits, "ipv6");
export const isNear = (address, family) => (family === 6 ? !open.check(address, "ipv6") || near.check(address, "ipv6") : near.check(address, "ipv4"));

export function tidySite(text) {
  if (typeof text !== "string" || text.length > 300) return null;
  const said = text.trim();
  let url;
  try { url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(said) ? said : `https://${said}`); } catch { return null; }
  const { protocol, hostname, username, password, port, pathname, search, hash } = url;
  if (!["https:", "http:"].includes(protocol) || username || password || port || pathname !== "/" || search || hash) return null;
  return hostname.length <= SITE_TEXT && /^([a-z\d]([a-z\d-]*[a-z\d])?\.)+[a-z][a-z\d-]*[a-z\d]$/.test(hostname) && !NEAR.includes(hostname.split(".").at(-1)) ? hostname : null;
}

const SKIPPED = ["script", "style", "textarea", "title", "template", "noscript", "xmp", "iframe", "noembed", "noframes"], GUEST = ["ugc", "nofollow", "sponsored"];
const NAMED = { amp: "&", commat: "@", period: ".", num: "#", colon: ":", sol: "/", lowbar: "_", hyphen: "-" };
const plain = (text) => text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi, (whole, ten, six, name) => {
  if (name) return NAMED[name.toLowerCase()] ?? whole;
  const at = ten ? Number(ten) : parseInt(six, 16);
  return at <= 0x10ffff ? String.fromCodePoint(at) : whole;
});
const isSpace = (c) => c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f";
function* tagsIn(html) {
  const low = html.replace(/[A-Z]+/g, (part) => part.toLowerCase()), end = html.length;
  for (let i = low.indexOf("<"); i >= 0; i = low.indexOf("<", i)) {
    if (low.startsWith("<!--", i)) { i = low.indexOf("-->", i + 2); if (i < 0) return; continue; }
    let at = i + 1;
    while (at < end && low[at] >= "a" && low[at] <= "z") at++;
    const tag = low.slice(i + 1, at), said = {};
    if (!tag) { i++; continue; }
    while (at < end && html[at] !== ">") {
      if (isSpace(html[at]) || html[at] === "/") { at++; continue; }
      let from = at++;
      while (at < end && !isSpace(html[at]) && !"=>/".includes(html[at])) at++;
      const name = low.slice(from, at);
      while (isSpace(html[at])) at++;
      let value = "";
      if (html[at] === "=") {
        at++;
        while (isSpace(html[at])) at++;
        const quote = html[at];
        if (quote === '"' || quote === "'") {
          from = at + 1;
          at = html.indexOf(quote, from);
          if (at < 0) return;
          value = html.slice(from, at++);
        } else {
          from = at;
          while (at < end && !isSpace(html[at]) && html[at] !== ">") at++;
          value = html.slice(from, at);
        }
      }
      if (!Object.hasOwn(said, name) && ["href", "rel", "name", "content"].includes(name)) said[name] = value;
    }
    if (at >= end) return;
    yield { tag, said };
    i = at + 1;
    if (SKIPPED.includes(tag)) { i = low.indexOf(`</${tag}`, i); if (i < 0) return; i += 2; }
  }
}
export function carries(html, code) {
  for (const { tag, said } of tagsIn(html)) {
    const text = tag === "meta" ? said.name?.toLowerCase() === "moonlight" && said.content : (tag === "a" || tag === "link") && !said.rel?.toLowerCase().split(/\s+/).some((one) => GUEST.includes(one)) && said.href;
    if (text && text.length < 1000 && readHandle(plain(text))?.code === code) return true;
  }
  return false;
}

class Trouble extends Error { constructor(state, to) { super(state); Object.assign(this, { state, to }); } }
export function siteChecker({ resolve = lookup, dial, ca, port = 443, within = WITHIN } = {}) {
  const farOnly = (host, options, done) => resolve(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error);
    if (!found.length || found.some(({ address, family }) => isNear(address, family))) return done(new Trouble("private"));
    const far = dial ? [{ address: dial, family: 4 }] : found;
    if (options.all) done(null, far); else done(null, far[0].address, far[0].family);
  });
  const ask = (host, path, signal) => new Promise((done, failed) => {
    const asked = request({ host, servername: host, port, path, ca, agent: false, lookup: farOnly, signal, maxHeaderSize: HEADERS_MAX, headers: { host, accept: "text/html", "accept-encoding": "identity", "user-agent": "Mozilla/5.0 (compatible; Moonlight)" } }, done);
    asked.on("error", failed);
    asked.end();
  });
  async function read(host, signal) {
    let path = "/";
    for (let hop = 0; ; hop++) {
      const reply = await ask(host, path, signal);
      try {
        if (reply.statusCode >= 300 && reply.statusCode < 400 && reply.headers.location) {
          const next = new URL(reply.headers.location, `https://${host}${path}`);
          if (next.protocol !== "https:" || next.hostname !== host || next.port || next.username) throw new Trouble("moved", next.protocol === "https:" ? tidySite(next.hostname) : null);
          if (hop === HOPS) throw new Trouble("away");
          path = next.pathname + next.search;
          continue;
        }
        if (reply.statusCode !== 200 || !/^text\/html\b/i.test(reply.headers["content-type"] ?? "") || !["", "identity"].includes(reply.headers["content-encoding"] ?? "")) throw new Trouble("away");
        if (Number(reply.headers["content-length"] ?? 0) > PAGE_MAX) throw new Trouble("large");
        const parts = [];
        let size = 0;
        for await (const part of reply) { size += part.length; if (size > PAGE_MAX) throw new Trouble("large"); parts.push(part); }
        return Buffer.concat(parts).toString("utf8");
      } finally { reply.destroy(); }
    }
  }
  return async function check(site, code) {
    if (tidySite(site) !== site) return { state: "away" };
    const stop = AbortSignal.timeout(within);
    try { return { state: carries(await read(site, stop), code) ? "both" : "silent" }; }
    catch (e) { return e instanceof Trouble ? { state: e.state, ...(e.to && { to: e.to }) } : { state: stop.aborted ? "slow" : "away" }; }
  };
}
