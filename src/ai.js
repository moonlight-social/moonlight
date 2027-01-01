import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, closeSync, constants, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { TOOLS } from "./ai-tools.js";
import { onlyHere, plan, takesFile } from "./ai-ask.js";
import { clock, lensOn, stop, Trouble } from "./ai-read.js";

const LASTS = 3_600_000, WAITING_MOST = 20, KEPT = 50, SHOWN_FOR = 120_000, WAIT_MOST = 45, PICTURE_SHOWN = 700_000, ALONE_MOST = 50_000_000, PAGE_WITHIN = 8000, OUT_MOST = 1000;
const SCRIPT = join(import.meta.dirname, "ai-mcp.mjs"), HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\u{e0000}-\u{e007f}]/gu, OPEN_ENDED = /\.(jpe?g|png|webp|gif|hei[cf]|tiff?|dng|avif|mp4|m4v|mov|webm|avi|mkv)$/i;
const digest = (text) => createHash("sha256").update(String(text)).digest(), bare = (text) => text.replaceAll("\r\n", "\n").replace(HIDDEN, "");
const isKind = { string: (value) => typeof value === "string", number: (value) => typeof value === "number" && Number.isFinite(value), integer: Number.isSafeInteger, boolean: (value) => typeof value === "boolean", array: Array.isArray };

export function checked(schema, args) {
  if (args === null || typeof args !== "object" || Array.isArray(args)) stop("Give the tool an object");
  const given = {};
  for (const name of schema.required) if (args[name] === undefined || args[name] === null) stop(`Give \`${name}\``);
  for (const [name, value] of Object.entries(args)) {
    const rule = Object.hasOwn(schema.properties, name) ? schema.properties[name] : stop(`This tool has no \`${name}\``);
    if (value === null || value === undefined) continue;
    if (![rule.type].flat().some((kind) => isKind[kind](value))) stop(`\`${name}\` should be ${[rule.type].flat().join(" or ")}`);
    if (rule.enum && !rule.enum.includes(value)) stop(`\`${name}\` should be one of: ${rule.enum.filter(Boolean).join(", ")}`);
    if ((rule.minimum !== undefined && value < rule.minimum) || (rule.maximum !== undefined && value > rule.maximum)) stop(`\`${name}\` should be from ${rule.minimum} to ${rule.maximum}`);
    if (rule.items && (value.length > rule.maxItems || (rule.items.type === "string" && !value.every((one) => typeof one === "string")))) stop(`\`${name}\` holds up to ${rule.maxItems} ${rule.items.type === "string" ? "names" : "of these"}`);
    given[name] = Array.isArray(value) ? value.map((one) => (rule.items.type === "object" ? checked(rule.items, one) : bare(one))) : typeof value === "string" && !["file", "photo", "background"].includes(name) ? bare(value) : value;
  }
  return given;
}

