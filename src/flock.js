import { randomInt } from "node:crypto";
import { join } from "node:path";
import { followedFeeds, isClaimed, ownFeeds } from "./feed.js";
import { addOnline, dealPlaces, followerBook } from "./followers.js";
import { pairOfKeys } from "./holepunch.js";
import { onBattery } from "./power.js";
import { b64, derive, newFileKey, shared, unb64, unseal } from "./seal.js";

const VISITS_MAX = 100, VISITS_WAIT = 400, VISIT_EVERY = 30_000, VISITS_A_SECOND = 10, VISIT_SLOWEST = 3_600_000, VISIT_LONGEST = 5 * 60_000, VISIT_QUIET = 1_500, VISIT_IDLE = 15_000, VISIT_AGAIN = 3_000;
const PROVE_WITHIN = 10_000, WELCOME_WITHIN = 60_000, TURN = 10 * 60_000, MINUTE = 60_000, WRITE_AFTER = 300, DEAL_AFTER = 500, PAYING = 5_000, PAYING_FOR = 15 * 60_000, SPENT_SAVE = 10_000, FEEDS_MAX = 5, NAMED = 5;
export const PLACES = { least: 10, most: 500, first: 50 }, UPLOAD = { least: 0.1, most: 1000, first: 2 }, DISK = { least: 0.1, most: 1000, first: 5 }, KEPT = { least: 0.1, most: 1000, first: 5 }, GB = 1_000_000_000;
const isHex = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const isPub = (value) => typeof value === "string" && value.length === 43 && b64(unb64(value)) === value;
const isPostId = (value) => typeof value === "string" && value.length <= 64;
const today = () => new Date().toDateString();

export function firstFrame(socket, within) {
  return new Promise((done) => {
    const timer = setTimeout(() => socket.destroy(), within);
    const end = (frame) => { clearTimeout(timer); socket.removeListener("data", take); socket.removeListener("close", gone); done(frame); };
    const take = (frame) => { socket.pause(); end(frame); }, gone = () => end(null);
    socket.on("data", take);
    socket.on("close", gone);
  });
}

