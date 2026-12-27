import { createHash, randomBytes, scrypt } from "node:crypto";
import { closeSync, createReadStream, createWriteStream, existsSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { b64, opening, sealing } from "./seal.js";

const MARK = Buffer.from("MOONLIGHT SHOP 1"), SALT = 16, HEAD = MARK.length + SALT, LIST_MOST = 500_000_000, COST = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const slowHash = promisify(scrypt), two = (n) => String(n).padStart(2, "0");
const dayOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
function freePath(downloads, name) {
  const base = downloads ?? [join(homedir(), "Downloads"), homedir()].find((folder) => existsSync(folder)), ends = extname(name);
  let path = join(base, name);
  for (let n = 2; existsSync(path); n++) path = join(base, `${name.slice(0, -ends.length)} ${n}${ends}`);
  return path;
}

const cell = (value) => { const text = String(value ?? ""); return `"${(/^[\s]*[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`; };
export function csvOf(rows, nameOf) {
  const lines = rows.filter((row) => row.side === "sold").sort((a, b) => a.at - b.at).map((row) => {
    const order = JSON.parse(row.body), at = row.address ? JSON.parse(row.address) : {};
    return [row.id.replace(/-/g, "").slice(0, 6).toUpperCase(), dayOf(row.at), row.state, order.items.map((line) => `${line.count} x ${line.name}`).join("; "), ((order.delivery?.amount ?? 0) / 100).toFixed(2), (order.total / 100).toFixed(2), String(order.currency).toUpperCase(), at.name ?? (row.who ? nameOf(row.who) : ""), at.email, at.line1, at.line2, at.city, at.region, at.postcode, at.country ?? order.country, order.track, row.sent ? dayOf(row.sent) : ""];
  });
  return [["Order", "Date", "State", "Items", "Delivery", "Total", "Currency", "Name", "Email", "Address", "Address 2", "City", "Region", "Postcode", "Country", "Tracking", "Sent"], ...lines].map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
}
export function saveCsv(rows, { downloads, nameOf }) {
  const path = freePath(downloads, "Moonlight orders.csv");
  writeFileSync(path, `\ufeff${csvOf(rows, nameOf)}`, { mode: 0o600 });
  return path;
}

const keyFor = async (passphrase, salt) => b64(await slowHash(passphrase.normalize("NFKC"), salt, 32, COST));
export async function writeBackup({ passphrase, downloads, mediaDir, rows, shop }) {
  const path = freePath(downloads, `Moonlight shop ${dayOf(Date.now())}.moonbackup`), salt = randomBytes(SALT), key = await keyFor(passphrase, salt);
  const files = rows.product.flatMap((row) => JSON.parse(row.body).media).filter((m) => existsSync(join(mediaDir, m.id))).map((m) => ({ id: m.id, size: statSync(join(mediaDir, m.id)).size, sum: createHash("sha256").update(readFileSync(join(mediaDir, m.id))).digest("hex") }));
  const list = Buffer.from(JSON.stringify({ rows, shop, files })), size = Buffer.alloc(4);
  size.writeUInt32BE(list.length);
  async function* parts() { yield size; yield list; for (const file of files) yield* createReadStream(join(mediaDir, file.id)); }
  try {
    writeFileSync(path, Buffer.concat([MARK, salt]), { mode: 0o600, flag: "wx" });
    await pipeline(parts, sealing(key), createWriteStream(path, { flags: "a" }));
  } catch (e) { rmSync(path, { force: true }); throw e; }
  return path;
}
export async function readBackup({ from, passphrase, folder, mediaDir, refuse }) {
  const head = Buffer.alloc(HEAD), whole = openSync(from, "r"), open = join(folder, "restoring"), total = statSync(from).size;
  try { readSync(whole, head, 0, HEAD, 0); } finally { closeSync(whole); }
  if (!head.subarray(0, MARK.length).equals(MARK) || total < HEAD + 32) refuse(400, "That isn't a Moonlight backup");
  const key = await keyFor(passphrase, head.subarray(MARK.length));
  try {
    try { await pipeline(createReadStream(from, { start: HEAD }), opening(key, total - HEAD), createWriteStream(open, { mode: 0o600 })); } catch (e) { if (e.code === "ENOSPC") throw e; refuse(400, "Wrong passphrase, or the file is damaged"); }
    const file = openSync(open, "r"), size = Buffer.alloc(4);
    try {
      readSync(file, size, 0, 4, 0);
      if (size.readUInt32BE(0) > LIST_MOST) refuse(400, "That isn't a Moonlight backup");
      const list = Buffer.alloc(size.readUInt32BE(0));
      readSync(file, list, 0, list.length, 4);
      const { rows, shop, files } = JSON.parse(list);
      let at = 4 + list.length;
      for (const one of files) {
        if (!/^[0-9a-f-]{36}$/.test(one.id)) refuse(400, "That isn't a Moonlight backup");
        if (!existsSync(join(mediaDir, one.id))) {
          const part = join(mediaDir, `${one.id}.part`);
          await pipeline(createReadStream(open, { start: at, end: at + one.size - 1 }), createWriteStream(part, { mode: 0o600 }));
          renameSync(part, join(mediaDir, one.id));
        }
        at += one.size;
      }
      return { rows, shop };
    } finally { closeSync(file); }
  } finally { rmSync(open, { force: true }); }
}
