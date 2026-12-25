import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { newKeys } from "../src/seal.js";
import { joinHolepunch } from "../src/holepunch.js";
import { call, lineTo, ok, openPage, step, until } from "./help.mjs";

const FILE = "application/octet-stream", sum = (bytes) => createHash("sha256").update(bytes).digest("hex");
const box = (type, ...parts) => { const body = Buffer.concat(parts), head = Buffer.alloc(8); head.writeUInt32BE(body.length + 8); head.write(type, 4, "latin1"); return Buffer.concat([head, body]); };
const u32 = (...values) => { const bytes = Buffer.alloc(values.length * 4); values.forEach((value, i) => bytes.writeUInt32BE(value, i * 4)); return bytes; };
const known = (name) => ({ name, text: "", mayPhoto: true, shares: true, messages: [] });

function film(size, stray) {
  const picture = randomBytes(size), entry = box("avc1", Buffer.alloc(78), box("avcC", Buffer.from("made-up")));
  const made = (at) => Buffer.concat([box("ftyp", Buffer.from("isom0000isom")), box("moov", box("mvhd", Buffer.alloc(100)), box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", box("mdhd", Buffer.alloc(24)), box("hdlr", u32(0, 0), Buffer.from("vide"), Buffer.alloc(13)), box("minf", box("vmhd", Buffer.alloc(12)), box("stbl", box("stsd", u32(0, 1), entry), box("stts", u32(0, 1, 1, 1)), box("stsc", u32(0, 1, 1, 1, 1)), box("stsz", u32(0, size, 1)), box("stco", u32(0, 1, at))))))), box("mdat", picture, stray)]);
  const whole = made(0), at = whole.length - picture.length - stray.length;
  return { bytes: made(at), picture, at };
}

async function pair(t, base, limits = [{}, {}]) {
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-"))), [me, them] = [await newKeys(), await newKeys()];
  writeFileSync(join(folders[0], "data.json"), JSON.stringify({ ownerKey: randomUUID(), me, name: "Rowan", people: { [them.pub]: known("Mirren") } }));
  writeFileSync(join(folders[1], "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: them, name: "Mirren", people: { [me.pub]: known("Rowan") } }));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8960) + base + i, limits: limits[i] })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  await Promise.all(sites.map(openPage));
  const [a, b] = sites, A = () => a.view().people[0], B = () => b.view().people[0];
  await until(() => A().online && B().online, "Rowan and Mirren are connected", 270);
  const send = async (bytes, name, type = FILE, text = "") => { const { id } = await (await ok(a, "media", bytes, type)).json(); await ok(a, "message", { key: A().key, text, media: id, name }); return id; };
  const save = async (id) => { const { url } = await (await ok(b, "file-open", { key: B().key, id })).json(); return fetch(b.url + url); };
  const inbox = () => readdirSync(join(folders[1], "said")).flatMap((d) => readdirSync(join(folders[1], "said", d)));
  return { a, b, A, B, send, save, inbox, folders };
}

test("any file of any size is sent, and is fetched only when the other person asks for it", { timeout: 600_000 }, async (t) => {
  const { a, b, A, B, send, save, inbox, folders } = await pair(t, 0);
  const last = () => B().messages.at(-1), get = (m) => ok(b, "file-get", { key: B().key, id: m.id });

  const note = Buffer.from("made-up figures");
  const noteId = await send(note, "../../bud\u202eget: May.pdf", FILE, "The figures");
  await until(() => B().messages.length === 1, "a small PDF is announced");
  assert.deepEqual([last().text, last().media.name, last().media.size, last().media.have], ["The figures", "_.._bud get_ May.pdf", note.length, false], "with its text, its size and a name that can't leave a folder or hide its ending");
  const photo = randomBytes(5000), photoId = await send(photo, "a.jpg", "image/jpeg");
  await until(() => last().media.id === photoId && last().media.have, "a photo sent after it comes by itself");
  assert.deepEqual(inbox(), [photoId], "while the PDF waits to be asked for");
  assert.equal((await call(b, "file-open", { key: B().key, id: noteId })).status, 404, "and can't be saved yet");
  await get(B().messages[0]);
  await until(() => B().messages[0].media.have, "the PDF comes once Mirren asks");
  const saved = await save(noteId);
  assert.deepEqual([saved.status, await saved.text(), saved.headers.get("content-disposition"), saved.headers.get("content-type")], [200, "made-up figures", "attachment; filename*=UTF-8''_.._bud%20get_%20May.pdf", FILE], "and is saved under its name, never opened as a page");
  assert.equal((await fetch(`${b.url}/file/${"x".repeat(32)}`)).status, 404, "a link nobody made opens nothing");

  const large = randomBytes(120_000_000), began = Date.now(), largeId = await send(large, "holiday.zip");
  step(`120 MB taken from the page in ${Date.now() - began} ms`);
  await until(() => last().media.id === largeId, "a 120 MB file is announced");
  const big = last(), part = () => { const name = inbox().find((n) => n.endsWith(".part")); return name ? statSync(join(folders[1], "said", readdirSync(join(folders[1], "said"))[0], name)).size : 0; };
  const start = Date.now();
  await get(big);
  await until(() => part() > 30_000_000, "a quarter of it has come");
  assert.ok(b.view().getting[largeId] > 0, `the page is told how far it has got: ${b.view().getting[largeId]}%`);
  await ok(b, "hide", { on: true });
  await until(() => !A().online && !b.view().people[0].online, "Mirren goes offline in the middle");
  await new Promise((r) => setTimeout(r, 1000));
  const reached = part();
  assert.ok(reached > 30_000_000 && reached < large.length, `${reached} bytes are kept`);
  await ok(b, "hide", { on: false });
  await until(() => B().online && part() > reached, "it carries on when Mirren is back", 270);
  await until(() => last().media.have, "all of it comes", 270);
  step(`in ${((Date.now() - start) / 1000).toFixed(1)} s, with the break`);
  const got = Buffer.from(await (await save(largeId)).arrayBuffer());
  assert.equal(sum(got), sum(large), "and the saved file is the same, byte for byte");

  await send(large.subarray(0, 60_000_000), "again.zip");
  await until(() => last().media.name === "again.zip", "another is announced");
  await get(last());
  await until(() => part() > 4_000_000, "it starts");
  await ok(b, "file-stop", { key: B().key, id: last().id });
  await until(() => part() === 0, "cancelled, what had come is deleted");
  await get(last());
  await until(() => last().media.have, "and asked for again, it comes whole");
  assert.equal(sum(Buffer.from(await (await save(last().media.id)).arrayBuffer())), sum(large.subarray(0, 60_000_000)));

  await ok(a, "message-delete", { key: A().key, id: A().messages.at(-1).id, mine: true });
  await until(() => last().gone && inbox().length === 3, "deleting the message deletes the file from both computers");
  assert.equal(readdirSync(join(folders[0], "media")).length, 3);
});

test("a video of over 50 MB loses its hidden details, and only a message can carry it", { timeout: 300_000 }, async (t) => {
  const { a, b, A, B, send, save } = await pair(t, 2), place = Buffer.from("made-up dashcam record +51.4700"), { bytes, picture, at } = film(55_000_000, place);
  const id = await send(bytes, "drive.mp4", "video/mp4");
  await until(() => B().messages.length === 1, "it is announced");
  assert.deepEqual([B().messages[0].media.type, B().messages[0].media.have], ["video/mp4", false]);
  await ok(b, "file-get", { key: B().key, id: B().messages[0].id });
  await until(() => B().messages[0].media.have, "it comes when asked for");
  const got = Buffer.from(await (await save(id)).arrayBuffer());
  assert.equal(got.length, bytes.length);
  assert.ok(!got.includes("+51.4700"), "without the place it was recorded");
  assert.equal(sum(got.subarray(at, at + picture.length)), sum(picture), "and with its picture untouched");
  const second = await (await ok(a, "media", bytes, "video/mp4")).json();
  assert.equal((await call(a, "post-create", { text: "", media: [second.id] })).status, 400, "a post can't hold it");
  assert.equal((await call(a, "media", randomBytes(50_000_001), "image/jpeg")).status, 413, "and a photo keeps its limit");
  assert.equal((await call(a, "media", Buffer.alloc(0), FILE)).status, 400, "an empty file is refused");
});

test("a full disk, a full allowance and an older Moonlight each leave a file waiting", { timeout: 300_000 }, async (t) => {
  const { a, b, A, B, send } = await pair(t, 4, [{}, { keptMax: 8000 }]);
  await send(randomBytes(5000), "", "image/jpeg");
  await send(randomBytes(5000), "", "image/jpeg");
  await until(() => B().messages.length === 2 && B().messages[0].media.have && B().messages[1].media.press, "the photo over Mirren's allowance waits to be asked for");
  await ok(b, "file-get", { key: B().key, id: B().messages[1].id });
  await until(() => B().messages[1].media.have, "and comes when it is");

  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [rowan, mallory] = [await newKeys(), await newKeys()];
  let site, net, line;
  t.after(async () => { await line?.stop(); await Promise.all([site?.stop(), net?.stop()]); rmSync(folder, { recursive: true, force: true }); });
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: rowan, name: "Rowan", people: { [mallory.pub]: known("Mallory") } }));
  site = await startSite({ folder, port: Number(process.env.PORT ?? 8960) + 6, limits: { spare: 1e18 } });
  net = await joinHolepunch();
  const heard = [];
  line = await lineTo(net, mallory, rowan.pub, (sent) => { heard.push(sent); return [{ ok: !["file", "said"].includes(sent.ask) }]; });
  await openPage(site);
  const M = () => site.view().people[0];
  await until(() => M().online && line.open(), "an older copy is connected to Rowan", 270);
  assert.equal((await call(site, "media", Buffer.from("x"), FILE)).status, 507, "with no space left, a file isn't taken from the page");
  const media = { id: randomUUID(), type: FILE, size: 9e15, name: "huge.bin" };
  assert.equal((await line.ask({ ask: "file", text: "", media })).ok, true);
  assert.equal(M().messages[0].media.size, 9e15);
  await ok(site, "file-get", { key: M().key, id: M().messages[0].id });
  await until(() => M().messages[0].media.trouble === "Not enough space", "nor from the other person");
  assert.ok(!heard.some((sent) => sent.ask === "said"), "and none of it is asked for");
  for (const bad of [{ ...media, id: "../x" }, { ...media, id: randomUUID(), size: -1 }, { ...media, id: randomUUID(), size: 1.5 }, { ...media, id: randomUUID(), type: "text/html" }]) assert.equal((await line.ask({ ask: "file", text: "", media: bad })).ok, false);
  await site.stop();
  const stored = JSON.parse(readFileSync(join(folder, "data.json"))), held = randomUUID();
  writeFileSync(join(folder, "media", held), "a file");
  stored.people[mallory.pub].messages.push({ mine: true, id: randomUUID(), text: "", at: Date.now(), waiting: true, tried: false, media: { id: held, type: FILE, size: 6, name: "a.txt" } }, { mine: true, id: randomUUID(), text: "After it", at: Date.now(), waiting: true, tried: false });
  writeFileSync(join(folder, "data.json"), JSON.stringify(stored));
  site = await startSite({ folder, port: Number(process.env.PORT ?? 8960) + 6 });
  await openPage(site);
  await until(() => M().messages.length === 3 && !M().messages[2].waiting, "a message written after the file still arrives", 270);
  assert.deepEqual([M().messages[1].waiting, M().messages[1].old], [true, true], "while the file waits for the older copy to update");
});