export async function startFlock({ folder, data, limits, save, show, site }) {
  const { visitEvery = VISIT_EVERY, visitsMax = VISITS_MAX, turn = TURN, battery = onBattery } = limits;
  data.feeds ??= {};
  data.watched ??= {};
  data.passed ??= { day: today(), bytes: 0 };
  data.sharing = { places: PLACES.first, upload: UPLOAD.first, disk: DISK.first, kept: KEPT.first, ...data.sharing };
  const book = followerBook(join(folder, "followers.json")), old = new Set(), lately = new Map(), served = new Map(), linked = new Set();
  const secret = unb64(data.me.secret), door = pairOfKeys(await derive(secret, "visits")), sender = pairOfKeys(await derive(secret, "feed")), myVisits = b64(door.publicKey);
  const visitorPair = async (key) => pairOfKeys(await derive(await shared(data.me, key), "visitor"));
  const inGroup = (key) => Object.values(data.groups).some((g) => g.members.includes(key)) || Object.values(data.joined).some((g) => g.host === key);
  const matters = (key, person) => Boolean(person.messages.length || person.note || person.checked || person.talk || person.fading?.after || person.wants || person.back || person.shut || person.asks || person.agreed || person.refused || inGroup(key));

  for (const [key, person] of Object.entries(data.people)) {
    if (person.following) continue;
    if (!person.follower) { if (book.has(key)) book.drop(key); continue; }
    if (!book.has(key)) book.add(key, { name: person.name, at: Date.now(), old: true, ...(person.mayPhoto === false && { withheld: true }) });
    delete person.talk;
    if (!matters(key, person)) delete data.people[key];
  }
  for (const [key, one] of book.entries()) if (one.old) old.add(key);

  const own = ownFeeds({ folder: join(folder, "feed"), who: data.me.pub, held: data.feeds, save });
  let onPower = false, spentTimer = null;
  const uploaded = () => (data.passed.day === today() ? data.passed.bytes : 0);
  const mayPass = () => !onPower && !data.hidden && uploaded() < data.sharing.upload * GB;
  const followed = followedFeeds({
    folder: join(folder, "followed"), mayPass, diskMax: () => data.sharing.disk * GB, changed: (key) => site.fetchPosts(key),
    spent(bytes) {
      const could = mayPass();
      data.passed = { day: today(), bytes: uploaded() + bytes };
      spentTimer ??= setTimeout(() => { spentTimer = null; save(); }, SPENT_SAVE).unref();
      if (could && !mayPass()) { followed.settle(); show(); }
    },
  });
  for (const [key, person] of Object.entries(data.people)) if (person.following && person.feeds?.length) await followed.set(key, person.feeds.filter((feed) => isClaimed(key, feed)), { helps: person.helps === true });

  const every = () => Math.min(VISIT_SLOWEST, Math.max(visitEvery, (book.size() / VISITS_A_SECOND) * 1000)), stale = () => 2.5 * every();
  let session = null, entrance = null, minute = null, turns = null, dealing = null, writing = null, watchedAt = 0;
  const visiting = new Map(), timers = new Map(), reached = new Set(), misses = new Map(), visits = new Map();

  function hold(key) {
    const one = book.get(key);
    if (data.people[key] || !one) return data.people[key];
    return (data.people[key] = { name: one.name ?? "", text: "", mayPhoto: !one.withheld, messages: [], follower: true });
  }
  function moved(key) {
    const one = book.get(key);
    if (!one?.old) return;
    delete one.old;
    old.delete(key); linked.delete(key);
    book.saveLater();
    dealSoon();
  }
  function letGo(key) {
    const person = data.people[key];
    if (person?.follower && !site.isHere(key) && !matters(key, person)) delete data.people[key];
  }

  function seenNow(key) {
    const now = Date.now(), one = lately.get(key) ?? {};
    if (one.at && now - one.at < stale()) book.online(key, now - one.at, now);
    one.at = now;
    lately.set(key, one);
    return one;
  }
  function deal() {
    clearTimeout(dealing);
    dealing = null;
    if (!session?.net) return;
    const now = Date.now(), waiting = [...old].sort((a, b) => (served.get(a) ?? 0) - (served.get(b) ?? 0)), visitors = new Map([...lately].filter(([key, one]) => one.peer && book.has(key) && !book.get(key).withheld));
    const { direct, old: turnsNow } = dealPlaces({ most: data.sharing.places, turn, supporters: book.supporters(data.watched, now), visitors, old: waiting, now });
    for (const [key, one] of visitors) {
      if (direct.has(key) && !one.since) { one.since = now; if (site.isHere(key)) site.callSite(key, { ask: "place", peer: sender.publicKey.toString("hex"), direct: true }).catch(() => {}); }
      else if (!direct.has(key) && one.since) { one.since = 0; one.ended = now; }
    }
    own.place(new Set([...direct].map((key) => visitors.get(key).peer)));
    for (const key of [...linked]) if (!turnsNow.has(key)) { linked.delete(key); site.dropLink(key); }
    for (const key of turnsNow) if (!linked.has(key)) { linked.add(key); served.set(key, now); site.linkTo(session, key); }
  }
  const dealSoon = () => { dealing ??= setTimeout(deal, DEAL_AFTER).unref(); };

  function contents({ posts, stories, shares = () => [], shop }) {
    const notes = new Map(), files = new Map();
    for (const post of posts()) {
      const whole = site.whole(post, "");
      if (post.price && !post.key) { post.key = newFileKey(); save(); }
      notes.set(`/posts/${post.id}.json`, post.price ? { open: site.shown(post, ""), key: post.key, secret: whole } : { open: whole });
      for (const m of post.media) files.set(`/media/${m.id}`, { from: site.mediaFile(m.id), key: post.price && post.key });
    }
    for (const story of stories()) {
      notes.set(`/stories/${story.id}.json`, { open: story });
      for (const m of story.media) files.set(`/media/${m.id}`, { from: site.mediaFile(m.id) });
    }
    notes.set("/about.json", { open: site.aboutMe() });
    const sells = shop?.();
    if (sells?.products.length) {
      notes.set("/shop.json", { open: { at: 0, shop: sells } });
      for (const m of sells.products.flatMap((product) => product.media)) files.set(`/media/${m.id}`, { from: site.mediaFile(m.id) });
    }
    for (const { name, note, files: carried } of shares()) {
      notes.set(`/shares/${name}.json`, { open: note });
      for (const { id, from } of carried) files.set(`/media/${id}`, { from });
    }
    return { notes, files };
  }
  async function writeNow() {
    clearTimeout(writing);
    writing = null;
    for (const [name, feed] of Object.entries(site.feeds)) if (own.has(name)) await own.write(name, contents(feed)).catch((e) => { if (e.code !== "ENOENT") site.trouble(e); });
  }
  const write = () => { if (Object.keys(data.feeds).length) writing ??= setTimeout(writeNow, WRITE_AFTER); };
  async function renew(names) {
    for (const name of names) await own.renew(name).catch(site.trouble);
    await writeNow();
  }

  function mine(key) {
    const likes = {}, comments = [];
    for (const post of data.posts) {
      if (post.likes?.[key]) likes[post.id] = post.likes[key];
      for (const c of post.comments ?? []) { if (c.by === key) comments.push(c.id); if (c.likes?.[key]) likes[c.id] = c.likes[key]; }
    }
    return { likes, comments };
  }
  async function check(key) {
    for (const name of Object.keys(site.feeds).filter((one) => !site.feeds[one].given)) {
      if (!book.get(key)?.helps || !own.has(name) || !site.feeds[name].reads(key)) continue;
      const pick = await own.pick(name);
      if (!pick) continue;
      const { bytes } = await site.callSite(key, { ask: "block", feed: name, index: pick.index }), before = book.counts(key);
      if (!book.has(key)) return;
      book.picked(key, bytes.length > 0 && pick.is(bytes));
      if (book.counts(key) !== before) { dealSoon(); write(); show(); }
    }
  }
  function carriers(key) {
    const ready = [...lately].filter(([one, { helps, lacks, peer }]) => one !== key && helps && !lacks && peer && book.has(one) && !book.get(one).withheld).map(([, { peer }]) => peer), named = [];
    while (ready.length && named.length < NAMED) named.push(...ready.splice(randomInt(ready.length), 1));
    return named;
  }
  async function giveFeed(key, call) {
    const one = book.get(key), names = Object.keys(site.feeds).filter((name) => site.feeds[name].reads(key) && (site.feeds[name].given?.() ?? true));
    if (!one || !isHex(call.peer)) return { ok: false };
    for (const id of Array.isArray(call.got) ? call.got.slice(0, 200) : []) site.arrived(key, id);
    const was = lately.get(key) ?? seenNow(key), counted = book.counts(key), changed = book.helps(key, call.helps === true) || was.peer !== call.peer || was.lacks !== (call.lacks === true);
    Object.assign(was, { peer: call.peer, helps: call.helps === true, lacks: call.lacks === true });
    if (counted !== book.counts(key)) { write(); show(); }
    if (changed || !was.since) dealSoon();
    if (names.some((name) => !own.has(name))) { for (const name of names) await own.keyOf(name); await writeNow(); }
    const met = await Promise.all(names.map(own.keyOf)), feeds = met.filter((_, i) => book.has(key) && site.feeds[names[i]].reads(key)), sold = data.posts.filter((post) => post.key && post.sold?.[key]);
    if (one.helps) setTimeout(() => check(key).catch(() => {}), 0);
    return {
      ok: true, every: every(), feeds, peer: sender.publicKey.toString("hex"), direct: Boolean(was.since) && names.length > 0, carriers: names.length ? carriers(key) : [], supporters: book.supporters(data.watched).length,
      mine: mine(key), keys: Object.fromEntries(sold.map((post) => [post.id, post.key])), owed: data.owed.some((post) => post.sold?.[key] && !post.got?.[key]),
    };
  }

  const keyBytes = (key) => Buffer.from(unb64(key));
  const paying = (key, person) => site.paying(key) || Object.entries(person.unlocks ?? {}).some(([id, at]) => Date.now() - at < PAYING_FOR && person.posts?.some((post) => post.id === id && post.locked));
  function plan(key, after) {
    clearTimeout(timers.get(key));
    if (!session || !data.people[key]?.visits) return void timers.delete(key);
    timers.set(key, setTimeout(() => visit(key), after).unref());
  }
  function planNext(key) {
    const person = data.people[key];
    if (!person) return;
    const usual = paying(key, person) ? Math.min(PAYING, person.every ?? visitEvery) : person.every ?? visitEvery, missed = misses.get(key) ?? 0;
    plan(key, missed ? Math.min(usual, VISIT_AGAIN * 2 ** Math.min(missed - 1, 10)) : usual);
  }
  function visit(key) {
    const person = data.people[key];
    if (!person?.following || !person.visits || !session?.net) return Promise.resolve(false);
    if (site.isHere(key)) return Promise.resolve(true);
    if (!visiting.has(key)) visiting.set(key, go(session, key).catch(() => false).then((met) => {
      visiting.delete(key);
      const was = reached.has(key);
      if (met) { reached.add(key); misses.delete(key); } else { reached.delete(key); misses.set(key, (misses.get(key) ?? 0) + 1); planNext(key); }
      if (was !== met) show();
      return met;
    }));
    return visiting.get(key);
  }
  async function go(now, key) {
    const socket = await now.net.call(keyBytes(data.people[key].visits), await visitorPair(key));
    if (!socket) return false;
    socket.write(Buffer.from(JSON.stringify({ visit: data.me.pub })));
    const welcome = await firstFrame(socket, WELCOME_WITHIN);
    if (!welcome || session !== now || !data.people[key]?.visits) { socket.destroy(); return false; }
    attend(now, key, socket, false);
    askFeed(key).catch(() => {});
    return true;
  }
  async function admit(now, socket) {
    const frame = await firstFrame(socket, PROVE_WITHIN);
    let key = null;
    try { key = JSON.parse(frame).visit; } catch {}
    if (!isPub(key) || !book.has(key) || !(await visitorPair(key)).publicKey.equals(socket.remotePublicKey) || session !== now || !book.has(key)) return socket.destroy();
    if (site.isHere(key) && data.people[key]?.visits && data.me.pub < key) return socket.destroy();
    const one = book.get(key);
    if (one.old) moved(key);
    site.dropLink(key);
    seenNow(key);
    hold(key);
    socket.write(Buffer.from("{}"));
    attend(now, key, socket, true);
  }
  function attend(now, key, socket, received) {
    const line = site.onLine(now, key, socket);
    if (!line) return;
    const began = Date.now(), timer = setInterval(() => {
      const quiet = Date.now() - line.at;
      if (received ? quiet > VISIT_IDLE || Date.now() - began > VISIT_LONGEST : quiet > VISIT_QUIET && !line.waiting.size && !site.busy(key)) socket.destroy();
    }, 250);
    visits.set(socket, key);
    if (received && data.people[key]?.visits) askFeed(key).catch(() => {});
    socket.on("close", () => { clearInterval(timer); visits.delete(socket); if (received) { if (session && book.has(key)) seenNow(key); letGo(key); } if (!received || data.people[key]?.visits) planNext(key); });
  }
  async function askFeed(key) {
    const before = data.people[key];
    if (!before?.visits || before.left) return;
    const got = (before.posts ?? []).filter((post) => post.bought && !post.locked && post.media.every((m) => m.have)).map((post) => post.id).slice(0, 200);
    const lacks = followed.lacks(key) || (before.posts ?? []).some((post) => post.media.some((m) => !m.have && (!m.press || m.asked)));
    const told = await site.callSite(key, { ask: "feed", peer: followed.peer(), helps: before.helps === true, lacks, got }), person = data.people[key];
    if (!told.ok || !Array.isArray(told.feeds) || !person?.visits) return;
    const feeds = told.feeds.slice(0, FEEDS_MAX).filter((feed) => feed && typeof feed.name === "string" && isHex(feed.key) && isHex(feed.secret) && isClaimed(key, feed)).map(({ name, key: at, secret: opens, by, proof, empty }) => ({ name: name.slice(0, 40), key: at, secret: opens, by, proof, ...(empty === true && { empty }) }));
    const known = JSON.stringify([person.feeds, person.keys, person.marks, person.supporters, person.every]);
    person.every = Math.min(VISIT_SLOWEST, Math.max(Math.min(visitEvery, VISIT_EVERY), Number(told.every) || visitEvery));
    person.supporters = Number.isInteger(told.supporters) && told.supporters > 0 ? Math.min(told.supporters, 1e6) : 0;
    person.marks = { likes: Object.fromEntries(Object.entries(told.mine?.likes ?? {}).filter(([id, emoji]) => isPostId(id) && typeof emoji === "string" && emoji.length < 10)), comments: (Array.isArray(told.mine?.comments) ? told.mine.comments : []).filter(isPostId) };
    person.keys = { ...person.keys, ...Object.fromEntries(Object.entries(told.keys ?? {}).filter(([id, opens]) => isPostId(id) && isPub(opens))) };
    person.owed = told.owed === true;
    if (feeds.length) person.feeds = feeds; else delete person.feeds;
    const news = known !== JSON.stringify([person.feeds, person.keys, person.marks, person.supporters, person.every]);
    if (news) save();
    await followed.set(key, feeds, { helps: person.helps === true });
    followed.dial(key, told.direct === true && isHex(told.peer) ? Buffer.from(told.peer, "hex") : null);
    followed.seek(key, (Array.isArray(told.carriers) ? told.carriers : []).filter(isHex).slice(0, NAMED));
    if (feeds.length && (news || person.owed)) site.fetchPosts(key);
    show();
  }
  async function postsOf(key) {
    const { keys = {}, marks = { likes: {}, comments: [] } } = data.people[key], posts = [], stories = [], shares = [], shops = [], told = {};
    const own = (one) => ({ ...one, liked: marks.likes[one.id] ?? null, mine: marks.comments.includes(one.id) });
    for (const { path, value } of followed.notes(key)) {
      if (path === "/about.json") { Object.assign(told, value); continue; }
      if (path === "/shop.json") { shops.push(value?.shop); continue; }
      if (path.startsWith("/stories/")) { stories.push(value); continue; }
      if (path.startsWith("/shares/")) { shares.push(value); continue; }
      let post = value;
      if (value?.locked && keys[value.id] && typeof value.sealed === "string") post = await unseal(unb64(keys[value.id]), Buffer.from(value.sealed, "base64")).catch(() => value);
      if (post) posts.push({ ...own(post), comments: (Array.isArray(post.comments) ? post.comments : []).filter(Boolean).map(own) });
    }
    return { ...told, posts: posts.sort((a, b) => b.at - a.at), stories, shares, shops };
  }

  async function everyMinute() {
    const now = Date.now();
    addOnline(data.watched, Math.min(now - watchedAt, 2 * MINUTE), now);
    watchedAt = now;
    for (const key of visits.values()) if (book.has(key)) seenNow(key);
    for (const [key, one] of lately) {
      if (own.here(one.peer) && book.has(key)) seenNow(key);
      else if (now - one.at > stale()) lately.delete(key);
    }
    if (Object.values(data.people).some((person) => person.helps)) onPower = await battery();
    followed.settle();
  }

  if (Object.values(data.people).some((person) => person.helps)) onPower = await battery();
  return {
    book, own, followed, hold, letGo, visit, askFeed, giveFeed, postsOf, write, renew, matters, moved, myVisits, isPub,
    readable: (key) => Boolean(data.people[key]?.feeds?.length) && followed.known(key, data.people[key].feeds.filter((feed) => feed.empty).map((feed) => feed.key)),
    carried: (key) => Boolean(followed.drive(key)?.core.peers.length),
    async placed(key, call) { if (data.people[key]?.visits) followed.dial(key, call.direct === true && isHex(call.peer) ? Buffer.from(call.peer, "hex") : null); return { ok: true }; },
    async blockFor(key, call) { return Number.isSafeInteger(call.index) && call.index >= 0 && data.people[key]?.helps ? followed.block(key, call.feed, call.index) : null; },
    follow(key, name, visitsNow, at = Date.now()) {
      const person = data.people[key];
      if (person?.left && !person.visits) { for (const mark of ["left", "following", "withheld"]) delete person[mark]; Object.assign(person, { follower: true, mayPhoto: true }); }
      if (person?.following && !person.withheld) person.mayPhoto = true;
      book.add(key, { name, at, ...(!visitsNow && { old: true }) });
      if (!visitsNow) { old.add(key); dealSoon(); }
      openEntrance();
    },
    drop(key) { book.drop(key); old.delete(key); linked.delete(key); lately.delete(key); deal(); },
    unfollow(key) { clearTimeout(timers.get(key)); timers.delete(key); reached.delete(key); followed.dial(key, null); return followed.set(key, []); },
    async leaveFeed(key, name) {
      const person = data.people[key];
      if (!person?.feeds?.some((feed) => feed.name === name)) return;
      person.feeds = person.feeds.filter((feed) => feed.name !== name);
      save();
      await followed.set(key, person.feeds.filter((feed) => isClaimed(key, feed)), { helps: person.helps === true });
    },
    passedToday: uploaded,
    renamed(key, name) { const one = book.get(key); if (one && one.name !== name) { one.name = name; book.saveLater(); } },
    withhold(key, on) { if (!book.withhold(key, on)) return false; deal(); return true; },
    async help(key, on) { const person = data.people[key]; if (on) person.helps = true; else delete person.helps; if (on) onPower = await battery(); await followed.set(key, (person.feeds ?? []).filter((feed) => isClaimed(key, feed)), { helps: on }); if (site.isHere(key)) askFeed(key).catch(() => {}); else visit(key); },
    share(next) { Object.assign(data.sharing, next); followed.recarry(); followed.settle(); deal(); },
    isDirect: (key) => old.has(key) && linked.has(key),
    reached: (key) => reached.has(key),
    lately: (key) => { const one = lately.get(key); return Boolean(one && Date.now() - one.at < stale()); },
    seen: (key) => lately.get(key)?.at,
    supporters: () => book.supporters(data.watched),
    openEntrance,
    async connect(now) {
      session = now;
      watchedAt = Date.now();
      await followed.connect(now.net);
      await own.connect(now.net, sender);
      if (session !== now) return;
      await openEntrance();
      minute = setInterval(() => everyMinute().catch(() => {}), MINUTE).unref();
      turns = setInterval(deal, turn).unref();
      everyMinute().catch(() => {});
      deal();
      write();
      for (const [key, person] of Object.entries(data.people)) if (person.following && person.visits) visit(key);
    },
    async disconnect() {
      session = null;
      clearInterval(minute); clearInterval(turns); clearTimeout(dealing);
      dealing = null;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear(); reached.clear(); misses.clear(); lately.clear(); linked.clear();
      for (const socket of visits.keys()) socket.destroy();
      const was = entrance;
      entrance = null;
      await was?.then((opened) => opened?.stop());
      await followed.disconnect();
      await own.disconnect();
      if (book.size()) addOnline(data.watched, Math.min(Date.now() - watchedAt, MINUTE));
    },
    async stop() {
      clearTimeout(writing); clearTimeout(spentTimer);
      save();
      book.stop();
      await own.close();
      await followed.close();
    },
  };
  function openEntrance() {
    const now = session;
    if (entrance || !now?.net || (!data.openFollow && !book.size())) return entrance;
    entrance = now.net.open(door, { most: visitsMax, waiting: VISITS_WAIT, onCaller: (socket) => { admit(now, socket).catch(() => socket.destroy()); } }).catch(() => { entrance = null; return null; });
    return entrance;
  }
}
