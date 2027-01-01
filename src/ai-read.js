import { createHash } from "node:crypto";

export class Trouble extends Error {}
export const stop = (why) => { throw new Trouble(why); };

const ROOM = 18_000, PEOPLE_PAGE = 40, SHORT = 280, ORDERS_PAGE = 25, POST_SHORT = 700, HOUR = 3_600_000;
const two = (n) => String(n).padStart(2, "0");
export const clock = (at) => { const d = new Date(at); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
const low = (text) => String(text ?? "").normalize("NFKC").toLowerCase().trim();
const cut = (text, most) => (text.length > most ? { text: `${text.slice(0, most)}…`, cut: true } : { text });
const worded = (mine, text, most = Infinity) => { if (!text) return {}; const { text: kept, cut: short } = cut(text, most); return { [mine ? "my_words" : "their_words"]: kept, ...(short && { shortened: true }) }; };
const kindOf = (m) => (m.type.startsWith("video/") ? "video" : m.type.startsWith("image/") ? "photo" : "file");
const fades = { 300000: "5 minutes", 86400000: "1 day", 604800000: "7 days" };
export const fadeSaid = (after) => fades[after] ?? "off";
export const priceSaid = (amount, currency) => new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(amount / 100);
export const nameOf = (one) => one?.name || "Someone";
export const isContact = (p) => !p.follower && !p.following;
const handleOf = (p) => (typeof p.username === "string" ? p.username : ""), PROVED = ["found", "following", "contact", "self"];

const listed = new Map();

export function lensOn({ v, data, shop, salt, out }) {
  const hidden = new Set(out), seenBy = (key) => !hidden.has(key);
  const ref = (kind, ...parts) => `${kind}_${createHash("sha256").update(JSON.stringify([salt, kind, ...parts])).digest("hex").slice(0, 12)}`;
  const persons = v.people.filter((p) => seenBy(p.key)), sites = v.sites.filter((p) => seenBy(p.key)), leftNames = new Set([...v.people, ...v.blocked].filter((p) => !seenBy(p.key)).flatMap((p) => [p.name, nameOf(p)]).filter(Boolean).map(low));
  const groups = v.groups.filter((g) => seenBy(g.id)).map((g) => {
    const { host } = data.joined[g.id] ?? {}, writers = new Map(g.mine ? data.groups[g.id].messages.map((m) => [m.id, m.by]) : data.joined[g.id].messages.filter((m) => m.host).map((m) => [m.id, host])), messages = g.messages.filter((m) => m.mine || (writers.has(m.id) ? seenBy(writers.get(m.id)) : !leftNames.has(low(m.name ?? ""))));
    return { ...g, messages, unread: Math.min(g.unread, messages.filter((m) => !m.mine).length), present: g.names.filter((name, i) => (g.mine || i === 0 ? seenBy(g.mine ? g.members[i] : host) : !leftNames.has(low(name ?? "")))) };
  });
  const kindNow = (p) => (p.follower ? "follower" : p.following ? "following" : "contact");
  const pageOut = (o) => o.now && v.sites.some((p) => !seenBy(p.key) && p.handle === `@${o.now}`);
  const pools = () => [
    ...persons.map((p) => ({ kind: kindNow(p), id: ref("p", p.key), key: p.key, name: nameOf(p), username: handleOf(p), one: p })),
    ...sites.map((p) => ({ kind: "page", id: ref("p", p.key), key: p.key, name: nameOf(p), username: p.handle ?? "", one: p })),
    ...groups.map((g) => ({ kind: "group", id: ref("g", g.id), key: g.id, name: g.name, username: "", one: g })),
    ...v.asking.filter((o) => seenBy(o.key)).map((o) => ({ kind: "request", id: ref("r", o.key ?? o.pub), key: o.key, name: nameOf(o), username: "", one: o })),
    ...v.seen.map((o) => ({ kind: "found", id: ref("f", o.pub), name: nameOf(o), username: "", one: o })),
    ...v.sought.filter((o) => seenBy(o.key) && !pageOut(o)).map((o) => ({ kind: "found", id: ref("f", o.name), key: o.key, name: o.called || `@${o.now ?? o.name}`, username: PROVED.includes(o.state) && o.now ? `@${o.now}` : "", lookedUp: `@${o.name}`, one: o, sought: true })),
    ...v.blocked.filter((p) => seenBy(p.key)).map((p) => ({ kind: "blocked", id: ref("b", p.key), key: p.key, name: nameOf(p), username: "", one: p })),
    ...[...v.newest, ...listed.values()].filter((p) => seenBy(p.key) && !v.people.some((x) => x.key === p.key)).map((p) => ({ kind: "follower", id: ref("p", p.key), key: p.key, name: nameOf(p), username: "", one: p })),
  ];
  const fits = (asked) => {
    const wanted = low(asked);
    if (wanted.startsWith("@")) return [(x) => [x.username, x.lookedUp].some((one) => low(one) === wanted)];
    return [(x) => low(x.name) === wanted, (x) => low(x.name).split(/\s+/).includes(wanted)];
  };
  function find(asked, kinds) {
    if (typeof asked !== "string" || !asked.trim()) stop("Say who, by name, @username or id");
    const all = pools().filter((x, i, list) => kinds.includes(x.kind) && list.findIndex((y) => y.id === x.id) === i), byId = all.find((x) => x.id === asked.trim());
    if (byId) return byId;
    for (const fit of fits(asked)) {
      const fitting = all.filter(fit), met = fitting.filter((x) => !x.sought || !x.key || !fitting.some((y) => y !== x && y.key === x.key));
      if (met.length > 1) stop(`More than one is called that. Ask the person which, then use an id: ${met.slice(0, 8).map((x) => `${x.id} is ${x.name}${x.username ? ` ${x.username}` : ""} (${x.kind})`).join(", ")}`);
      if (met.length) return { ...met[0], doubt: [...v.people, ...v.groups].some((p) => !seenBy(p.key ?? p.id) && fits(asked).some((same) => same({ name: nameOf(p), username: handleOf(p) }))) };
    }
    return stop(`Nobody here is called "${cut(asked, 60).text}". They may be left out of AI access, or not found yet`);
  }

  const messageRef = (at, m) => ref("m", at, m.mine, m.id);
  const talks = () => [...persons.map((p) => ({ at: p.key, one: p, name: nameOf(p), group: false })), ...groups.map((g) => ({ at: g.id, one: g, name: g.name, group: true }))];
  const fileOf = (m) => ({ kind: kindOf(m), ...(m.name && { name: m.name }), size_bytes: m.size, ...(m.have === false && { still_on_their_computer: true }) });
  function message(talk, m) {
    const at = talk.at, quoted = m.re && talk.one.messages.find((x) => x.id === m.re.id && (m.re.mine === undefined || x.mine === m.re.mine));
    return {
      id: messageRef(at, m), from: m.mine ? "me" : talk.group ? m.name || "Someone" : talk.name, at: clock(m.at),
      ...(m.gone ? { deleted: true } : worded(m.mine, m.text)),
      ...(m.edited && { edited: true }), ...(quoted && { answers: messageRef(at, quoted) }), ...(m.story && { about_a_story: true }),
      ...(m.once ? { view_once: `${m.kind ?? "file"}, ${m.mine ? "sent" : m.opened ? "opened by the person" : "only the person can open it"}` } : m.media && !m.gone && { file: fileOf(m.media) }),
      ...(m.fade && { disappears: `${fadeSaid(m.fade)} after being seen` }), ...(m.tip && { tip: priceSaid(m.tip.amount, m.tip.currency) }), ...(m.mine && m.waiting && { not_delivered_yet: true }),
    };
  }
  function findMessage(id) {
    for (const talk of talks()) for (const m of talk.one.messages) if (messageRef(talk.at, m) === id) return { talk, m };
    return null;
  }

  const hiddenWriters = (id) => new Set((data.posts.find((post) => post.id === id)?.comments ?? []).filter((c) => !seenBy(c.by)).map((c) => c.id));
  function posts() {
    const own = [...v.posts.map((p) => ({ p, mine: true })), ...v.stories.map((p) => ({ p, mine: true, story: true }))];
    const theirs = [...persons, ...sites].flatMap((who) => [...(who.posts ?? []).map((p) => ({ p, who })), ...(who.stories ?? []).map((p) => ({ p, who, story: true }))]);
    const passed = v.shared.filter((p) => !p.original && seenBy(p.key) && (p.mine || p.sharers.some(seenBy))).map((p) => ({ p, passed: true }));
    return [...own, ...theirs, ...passed].map((x) => ({ ...x, at: x.p.sharedAt ?? x.p.at, id: x.passed ? ref("s", "by", x.p.by, x.p.id) : ref("s", x.mine ? "me" : x.who.key, x.p.id) })).sort((a, b) => b.at - a.at);
  }
  const findPost = (id) => posts().find((x) => x.id === id) ?? stop("No such post. It may have been deleted, or belong to someone left out of AI access");
  const commentRef = (x, c) => ref("c", x.id, c.id);
  const commentsOf = (x) => { const gone = x.mine && !x.story ? hiddenWriters(x.p.id) : new Set(); return (x.p.comments ?? []).filter((c) => !gone.has(c.id)); };
  const audience = (p) => (p.subscribers ? "subscribers" : p.public ? "public" : "connections and followers");
  function post(x, full = false) {
    const { p, who, mine, story, passed } = x, comments = commentsOf(x), currency = v.pay?.currency;
    return {
      id: x.id, by: mine ? "me" : nameOf(who ?? p), ...(who && { person: ref("p", who.key) }), at: clock(p.at), ...(story && { story: true }), ...(passed && { shared_by: p.sharers.filter(seenBy).map((key) => nameOf(v.people.find((one) => one.key === key))), ...(p.mine && { shared_by_me: true }) }),
      ...(p.title && { title: p.title }), ...(p.locked ? { not_bought: true, holds: p.holds ? [[p.holds.photos, "photo"], [p.holds.videos, "video"]].filter(([n]) => n).map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`).join(" and ") : p.kind } : worded(mine, p.text, full ? Infinity : POST_SHORT)), ...(p.edited && { edited: true }),
      ...(mine && !story && { for: audience(p), sharing_allowed: p.sharing === true }), ...(p.price && { price: typeof p.price === "object" ? priceSaid(p.price.amount, p.price.currency) : priceSaid(p.price, currency) }), ...(p.sold !== undefined && { sold: p.sold }),
      ...(p.media?.length && !p.locked && { files: p.media.map(fileOf) }), ...(Object.keys(p.likes ?? {}).length && { reactions: p.likes }), ...(p.liked && { my_reaction: p.liked }), ...(p.share && { can_be_shared: true, ...(p.share.mine && { shared_by_me: true }) }),
      ...(comments.length && (full ? { comments: comments.map((c) => ({ id: commentRef(x, c), from: c.mine ? "me" : c.name || "Someone", at: clock(c.at), ...worded(c.mine, c.text), ...(Object.keys(c.likes ?? {}).length && { reactions: c.likes }) })) } : { comments: comments.length })),
    };
  }

  function page(all, { before, limit }, shape) {
    let from = 0;
    if (before !== undefined) {
      const [at, id] = String(before).split("/");
      from = all.findIndex((x) => x.at === Number(at) && x.id() === id);
      if (from < 0) stop("That page has moved. Start again without `before`");
    }
    const items = [];
    let used = 0, next = null;
    for (const x of all.slice(from)) {
      const item = shape(x);
      used += JSON.stringify(item).length;
      if (items.length && (items.length >= limit || used > ROOM)) { next = `${x.at}/${x.id()}`; break; }
      items.push(item);
    }
    return { items, ...(next && { before: next }) };
  }
  const saleOf = (o) => ({ id: o.id, number: o.number, at: clock(o.at), state: o.state, [o.side === "sold" ? "buyer" : "seller"]: o.with, items: o.items.map((line) => ({ product: line.name, count: line.count })), total: priceSaid(o.total, o.currency), ...(o.track && { tracking: o.side === "sold" ? o.track : { their_words: o.track } }), ...(o.unread && { new: true }) });
  function order(id) {
    let met = null;
    try { met = shop.order(String(id).trim()); } catch {}
    return met && seenBy(met.key) ? met : stop("No such order");
  }
  function orders({ show: side, state = "", words = "", before }) {
    const [at, id] = String(before ?? "").split("/"), found = [];
    let from = before === undefined ? null : Number.isSafeInteger(Number(at)) && id ? { at: Number(at), id } : stop("Start again without `before`"), more = true;
    while (more && found.length < ORDERS_PAGE) {
      const next = shop.orders({ side, state, query: words.slice(0, 100), before: from });
      more = next.length > 50;
      for (const [i, one] of next.slice(0, 50).entries()) {
        from = { at: one.at, id: one.id };
        if (seenBy(one.key)) found.push(one);
        if (found.length === ORDERS_PAGE) { more ||= i < next.length - 1; break; }
      }
    }
    return { orders: found.map(saleOf), ...(more && { before: `${from.at}/${from.id}` }) };
  }
  const productOf = (p, currency) => ({ id: p.id, name: p.name, on_sale: p.on, for: p.who, ...worded(true, p.text, POST_SHORT), delivery_time: p.delivery, options: p.options.map((o) => ({ id: o.id, ...(o.label && { label: o.label }), price: priceSaid(o.amount, currency), ...(o.room === null ? { made_to_order: true } : { stock: o.room }), ...(o.gone && { gone_from_stripe: true }) })), ...(p.media.length && { files: p.media.length }) });
  const STATES = { waiting: "waiting", accepted: "accepted", declined: "declined", none: "no answer", connecting: "accepted, waiting to connect", apart: "accepted, never connected" };
  const whoOf = (key, name = "") => { const p = persons.find((one) => one.key === key); return p ? { person: ref("p", key), name: nameOf(p) } : { name: name || "Someone" }; };
  const requestRef = (one) => ref("q", one.from, one.id);
  const received = () => v.referrals.received.filter((one) => seenBy(one.from));
  function referrals({ since } = {}) {
    const after = since === undefined ? 0 : /^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(since.trim()) ? Date.parse(since.trim().length === 10 ? `${since.trim()}T00:00` : since.trim().replace(" ", "T")) : NaN;
    if (Number.isNaN(after)) stop("Give `since` as 2030-05-01 09:30");
    const r = v.referrals, unknown = (name) => !leftNames.has(low(name ?? ""));
    const given = (one) => one.given.filter((x) => seenBy(x.by) && seenBy(x.key));
    const lists = {
      requests: [received(), (one) => ({ id: requestRef(one), from: whoOf(one.from, one.name), at: clock(one.at), ...worded(false, one.text), ...(one.away && { put_away: true }), may_fit: one.suggested.filter((x) => seenBy(x.key)).map((x) => ({ ...whoOf(x.key), ...(x.says && { they_say: worded(false, x.says) }), ...(x.note && { my_private_note: x.note }), ...(x.made && { introduced_before: x.made, accepted: x.accepted }) })) })],
      my_requests: [r.asked.filter((one) => one.to.some(seenBy) || given(one).length).map((one) => ({ ...one, changed: Math.max(one.changed, ...given(one).map((x) => x.at)) })), (one) => ({ at: clock(one.at), ...worded(true, one.text), state: one.closed ? "closed" : "open", asked: one.to.filter(seenBy).map((key) => whoOf(key).name), introduced_to_me: given(one).map((x) => ({ ...whoOf(x.key, x.name), by: whoOf(x.by, x.byName).name, at: clock(x.at), ...worded(false, x.reason) })) })],
      i_introduced: [r.made.filter((one) => seenBy(one.to) && seenBy(one.asker)), (one) => ({ person: whoOf(one.to, one.toName), to: whoOf(one.asker, one.askerName), at: clock(one.at), request: worded(false, one.text), reason: worded(true, one.reason), state: STATES[one.state], ...(one.mark && { went: one.mark === "helpful" ? "helpful" : "not helpful" }) })],
      introductions_to_me: [r.arrived.filter((one) => seenBy(one.by) && seenBy(one.key) && unknown(one.asker)), (one) => ({ to: one.key ? whoOf(one.key, one.asker) : { name: one.asker || "Someone" }, by: whoOf(one.by, one.byName), at: clock(one.at), request: worded(false, one.text), reason: worded(false, one.reason), state: STATES[one.state] })],
    };
    const answer = { now: clock(Date.now()) };
    let used = 0;
    for (const [name, [list, shape]] of Object.entries(lists)) {
      const all = list.filter((one) => one.changed >= after).sort((a, b) => b.changed - a.changed), items = [];
      for (const one of all) { const item = shape(one); used += JSON.stringify(item).length; if (used > ROOM) break; items.push(item); }
      answer[name] = items;
      if (items.length < all.length) answer[`more_${name}`] = all.length - items.length;
    }
    return answer;
  }
  function findRequest(id) {
    const one = received().find((x) => requestRef(x) === id) ?? stop("No such request. Use referrals for its id");
    return { one, asker: whoOf(one.from, one.name).name };
  }

  const steady = (list) => list.map((x, i) => [x, i]).sort(([a, i], [b, j]) => b.at - a.at || j - i).map(([x]) => x);

  const requestOf = (x) => ({ id: x.id, name: x.name, ...(x.one.username && { by_username: true }), ...worded(false, x.one.text, SHORT) });
  const formerOf = (o) => (seenBy(o.formerKey) && o.former) || "someone else";
  const summary = (x) => {
    const p = x.one;
    if (x.kind === "group") return { id: x.id, name: x.name, made_by_me: p.mine, people: p.present.map((name) => name || "Someone"), unread: p.unread };
    if (x.kind === "request") return requestOf(x);
    if (x.kind === "found") return { id: x.id, name: x.name, ...(x.username && { username: x.username }), ...(x.sought ? { ...(x.lookedUp !== x.username && { looked_up: x.lookedUp }), state: p.state } : { topic: p.word }), ...worded(false, p.text, SHORT), ...(p.asked || p.waits ? { already_asked: true } : {}), ...((p.open || p.follow) && { can_be_followed: true }), ...(p.site && { website: p.site }), ...(p.webShop && { web_shop: p.webShop }), ...(p.former !== undefined && { warning: `${x.lookedUp} used to belong to ${formerOf(p)}` }) };
    if (x.kind === "blocked") return { id: x.id, name: x.name, ...(p.at && { blocked: clock(p.at) }) };
    return { id: x.id, name: x.name, kind: x.kind, ...(x.username && { username: x.username }), ...(p.online !== undefined && { online: p.online }), ...(p.unread && { unread: p.unread }), ...(p.supporter && { supporter: true }), ...(p.subscriber && { subscribes_to_me: true }), ...(p.lostName && { warning: `${p.lostName} now belongs to someone else` }) };
  };

  return {
    v, data, order, find, findRequest, referrals, formerOf, findMessage, findPost, commentsOf, commentRef, ref, seenBy, pools, audience,
    catchUp({ hours = 24 }, waiting) {
      const since = Date.now() - hours * HOUR, unread = talks().filter((t) => t.one.unread), newer = posts().filter((x) => !x.mine && x.at >= since), comments = v.posts.flatMap((p) => { const x = { p, mine: true, id: ref("s", "me", p.id) }; return commentsOf(x).filter((c) => !c.mine && c.at >= since).map((c) => ({ x, c })); }).sort((a, b) => b.c.at - a.c.at), asking = pools().filter((x) => x.kind === "request");
      let used = 0;
      const room = (list, shape, most) => { const items = []; for (const x of list.slice(0, most)) { const item = shape(x); used += JSON.stringify(item).length; if (items.length && used > ROOM) break; items.push(item); } return items; };
      const talk = room(unread, (t) => ({ with: t.name, id: t.group ? ref("g", t.at) : ref("p", t.at), unread: t.one.unread, latest: t.one.messages.filter((m) => !m.gone).slice(-Math.min(3, t.one.unread)).map((m) => message(t, m)) }), 15);
      const asked = room(asking, requestOf, 15), said = room(comments, ({ x, c }) => ({ post: x.id, about: cut(x.p.title || x.p.text || "A photo or video", 60).text, from: c.name || "Someone", at: clock(c.at), ...worded(false, c.text, SHORT) }), 15), seen = room(newer, (x) => { const made = post(x); return { ...made, ...(made.their_words && worded(false, x.p.text, SHORT)) }; }, 10);
      const selling = v.shop?.mine ? orders({ show: "sold", state: "paid" }).orders : [];
      const caller = v.call && seenBy(v.call.key) && v.people.find((p) => p.key === v.call.key);
      return {
        now: clock(Date.now()), ...(v.name && { my_name: v.name }), unread: talk, ...(unread.length > talk.length && { more_unread_conversations: unread.length - talk.length }), requests: asked, ...(asking.length > asked.length && { more_requests: asking.length - asked.length }),
        comments_on_my_posts: said, ...(comments.length > said.length && { more_comments: comments.length - said.length }), new_posts: seen, ...(newer.length > seen.length && { more_new_posts: newer.length - seen.length }),
        ...(caller && { call: `${v.call.state === "in" ? "Ringing now" : "On a call"}: ${nameOf(caller)}` }), ...(selling.length && { orders_to_send: selling }), waiting_for_approval: waiting, ...(v.state !== "online" && { connection: v.state }), ...(v.trouble && { trouble: v.trouble }), ...(v.update?.next && { update: v.update.next }),
      };
    },
    conversation({ with: who, before, limit = 20 }) {
      const x = find(who, ["contact", "following", "follower", "page", "group"]), talk = { at: x.key, one: x.one, name: x.name, group: x.kind === "group" }, all = [...(x.one.messages ?? [])].reverse().map((m) => ({ at: m.at, m, id: () => messageRef(x.key, m) }));
      const { items, before: next } = page(all, { before, limit }, ({ m }) => message(talk, m));
      return { with: x.name, id: x.id, kind: x.kind, ...(x.one.fade && { disappearing_messages: `${fadeSaid(x.one.fade)} after being seen` }), unread: x.one.unread ?? 0, messages: items.reverse(), ...(next && { before: next }) };
    },
    search({ words, in: where, before, limit = 20 }) {
      const wanted = low(words).split(/\s+/).filter(Boolean), has = (...texts) => { const all = low(texts.filter(Boolean).join(" ")); return wanted.every((word) => all.includes(word)); };
      if (!wanted.length) stop("Give words to look for");
      const x = where ? find(where, ["contact", "following", "follower", "page", "group"]) : null;
      const messages = talks().filter((t) => !x || t.at === x.key).flatMap((t) => t.one.messages.filter((m) => !m.gone && !m.once && has(m.text, m.media?.name)).map((m) => ({ at: m.at, id: () => messageRef(t.at, m), shape: () => ({ conversation: t.name, ...message(t, m) }) })));
      const written = posts().filter((y) => !x || y.who?.key === x.key).flatMap((y) => [...(!y.p.locked && has(y.p.title, y.p.text) ? [{ at: y.at, id: () => y.id, shape: () => post(y) }] : []), ...commentsOf(y).filter((c) => has(c.text)).map((c) => ({ at: c.at, id: () => commentRef(y, c), shape: () => ({ id: commentRef(y, c), comment_on: y.id, from: c.mine ? "me" : c.name || "Someone", at: clock(c.at), ...worded(c.mine, c.text) }) }))]);
      const { items, before: next } = page(steady([...messages, ...written]), { before, limit }, (y) => y.shape());
      return { found: items, ...(next && { before: next }) };
    },
    posts({ whose = "everyone", id, before, limit = 10 }) {
      if (id) return post(findPost(id), true);
      const all = posts(), wide = low(whose), x = ["everyone", "mine"].includes(wide) ? null : find(whose, ["contact", "following", "follower", "page"]);
      const { items, before: next } = page(all.filter((y) => (x ? y.who?.key === x.key : wide === "mine" ? y.mine : true)).map((y) => ({ at: y.at, y, id: () => y.id })), { before, limit }, ({ y }) => post(y));
      return { posts: items, ...(next && { before: next }) };
    },
    people({ list = "contacts", words, before }, followers) {
      const wanted = low(words), from = before === undefined ? 0 : Number(before);
      if (!Number.isSafeInteger(from) || from < 0) stop("Start again without `before`");
      if (list === "followers") {
        const { followers: met, more } = followers(words ?? "", from);
        for (const p of met) { listed.delete(p.key); listed.set(p.key, p); }
        while (listed.size > 2000) listed.delete(listed.keys().next().value);
        const linked = pools().filter((x) => x.kind === "contact"), close = from ? [] : linked.filter((x) => !wanted || low(`${x.name} ${x.username}`).includes(wanted)).sort((a, b) => a.name.localeCompare(b.name));
        return { people: [...close.map(summary), ...met.filter((p) => seenBy(p.key)).map((p) => summary({ kind: "follower", id: ref("p", p.key), name: nameOf(p), one: p }))], total: v.followers + linked.length, ...(more && { before: String(from + met.length) }) };
      }
      const kinds = { contacts: ["contact"], groups: ["group"], following: ["following", "page", "contact"], requests: ["request"], found: ["found"], blocked: ["blocked"] }[list] ?? stop("No such list");
      const all = pools().filter((x) => kinds.includes(x.kind) && (!wanted || low(`${x.name} ${x.username} ${x.one.word ?? ""}`).includes(wanted)));
      if (["contacts", "groups", "following", "blocked"].includes(list)) all.sort((a, b) => a.name.localeCompare(b.name));
      return { people: all.slice(from, from + PEOPLE_PAGE).map(summary), total: all.length, ...(all.length > from + PEOPLE_PAGE && { before: String(from + PEOPLE_PAGE) }), ...(list === "found" && { searching: v.topics.filter((t) => t.on).map((t) => t.word) }) };
    },
    person(x, page, code) {
      const p = x.one;
      if (!["contact", "following", "follower", "page"].includes(x.kind)) return summary(x);
      return {
        ...summary(x), ...worded(false, p.text, 1000), ...(p.site && { website: p.site }), ...(page && { profile: { ...(page.title && { title: page.title }), ...worded(false, page.text, 3000) } }), ...(p.note && { my_private_note: p.note }),
        ...(x.kind !== "page" && { can_see_my_posts: p.mayPhoto === true, shares_posts_with_me: p.shares === true, code_checked: p.checked === true }), ...(p.lastSeen && !p.online && { last_online: clock(p.lastSeen) }), ...(isContact(p) && x.kind === "contact" && { disappearing_messages: fadeSaid(p.fade) }), ...(p.canHelp && { i_help_share_their_posts: p.helps === true }),
        ...(p.tips && { takes_tips: `${priceSaid(p.tips.least, p.tips.currency)} to ${priceSaid(p.tips.most, p.tips.currency)}` }), ...(p.monthly && { subscription_price: `${priceSaid(p.monthly.amount, p.monthly.currency)} a month` }), ...(p.subscription && { i_subscribe: true }), ...(code && { security_code: code }), posts: (p.posts ?? []).length,
      };
    },
    shop({ show = "products", order: id, ...more }) {
      if (id) {
        const o = order(id), { address: to } = o;
        return { ...saleOf(o), delivery: { name: o.delivery.name, price: priceSaid(o.delivery.amount, o.currency) }, ...(to && { send_to: { their_words: [to.name, to.line1, to.line2, to.city, to.region, to.postcode, to.country, to.email].filter(Boolean).join("\n") } }), ...(o.sent && { sent: clock(o.sent) }), messages: o.messages.filter((m) => m.text).map((m) => ({ from: m.mine ? "me" : o.with, at: clock(m.at), ...worded(m.mine, m.text, 1000) })) };
      }
      if (show !== "products") return orders({ show, ...more });
      const own = v.shop?.mine;
      return own ? { open: own.live, ...(own.address && { address: own.address }), currency: own.currency?.toUpperCase() ?? null, ...(own.missing.length && { still_needs: own.missing }), products: own.products.map((p) => productOf(p, own.currency)) } : { open: false, products: [] };
    },
    mine() {
      const on = (value) => (value ? "on" : "off");
      return {
        name: v.name, title: v.page.title, description: v.page.text, photo: v.hasPhoto, background: v.hasCover, ...(v.username.handle && { username: v.username.handle, username_state: v.username.trouble ?? v.username.state, ...(v.username.kept.length && { old_usernames: v.username.kept.map((one) => `@${one.name}`) }), ...(v.username.site && { username_website: v.username.site }) }), topics: v.topics.map((t) => ({ topic: t.word, searching: t.on })), time: clock(Date.now()), time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        connection: v.state, ...(v.trouble && { trouble: v.trouble }), stay_visible: on(v.broadcast), hidden: on(v.hidden), let_anyone_follow: on(v.openFollow), requests_by_username: on(v.username.on),
        counts: { contacts: persons.filter(isContact).length, groups: groups.length, following: persons.filter((p) => !p.follower && !p.left).length + sites.length, followers: v.followers + persons.filter(isContact).length, supporters: v.supporters.length, posts: v.posts.length },
        public_page: v.web ? { address: v.web.address, state: v.web.trouble ?? v.web.state } : "off", payments: v.pay ? { stripe: v.pay.test ? "added, test mode" : "added", currency: v.pay.currency.toUpperCase(), tips: on(v.tips), subscriptions: v.monthly?.on ? `${priceSaid(v.monthly.amount, v.pay.currency)} a month` : "off", ...(v.subscribers && { subscribers: v.subscribers.length ?? v.subscribers }), ...(v.pay.trouble && { trouble: v.pay.trouble }) } : "no Stripe key",
        sharing: { places: v.sharing.places, upload_gb_a_day: v.sharing.upload, storage_gb: v.sharing.disk }, others_posts: { storage_gb: v.sharing.kept, used_bytes: v.keeping }, other_devices: { switch: on(v.phonesOn), devices: v.phones.map((p) => ({ id: ref("d", p.id), added: clock(p.at) })) }, ...(v.update && { update: { state: v.update.state, version: v.update.version, ...(v.update.next && { next: v.update.next }) } }),
      };
    },
    file({ id, number = 1 }) {
      if (String(id).startsWith("m_")) {
        const met = findMessage(id) ?? stop("No such message");
        if (met.m.once) stop("That was sent to be viewed once. Only the person can open it");
        if (!met.m.media || met.m.gone) stop("That message holds no file");
        return { ...met.m.media, have: met.m.media.have !== false, from: met.m.mine ? "me" : met.talk.name, at: { key: met.talk.at, id: met.m.media.id, said: true }, message: met.m, key: met.talk.at };
      }
      const x = findPost(id), m = x.p.media?.[number - 1];
      if (x.p.locked) stop("That post hasn't been bought");
      if (!m) stop("That post holds no such file");
      return { ...m, have: x.mine || m.have !== false, from: x.mine ? "me" : nameOf(x.who ?? x.p), at: x.passed ? { shared: m.id, size: m.size } : { ...(x.who && { key: x.who.key }), id: m.id }, key: x.who?.key };
    },
  };
}
