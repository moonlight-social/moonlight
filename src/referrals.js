import { randomBytes, randomUUID } from "node:crypto";
import { suggest } from "./referral-match.js";
import { wordsKey } from "./seal.js";
import { pairOfKeys } from "./holepunch.js";

export const REQUEST = 300, REASON = 500;
const LASTS = 30 * 24 * 60 * 60_000, REFRESH = 60 * 60_000, OPEN_MOST = 5, FROM_ONE = 5, UNANSWERED = 20, LOOKED_FOR = 20, MEETINGS_FROM_ONE = 20, GIVEN_FROM_ONE = 20, ENDED_MOST = 200, QUEUED_MOST = 200, KEEPS = 100, INTRODUCED_MOST = 50, TITLE = 80, ABOUT = 5000;

export function startReferrals({ data, limits = {}, site }) {
  const { lasts = LASTS, refresh = REFRESH, keeps = KEEPS } = limits, { save, show, hurry, begin, dropVia, deliver, isHere, isLinked, isId, isKey, unb64, flat, clip, holds, leaveNote, befriend, askPage, refuse } = site;
  const kept = (data.referrals = { takes: true, introductions: true, requests: [], received: [], made: [], arrived: [], given: [], meetings: [], ended: {}, ...data.referrals });
  const personOf = (key) => data.people[key], linkedTo = (key) => isLinked(personOf(key)) && !personOf(key).left, over = (at) => Date.now() - at >= lasts;
  const changed = (one, more) => Object.assign(one, more, { changed: Date.now() });
  const without = (list, test) => list.filter((one) => !test(one));
  const timeOf = (at) => (Number.isFinite(at) ? Math.min(at, Date.now()) : Date.now());

  function send(key, value) {
    const person = personOf(key);
    if (!linkedTo(key)) return;
    person.refers = [...(person.refers ?? []), { id: randomUUID(), value: { ask: "referral", ...value }, at: Date.now() }].slice(-QUEUED_MOST);
    setTimeout(deliver, 0, key);
  }
  function end(key, id) {
    const mine = Object.entries((kept.ended[key] = { ...kept.ended[key], [id]: Date.now() }));
    kept.ended[key] = Object.fromEntries(mine.slice(-ENDED_MOST));
  }
  const isEnded = (key, id) => Boolean(kept.ended[key]?.[id]);
  const isOpen = (request) => !request.closed;
  const unanswered = (one) => one.state === "waiting" && !one.agreed;

  function stopMeeting(meeting) {
    kept.meetings = without(kept.meetings, (one) => one === meeting);
    dropVia(meeting.keys.pub);
    hurry();
  }
  function meet(by, call, more) {
    if (!isKey(call.code) || over(timeOf(call.at)) || isEnded(by, call.ref) || kept.meetings.some((one) => one.code === call.code) || kept.meetings.filter((one) => one.by === by).length >= MEETINGS_FROM_ONE) return;
    kept.meetings.unshift(begin({ id: call.ref, code: call.code, by, at: timeOf(call.at), ...more }));
    hurry();
  }
  async function found(meeting) {
    meeting.found ??= { topic: await wordsKey(meeting.code, "referral topic"), note: pairOfKeys(unb64(meeting.seed)), key: await wordsKey(meeting.code, "referral outline") };
    return meeting;
  }
  async function heard(session, meeting, pub, { name, text }, note) {
    if (!(await holds(meeting, pub, note)) || !kept.meetings.includes(meeting)) return;
    const { key } = note;
    if (data.blocked[key]) { meeting.on = false; save(); return hurry(); }
    if (key === meeting.by) return;
    if (linkedTo(key) && !meeting.key) meeting.key = key;
    if (!data.met[pub]) { data.met[pub] = key; hurry(); }
    meeting.met = true;
    if (!meeting.key && note.type === "met") { befriend(pub, key, { name, text }, note.visits); meeting.key = key; }
    save(); show();
    await leaveNote(session, pub);
    finish(meeting);
  }
  function finish(meeting) {
    const { key, code } = meeting;
    if (key && linkedTo(key) && isHere(key)) site.ask(key, { ask: "referral", kind: "known", code }).then(({ ok }) => { if (ok && linkedTo(key)) settle(meeting, key); }).catch(() => {});
  }
  function settle(meeting, key) {
    if (!kept.meetings.includes(meeting)) return;
    const { id, by, request, text, reason } = meeting, at = Date.now(), person = personOf(key), name = personOf(by)?.name ?? "";
    person.introduced = [...(person.introduced ?? []), { id, name, text, reason, at }].slice(-INTRODUCED_MOST);
    if (request) kept.given.unshift({ id, request, by, key, name: person.name, byName: name, reason, at, changed: at });
    else for (const one of kept.arrived) if (one.by === by && one.id === id) changed(one, { state: "accepted", key });
    send(by, { kind: "met", ref: id });
    stopMeeting(meeting);
    save(); show();
  }
  const arrived = (key) => kept.meetings.filter((one) => one.key === key).forEach(finish);

  const hearing = {
    request(key, { ref: id, text, at }) {
      const words = clip(text, REQUEST);
      if (!isId(id) || !words) return false;
      if (!kept.takes || personOf(key).stops?.requests || isEnded(key, id) || over(timeOf(at)) || kept.received.some((one) => one.from === key && one.id === id) || kept.received.filter((one) => one.from === key).length >= FROM_ONE) return true;
      kept.received.unshift({ id, from: key, text: words, at: timeOf(at), changed: Date.now() });
      return true;
    },
    close(key, { request }) {
      if (!isId(request)) return false;
      end(key, request);
      kept.received = without(kept.received, (one) => one.from === key && one.id === request);
      withdraw((one) => one.asker === key && one.request === request);
      return true;
    },
    introduce(key, { ref: id, text, name, reason, at }) {
      const words = clip(text, REQUEST), why = clip(reason, REASON);
      if (!isId(id) || !words || !why) return false;
      if (!kept.introductions || personOf(key).stops?.introductions || isEnded(key, id) || over(timeOf(at)) || kept.arrived.some((one) => one.by === key && one.id === id) || kept.arrived.filter((one) => one.by === key && one.state === "waiting").length >= UNANSWERED) return true;
      kept.arrived.unshift({ id, by: key, byName: personOf(key).name, asker: flat(name, 40), text: words, reason: why, at: timeOf(at), state: "waiting", changed: Date.now() });
      const old = kept.arrived.filter((one) => one.by === key).slice(keeps).filter((one) => !["waiting", "connecting"].includes(one.state));
      kept.arrived = without(kept.arrived, (one) => old.includes(one));
      return true;
    },
    withdraw(key, { ref: id }) {
      if (!isId(id)) return false;
      end(key, id);
      kept.arrived = without(kept.arrived, (one) => one.by === key && one.id === id && ["waiting", "connecting"].includes(one.state));
      return true;
    },
    answer(key, { ref: id, accepted }) {
      const one = kept.made.find((made) => made.to === key && made.id === id);
      if (!one || !unanswered(one)) return true;
      if (accepted !== true) return changed(one, { state: "declined" }), true;
      one.agreed = true;
      const code = randomBytes(32).toString("base64url"), { request, asker, reason, at } = one;
      send(key, { kind: "meet", ref: id, code, at });
      send(asker, { kind: "meet", ref: id, code, at, request, reason });
      return true;
    },
    meet(key, call) {
      if (!isId(call.ref)) return false;
      const mine = kept.arrived.find((one) => one.by === key && one.id === call.ref && one.state === "connecting"), request = kept.requests.find((one) => one.id === call.request && (isOpen(one) || (one.lapsed && !over(one.closed))) && one.to.includes(key));
      if (mine) meet(key, call, { text: mine.text, reason: mine.reason });
      else if (request && !kept.given.some((one) => one.by === key && one.id === call.ref) && [...kept.given, ...kept.meetings].filter((one) => one.by === key && one.request === request.id).length < GIVEN_FROM_ONE) meet(key, call, { request: request.id, text: request.text, reason: clip(call.reason, REASON) });
      return true;
    },
    met(key, { ref: id }) {
      const one = kept.made.find((made) => made.id === id && [made.to, made.asker].includes(key));
      if (one?.agreed && one.state === "waiting") changed(one, { state: "accepted" });
      return true;
    },
    known(key, { code }) {
      const meeting = kept.meetings.find((one) => one.code === code && one.by !== key);
      if (meeting) settle(meeting, key);
      return true;
    },
  };
  function hear(key, call) {
    const { kind } = call;
    if (!linkedTo(key) || !Object.hasOwn(hearing, kind)) return false;
    const ok = hearing[kind](key, call);
    save(); show();
    return ok;
  }

  function withdraw(test) {
    for (const one of kept.made) if (unanswered(one) && test(one)) { send(one.to, { kind: "withdraw", ref: one.id }); changed(one, { state: "none" }); }
  }
  function blocked(key) {
    kept.received = without(kept.received, (one) => one.from === key);
    kept.arrived = without(kept.arrived, (one) => one.by === key && ["waiting", "connecting"].includes(one.state));
    for (const meeting of kept.meetings.filter((one) => one.by === key)) stopMeeting(meeting);
    for (const meeting of kept.meetings.filter((one) => one.key === key)) { meeting.on = false; delete meeting.key; }
    for (const one of kept.made) if (one.to === key && unanswered(one)) changed(one, { state: "none" });
    withdraw((one) => one.asker === key);
    for (const request of kept.requests) request.to = without(request.to, (one) => one === key);
    delete kept.ended[key];
  }

  function close(request) {
    changed(request, { closed: Date.now() });
    for (const meeting of kept.meetings.filter((one) => one.request === request.id && !one.met)) stopMeeting(meeting);
  }
  function endOld() {
    let any = false;
    const mark = (one, more) => { changed(one, more); any = true; };
    for (const one of kept.requests) if (isOpen(one) && over(one.at)) mark(one, { closed: Date.now(), lapsed: true });
    for (const one of kept.made) if (one.state === "waiting" && over(one.at)) mark(one, { state: "none" });
    for (const one of kept.arrived) if (over(one.at)) { if (one.state === "waiting") mark(one, { state: "none" }); else if (one.state === "connecting") mark(one, { state: "apart" }); }
    for (const meeting of kept.meetings.filter((one) => over(one.at))) { stopMeeting(meeting); any = true; }
    const shorter = (name, test) => { const left = without(kept[name], test); if (left.length !== kept[name].length) { kept[name] = left; any = true; } };
    shorter("received", (one) => over(one.at));
    shorter("requests", (one) => one.closed && over(one.closed) && !kept.given.some((given) => given.request === one.id));
    for (const [key, ids] of Object.entries(kept.ended)) for (const [id, at] of Object.entries(ids)) if (over(at)) { delete ids[id]; if (!Object.keys(ids).length) delete kept.ended[key]; any = true; }
    for (const person of Object.values(data.people)) if (person.refers?.some((one) => over(one.at))) { person.refers = without(person.refers, (one) => over(one.at)); any = true; }
    return any;
  }

  const reading = new Set();
  function refreshPages() {
    for (const [key, person] of Object.entries(data.people)) {
      if (person.profile && !(person.shares && linkedTo(key))) { delete person.profile; save(); show(); }
      if (!person.shares || !linkedTo(key) || !isHere(key) || reading.has(key) || Date.now() - (person.profile?.at ?? 0) < refresh) continue;
      reading.add(key);
      askPage(key).then(({ ok, title, text }) => {
        if (personOf(key) !== person || !person.shares) return;
        person.profile = { ...(ok ? { title: flat(title, TITLE), text: clip(text, ABOUT) } : { title: "", text: "" }), at: Date.now() };
        save(); show();
      }).catch(() => {}).finally(() => setTimeout(() => reading.delete(key), Math.min(refresh, 60_000)).unref());
    }
  }

  const takesIntroductions = (key) => linkedTo(key) && personOf(key).takesReferrals?.introductions === true;
  const pastOf = (key) => { const all = kept.made.filter((one) => one.to === key), count = (test) => all.filter(test).length; return { made: all.length, accepted: count((one) => one.state === "accepted"), helpful: count((one) => one.mark === "helpful"), declined: count((one) => one.state === "declined") }; };
  const mayMeet = ({ id, from }) => Object.keys(data.people).filter((key) => key !== from && takesIntroductions(key) && !kept.made.some((one) => one.asker === from && one.request === id && one.to === key));
  function suggestions(request) {
    const people = mayMeet(request).map((key) => { const { name, note, profile, text } = personOf(key); return { key, name, note, title: profile?.title, about: profile?.text, ...pastOf(key) }; });
    return suggest({ text: request.text, people, request }).map((one) => { const { made, accepted } = pastOf(one.key); return { ...one, made, accepted }; });
  }
  const answerOf = (one) => ({ ...one, agreed: undefined, state: one.state });

  const act = {
    "referral-settings"({ requests, introductions }) {
      if (typeof requests === "boolean") kept.takes = requests;
      if (typeof introductions === "boolean" && introductions !== kept.introductions) { kept.introductions = introductions; site.helloAll(); }
    },
    "referral-stop"({ key, requests, introductions }) {
      const person = personOf(key) ?? refuse(404, "No such person"), stops = { ...person.stops };
      for (const [name, on] of Object.entries({ requests, introductions })) if (typeof on === "boolean") { if (on) stops[name] = true; else delete stops[name]; }
      if (Object.keys(stops).length) person.stops = stops; else delete person.stops;
    },
    "referral-ask"({ text, to }) {
      const words = clip(text, REQUEST) || refuse(400, "Say what you're looking for");
      const all = to === undefined ? Object.keys(data.people).filter((key) => linkedTo(key) && personOf(key).takesReferrals) : Array.isArray(to) ? [...new Set(to)] : [];
      if (!all.length) refuse(400, to === undefined ? "None of your connections can receive requests yet" : "Choose who to ask");
      for (const key of all) if (!linkedTo(key)) refuse(404, "No such person"); else if (!personOf(key).takesReferrals) refuse(409, `${personOf(key).name || "Someone"} can't receive requests`);
      if (kept.requests.filter(isOpen).length >= OPEN_MOST) refuse(400, `Up to ${OPEN_MOST} requests at once. Close one first`);
      const one = { id: randomUUID(), text: words, to: all, at: Date.now(), changed: Date.now() };
      kept.requests.unshift(one);
      for (const key of all) send(key, { kind: "request", ref: one.id, text: words, at: one.at });
    },
    "referral-close"({ id }) {
      const one = kept.requests.find((request) => request.id === id && isOpen(request)) ?? refuse(404, "That request has closed");
      close(one);
      for (const key of one.to) send(key, { kind: "close", request: id });
    },
    "referral-away"({ from, id }) { changed(requestFrom(from, id), { away: true }); },
    "referral-introduce"({ from, id, to, reason }) {
      const request = requestFrom(from, id), why = clip(reason, REASON) || refuse(400, "Say why you thought of them");
      if (to === from) refuse(400, "Choose someone else");
      if (!linkedTo(to)) refuse(404, "No such person");
      if (kept.made.some((one) => one.asker === from && one.request === id && one.to === to)) refuse(409, "You've already introduced them");
      if (!takesIntroductions(to)) refuse(409, `${personOf(to).name || "Someone"} isn't taking introductions`);
      const at = Date.now(), one = { id: randomUUID(), request: id, asker: from, askerName: personOf(from).name, to, toName: personOf(to).name, text: request.text, reason: why, at, state: "waiting", changed: at };
      kept.made.unshift(one);
      send(to, { kind: "introduce", ref: one.id, text: one.text, name: one.askerName, reason: why, at });
    },
    "referral-answer"({ by, id, accepted }) {
      const one = kept.arrived.find((x) => x.by === by && x.id === id && x.state === "waiting") ?? refuse(404, "That introduction has ended");
      changed(one, { state: accepted === true ? "connecting" : "declined" });
      send(by, { kind: "answer", ref: id, accepted: accepted === true });
    },
    "referral-mark"({ id, mark }) {
      const one = kept.made.find((x) => x.id === id && x.state === "accepted") ?? refuse(404, "No such introduction");
      if (!["helpful", "not", null].includes(mark)) refuse(400, "Choose Helpful or Not helpful");
      changed(one, { mark: mark ?? undefined });
    },
    "referral-delete"({ id }) {
      if (!kept.made.some((one) => one.id === id)) refuse(404, "No such introduction");
      withdraw((one) => one.id === id);
      kept.made = without(kept.made, (one) => one.id === id);
    },
  };
  const requestFrom = (from, id) => kept.received.find((one) => one.from === from && one.id === id) ?? refuse(404, "That request has closed");

  for (const meeting of kept.meetings) if (!meeting.keys) begin(meeting);
  return {
    hear, heard, blocked, arrived,
    acts: (action) => Object.hasOwn(act, action),
    act: (action, ask) => act[action](ask),
    hello: () => ({ referrals: { introductions: kept.introductions } }),
    greeted(key, { referrals }) { const person = personOf(key); if (referrals && typeof referrals === "object") person.takesReferrals = { introductions: referrals.introductions === true }; else delete person.takesReferrals; if (!person.shares) delete person.profile; },
    lookings: () => kept.meetings.filter((one) => one.on).slice(0, LOOKED_FOR).map((one) => Object.assign(one, { word: null, meets: true })),
    ready: found,
    queued: (key) => personOf(key)?.refers ?? [],
    got(key, id) { const person = personOf(key), left = without(person?.refers ?? [], (one) => one.id === id); if (!person?.refers || left.length === person.refers.length) return false; if (left.length) person.refers = left; else delete person.refers; return true; },
    tend() { refreshPages(); if (endOld()) { save(); show(); } },
    view: () => ({
      requests: kept.takes, introductions: kept.introductions,
      asked: kept.requests.map(({ id, text, to, at, closed, changed }) => ({ id, text, to, at, changed, ...(closed && { closed }), given: kept.given.filter((one) => one.request === id).map(({ id, by, byName, key, name, reason, at }) => ({ id, by, byName, key, name, reason, at })) })).filter((one) => !one.closed || one.given.length),
      received: kept.received.map((one) => ({ ...one, name: personOf(one.from)?.name ?? "", suggested: one.away ? [] : suggestions(one) })),
      made: kept.made.map(answerOf),
      arrived: kept.arrived,
    }),
    news: () => kept.arrived.filter((one) => one.state === "waiting").length + kept.received.filter((one) => !one.away && !kept.made.some((made) => made.asker === one.from && made.request === one.id)).length,
  };
}