function typeOf(path, name) {
  const head = Buffer.alloc(16), file = openSync(path, "r"), ends = extname(name).toLowerCase();
  try { readSync(file, head, 0, 16, 0); } finally { closeSync(file); }
  if (head.readUIntBE(0, 3) === 0xffd8ff) return "image/jpeg";
  if (head.readUInt32BE(0) === 0x89504e47) return "image/png";
  if (head.toString("latin1", 0, 4) === "RIFF" && head.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (head.toString("latin1", 4, 8) === "ftyp" && [".mp4", ".m4v"].includes(ends)) return "video/mp4";
  return head.readUInt32BE(0) === 0x1a45dfa3 && ends === ".webm" ? "video/webm" : "application/octet-stream";
}

function markCarried(path) {
  if (process.platform === "darwin") execFileSync("/usr/bin/xattr", ["-w", "com.apple.quarantine", `0081;${Math.floor(Date.now() / 1000).toString(16)};Moonlight;`, path], { stdio: "ignore" });
  if (process.platform === "win32") writeFileSync(`${path}:Zone.Identifier`, "[ZoneTransfer]\r\nZoneId=3\r\n");
}

export const nodeNow = () => (process.env.PATH ?? "").split(delimiter).filter(isAbsolute).map((folder) => join(folder, process.platform === "win32" ? "node.exe" : "node")).find((path) => { try { return realpathSync(path) === realpathSync(process.execPath); } catch { return false; } }) ?? process.execPath;

export function startAi({ folder, home = folder, port, data, limits = {}, save, show, look, run, adopt, followers, bytesOf, hasRoom, tidyName, downloads, shop, refuse }) {
  const kept = { on: false, free: false, out: [], ...data.ai }, asked = new Map(), waiters = new Set(), staged = join(folder, "asked"), file = join(folder, "ai.json"), lasts = limits.approvalLasts ?? LASTS;
  kept.salt ??= randomBytes(16).toString("base64url");
  data.ai = kept;
  let key = null;
  rmSync(staged, { recursive: true, force: true });

  function open() {
    key = randomBytes(32).toString("base64url");
    writeFileSync(`${file}.new`, JSON.stringify({ port, key }), { mode: 0o600 });
    renameSync(`${file}.new`, file);
  }
  function shut() {
    key = null;
    rmSync(file, { force: true });
    for (const one of asked.values()) clearTimeout(one.timer);
    asked.clear();
    rmSync(staged, { recursive: true, force: true });
    stir();
  }
  const stir = () => { for (const wake of waiters) wake(); waiters.clear(); };
  const lens = (v = look()) => lensOn({ v, data, shop, salt: kept.salt, out: kept.out });
  const waiting = () => [...asked.values()].filter((one) => one.state === "waiting");
  const dropFile = (one) => { if (one.file) rmSync(dirname(one.file.path), { recursive: true, force: true }); };
  function end(one, state, more = {}) {
    clearTimeout(one.timer);
    Object.assign(one, { state, ended: Date.now(), ...more });
    if (state !== "running") dropFile(one);
    for (const old of [...asked.values()].filter((x) => x.ended).slice(0, -KEPT)) asked.delete(old.id);
    stir();
  }

  const isSame = (a, b) => a.dev === b.dev && a.ino === b.ino;
  function isOurs(path, about) {
    const top = statSync(home, { bigint: true }), self = statSync(path, { bigint: true });
    for (let at = dirname(path); ; at = dirname(at)) { if (isSame(statSync(at, { bigint: true }), top)) return true; if (at === dirname(at)) break; }
    return about.nlink > 1 && readdirSync(home, { recursive: true }).some((name) => { try { return isSame(statSync(join(home, name), { bigint: true }), self); } catch { return false; } });
  }
  function stage(given, id, asIs) {
    if (typeof given !== "string" || !given.trim()) stop("Give the full path of a file on this computer");
    const at = given.startsWith("~/") ? join(homedir(), given.slice(2)) : given;
    if (!isAbsolute(at)) stop("Give the file's full path");
    let from, about;
    try { from = realpathSync(at); about = statSync(from); } catch { stop("There's no such file, or Moonlight can't read it"); }
    if (isOurs(from, about)) stop("Moonlight's own files can't be sent");
    if (!about.isFile()) stop("That isn't a file");
    if (!about.size) stop("That file is empty");
    if (!hasRoom(about.size)) stop("Not enough space");
    const path = join(staged, id, "file"), name = tidyName(basename(from));
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    try { copyFileSync(from, path, constants.COPYFILE_FICLONE); chmodSync(path, 0o600); } catch { rmSync(dirname(path), { recursive: true, force: true }); stop("Moonlight can't read that file"); }
    const { size } = statSync(path), type = size < 16 ? "application/octet-stream" : typeOf(path, name), small = size <= ALONE_MOST, alone = type !== "application/octet-stream" && (small || !asIs);
    return { path, name, folder: bare(dirname(from)), size, type: alone ? type : "application/octet-stream", alone, picture: alone && type.startsWith("image/"), video: alone && small && type.startsWith("video/"), details: !alone && OPEN_ENDED.test(name) };
  }

  const same = (one, now) => JSON.stringify([one.made.card, one.made.steps, one.made.held]) === JSON.stringify([now.card, now.steps, now.held]);
  function stands(one, now) {
    try { return same(one, plan(one.tool, one.args, now, one.file)); } catch { return false; }
  }
  function review(now = lens()) {
    for (const one of waiting()) if (!stands(one, now)) end(one, "changed", { why: "Something it was about changed, so it was stopped" });
  }
  const told = (one) => ({ id: one.id, state: one.state, what: [one.made.card.title, one.made.card.to?.name, one.made.card.to?.username, ...one.made.card.rows.filter(([label]) => !["People", "Warning"].includes(label)).map(([label, value]) => `${label}: ${value}`)].filter(Boolean).join(". "), ...(one.result && { result: one.result }), ...(one.why && { why: one.why }), ...(one.state === "waiting" && { until: clock(one.until), where: "Waiting for the person on Moonlight's own page" }) });

  const RESULTS = { url: "stripe_link", paid: "already_paid", running: "already_subscribed", folder: "saved_in" };
  async function carryOut(one, given = {}) {
    let media = null;
    const results = {};
    for (const { action, body } of one.made.steps) {
      if (action === "save-file") { results.saved_in = keepFile(body); continue; }
      if (body === "$picture") { await run(action, given.picture, "image/jpeg"); continue; }
      const ask = structuredClone(body), fill = () => (media ??= one.file.picture ? given.media : adopt(one.file));
      if (ask.media === "$file") ask.media = fill();
      if (Array.isArray(ask.media)) ask.media = ask.media.map((one) => (one === "$file" ? fill() : one));
      if (given.preview && action === "post-create" && ask.price) ask.preview = given.preview;
      const { type, bytes } = await run(action, Buffer.from(JSON.stringify(ask)));
      const answer = type === "application/json" ? JSON.parse(bytes) : {};
      if (answer.looks === "taken") stop("That username looks taken, so nothing was registered");
      for (const [name, value] of Object.entries(answer)) if (Object.hasOwn(RESULTS, name)) results[RESULTS[name]] = value;
    }
    return Object.keys(results).length ? results : { done: true };
  }
  function keepFile({ at, name, type }) {
    const base = downloads ?? [join(homedir(), "Downloads"), homedir()].find((one) => existsSync(one)), called = tidyName(name ?? `Moonlight ${type.startsWith("video/") ? "video" : "photo"}.${{ "image/jpeg": "jpg", "video/quicktime": "mov" }[type] ?? type.split("/")[1]}`), ends = extname(called);
    let path = join(base, called);
    for (let n = 2; existsSync(path); n++) path = join(base, `${basename(called, ends)} ${n}${ends}`);
    const { from, bytes } = bytesOf(at);
    if (from) copyFileSync(from, path, constants.COPYFILE_EXCL); else writeFileSync(path, bytes, { flag: "wx" });
    try { markCarried(path); } catch { rmSync(path, { force: true }); stop("Moonlight couldn't mark that file as downloaded. Save it from the page instead"); }
    return path;
  }

  async function ask(tool, args) {
    const again = waiting().find((one) => one.tool === tool && JSON.stringify(one.args) === JSON.stringify(args));
    if (again) return told(again);
    if (waiting().length >= WAITING_MOST) stop("Twenty requests are already waiting for the person");
    const id = `a_${randomBytes(6).toString("hex")}`, given = takesFile(tool, args), staging = given === undefined ? null : stage(given, id, tool === "send_message" && args.view_once !== true);
    let made;
    try { made = plan(tool, args, lens(), staging); } catch (e) { if (staging) dropFile({ file: staging }); throw e; }
    const one = { id, tool, args, made, file: staging, state: "waiting", at: Date.now(), until: Date.now() + lasts };
    if (kept.free && made.free) return { state: "done", what: told(one).what, result: await carryOut(one) };
    one.timer = setTimeout(() => { if (one.state === "waiting") { end(one, "expired", { why: "Nobody answered in time" }); show(); } }, lasts);
    one.timer.unref();
    asked.set(id, one);
    show();
    return told(one);
  }

  const requestOf = (id) => asked.get(id) ?? stop("No such request. Moonlight forgets them when it restarts");
  function withdraw({ id }) {
    review();
    const one = requestOf(id);
    if (one.state !== "waiting") stop(`That request is already ${one.state}`);
    end(one, "withdrawn");
    show();
    return told(one);
  }
  async function approvals({ id, wait_seconds: wait = 0 }) {
    review();
    if (!id) return { requests: [...asked.values()].reverse().slice(0, 20).map(told) };
    const one = requestOf(id);
    for (const until = Date.now() + Math.min(wait, WAIT_MOST) * 1000; ["waiting", "running"].includes(one.state) && Date.now() < until;) await new Promise((wake) => { const timer = setTimeout(() => { waiters.delete(done); wake(); }, until - Date.now()), done = () => { clearTimeout(timer); wake(); }; waiters.add(done); });
    review();
    return told(one);
  }

  async function theirPage(x) {
    if (x.kind !== "contact" || !x.one.online || !x.one.shares) return null;
    const late = Promise.withResolvers(), timer = setTimeout(late.resolve, PAGE_WITHIN, null);
    try { return await Promise.race([run("their-page", Buffer.from(JSON.stringify({ key: x.key }))).then(({ bytes }) => JSON.parse(bytes)), late.promise]); } catch { return null; } finally { clearTimeout(timer); }
  }
  const direct = {
    catch_up: (args) => lens().catchUp(args, waiting().length),
    read_conversation: (args) => lens().conversation(args),
    search: (args) => lens().search(args),
    read_posts: (args) => lens().posts(args),
    read_shop: (args) => lens().shop(args),
    referrals: (args) => lens().referrals(args),
    my_moonlight: () => ({ ...lens().mine(), ai_access: { messages_and_posts_without_asking: kept.free } }),
    approvals,
    withdraw_request: withdraw,
    async people(args) {
      if (!args.person) return lens().people(args, followers);
      const now = lens(), x = now.find(args.person, ["contact", "following", "follower", "page", "request", "found", "blocked"]), code = args.security_code && ["contact", "following", "follower"].includes(x.kind) ? JSON.parse((await run("security-code", Buffer.from(JSON.stringify({ key: x.key })))).bytes).code : null;
      return now.person(x, await theirPage(x), code);
    },
    open_file(args) {
      const m = lens().file(args);
      if (args.save || !m.have) return ask("open_file", args);
      if (!m.type.startsWith("image/") || m.size > PICTURE_SHOWN) return { file: m.name ?? m.type, from: m.from, size_bytes: m.size, next: "Only small photos show here. Use `save` to put it in Downloads" };
      const { from, bytes } = bytesOf(m.at);
      return { picture: { data: (bytes ?? readFileSync(from)).toString("base64"), type: m.type }, from: m.from };
    },
  };
  async function answer({ tool, arguments: args = {} }) {
    const known = TOOLS.find((one) => one.name === tool);
    try {
      if (!known) stop("No such tool");
      const given = checked(known.inputSchema, args);
      return { ok: true, value: await (Object.hasOwn(direct, tool) ? direct[tool](given) : ask(tool, given)) };
    } catch (e) {
      if (e instanceof Trouble || e.status) return { ok: false, error: e.message };
      return { ok: false, error: "That didn't work" };
    }
  }

  async function settle(action, given, phone) {
    if (action === "ai-approve" || action === "ai-decline") {
      const one = asked.get(given.id);
      if (!one || one.state !== "waiting") refuse(409, "That request has ended");
      if (action === "ai-decline") { end(one, "declined"); show(); return { ok: true }; }
      if (phone && one.made.steps.some((x) => onlyHere(x.action))) refuse(403, "Do this on your computer");
      if (!stands(one, lens())) { end(one, "changed", { why: "Something it was about changed, so it was stopped" }); show(); refuse(409, "Changed since it was asked"); }
      const wants = one.made.steps.some((x) => x.body === "$picture"), picture = wants ? Buffer.from(String(given.picture ?? ""), "base64") : null;
      if (wants ? !picture.length : one.file?.picture && typeof given.media !== "string") refuse(400, "That photo can't be opened");
      end(one, "running");
      try { end(one, "approved", { result: await carryOut(one, { ...given, picture }) }); }
      catch (e) { const why = e.status || e instanceof Trouble ? e.message : "That didn't work"; end(one, "failed", { why }); show(); refuse(e.status ?? 400, why); }
      show();
      return { ok: true, ...(one.result.stripe_link && { url: one.result.stripe_link }), ...(one.result.saved_in && { folder: one.result.saved_in }) };
    }
    if (action === "ai-dismiss") { const one = asked.get(given.id); if (one?.ended) one.dismissed = true; show(); return { ok: true }; }
    if (phone) refuse(403, "Do this on your computer");
    if (action === "ai-switch") {
      if (given.on === true && !key) open(); else if (given.on !== true) shut();
      kept.on = given.on === true;
      if (!kept.on) kept.free = false;
    } else if (action === "ai-free") kept.free = kept.on && given.on === true;
    else if (action === "ai-leave-out") {
      if (![...Object.keys(data.people), ...Object.keys(data.groups), ...Object.keys(data.joined), ...Object.keys(data.sites ?? {}), ...kept.out].includes(given.key)) refuse(404, "No such person");
      kept.out = given.on === true ? [...new Set([...kept.out, given.key])].slice(-OUT_MOST) : kept.out.filter((one) => one !== given.key);
    } else refuse(404, "No such action");
    save();
    show();
    return { ok: true };
  }

  const slug = () => data.name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || basename(folder), called = () => (home === folder ? "moonlight" : `moonlight-${slug()}`);
  return {
    waiting: () => waiting().map((one) => ({ id: one.id, title: one.made.card.title })),
    start() { if (kept.on) open(); },
    holds: (given) => key !== null && timingSafeEqual(digest(given), digest(key)),
    answer, settle,
    fileFor(id) { const one = asked.get(id); return one?.state === "waiting" && one.file ? { type: one.file.type, bytes: readFileSync(one.file.path) } : refuse(404, "No such file"); },
    view(v) {
      if (!kept.on) return { on: false };
      const quote = (text) => `"${text}"`;
      review(lens(v));
      return {
        on: true, free: kept.free, out: kept.out,
        lines: { code: `claude mcp add --scope user ${called()} -- ${[nodeNow(), SCRIPT, resolve(folder)].map(quote).join(" ")}`, app: JSON.stringify({ mcpServers: { [called()]: { command: nodeNow(), args: [SCRIPT, resolve(folder)] } } }) },
        requests: [...asked.values()].filter((one) => !one.dismissed && (["waiting", "running"].includes(one.state) || (["changed", "expired", "failed", "approved", "declined"].includes(one.state) && Date.now() - one.ended < SHOWN_FOR))).map((one) => ({ id: one.id, state: one.state, why: one.why, at: one.at, card: one.made.card, here: one.made.steps.some((x) => onlyHere(x.action)), picture: one.made.steps.some((x) => x.body === "$picture"), url: one.result?.stripe_link, folder: one.result?.saved_in, ...(one.file && { file: { name: one.file.name, folder: one.file.folder, size: one.file.size, type: one.file.type, picture: one.file.picture, video: one.file.video, details: one.file.details } }) })),
      };
    },
    close() { shut(); },
  };
}
