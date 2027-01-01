const REQUEST = 300, REASON = 500, STATES = { waiting: "Waiting", accepted: "Accepted", declined: "Declined", none: "No answer", connecting: "Accepted, waiting to connect", apart: "Accepted, never connected" };
const LASTS = 30 * 864e5;

export function referralsOn({ h, ico, btn, round, avatar, act, go, dayOf, nameOf, personOf, linked, alertNow, ui, state, render }) {
  const view = () => state().referrals, form = () => ui.referring ?? {};
  const open = (to) => { ui.referring = to; render(); };
  const takes = (p) => p.takesReferrals?.introductions === true;
  const face = (key, name) => avatar(personOf(key) ?? { key, name }, true);
  const called = (key, name) => (personOf(key) ? nameOf(personOf(key)) : name || "Someone");
  const quote = (label, text) => h("div", { class: "says" }, h("span", { class: "tiny soft", text: label }), h("p", { class: "any", text }));
  const words = (keep, most, label, more) => h("textarea", { "data-keep": keep, name: "words", rows: 3, maxLength: most, required: true, "aria-label": label, ...more });
  const sent = async (e, action, body) => { e.preventDefault(); if (await act(action, { ...body, ...(action === "referral-ask" ? { text: e.target.words.value } : { reason: e.target.words.value }) })) open(null); };
  const madeFor = (one) => view().made.filter((made) => made.asker === one.from && made.request === one.id);

  function asking() {
    const { to = null } = form(), all = linked(), choose = (next) => open({ ask: true, to: next });
    return h("form", { class: "referral", onsubmit: (e) => sent(e, "referral-ask", to ? { to } : {}) },
      words("referral-ask", REQUEST, "What are you looking for?", { placeholder: "What are you looking for?" }),
      h("div", { class: "seg", role: "group", "aria-label": "Who to ask" }, [["All connections", null], ["Choose", to ?? []]].map(([label, next]) => h("button", { type: "button", "aria-pressed": String(Boolean(next) === Boolean(to)), text: label, onclick: () => choose(next) }))),
      to ? h("div", { class: "picks" }, all.map((p) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: to.includes(p.key), disabled: !p.takesReferrals, onchange: (e) => choose(e.target.checked ? [...to, p.key] : to.filter((key) => key !== p.key)) }), h("span", { class: "grow" }, nameOf(p), p.takesReferrals ? null : [h("br"), h("span", { class: "small soft", text: "Can't receive requests" })])))) : null,
      h("p", { class: "small soft", text: "A connection may show your name and request to the person they introduce" }),
      h("div", { class: "acts" }, h("button", { class: "btn red", text: "Send", disabled: Boolean(to && !to.length) }), btn("Cancel", () => open(null))));
  }

  function introducing(one) {
    const { to, says } = form(), asker = called(one.from, one.name), free = linked().filter((p) => p.key !== one.from && takes(p) && !madeFor(one).some((made) => made.to === p.key)), person = personOf(to), starter = says || person?.text, keep = `referral-why ${one.from} ${one.id}`;
    const pick = h("select", { "aria-label": "Who to introduce", required: true, onchange: (e) => open({ ...form(), to: e.target.value, says: one.suggested.find((x) => x.key === e.target.value)?.says }) }, h("option", { value: "", text: "Choose a person", selected: !to }), free.map((p) => h("option", { value: p.key, text: nameOf(p), selected: p.key === to })));
    return h("form", { class: "why", onsubmit: (e) => sent(e, "referral-introduce", { from: one.from, id: one.id, to }) },
      free.length ? pick : h("p", { class: "small soft", text: "Nobody else can be introduced" }),
      person ? [
        words(keep, REASON, `Why ${nameOf(person)}?`, { placeholder: `Why ${nameOf(person)}?` }),
        starter ? h("button", { type: "button", class: "link", text: "Use their profile", onclick: () => { const box = [...document.querySelectorAll("[data-keep]")].find((x) => x.dataset.keep === keep); box.value = starter; box.focus(); } }) : null,
        h("p", { class: "small soft", text: `${asker} and ${nameOf(person)} will both read this` })] : null,
      h("div", { class: "acts" }, person ? h("button", { class: "btn red", text: `Introduce ${nameOf(person)}` }) : null, btn("Cancel", () => open(null))));
  }

  function request(one) {
    const asker = called(one.from, one.name), mine = form().request === `${one.from} ${one.id}`, start = (more) => open({ request: `${one.from} ${one.id}`, ...more }), made = madeFor(one);
    return h("section", { class: "referral", "aria-label": `${asker}'s request` },
      h("div", { class: "who" }, face(one.from, one.name), h("span", { class: "grow" }, h("strong", { text: asker }), " is looking for", h("br"), h("span", { class: "tiny soft", text: dayOf(one.at) }))),
      h("p", { class: "wanted any", text: one.text }),
      mine ? introducing(one) : [
        one.suggested.length ? h("h3", { class: "small soft", text: "Suggested" }) : null,
        one.suggested.map((x) => h("div", { class: "suggested" }, face(x.key), h("div", { class: "grow" }, h("strong", { text: called(x.key) }),
          x.says ? quote("They say", x.says) : null, x.note ? quote("You say", x.note) : null,
          x.made ? h("p", { class: "tiny soft", text: `Introduced ${x.made === 1 ? "once" : `${x.made} times`}, accepted ${x.accepted}` }) : null), btn("Introduce", () => start({ to: x.key, says: x.says })))),
        made.map((x) => h("p", { class: "small soft", text: `${called(x.to, x.toName)}: ${STATES[x.state]}` })),
        h("div", { class: "acts" }, btn("Someone else", () => start({})), btn("Not now", () => act("referral-away", { from: one.from, id: one.id })))].flat());
  }

  function arrived(one) {
    const by = called(one.by, one.byName), asker = one.asker || "Someone", answer = (accepted) => act("referral-answer", { by: one.by, id: one.id, accepted });
    return h("section", { class: "referral", "aria-label": `Introduction to ${asker}` },
      h("div", { class: "who" }, face(one.by, one.byName), h("span", { class: "grow" }, h("strong", { text: by }), " would like to introduce you to ", h("strong", { text: asker }), h("br"), h("span", { class: "tiny soft", text: dayOf(one.at) }))),
      quote(`${asker} is looking for`, one.text), quote(`${by} says`, one.reason),
      one.state === "waiting" ? [h("div", { class: "acts" }, btn("Accept", () => answer(true), "red"), btn("Decline", () => answer(false))), h("p", { class: "small soft", text: `Only ${by} is told if you decline` })]
        : h("p", { class: "small soft", role: "status", text: STATES[one.state] }));
  }
  const past = (one) => h("div", { class: "plain" }, h("span", { class: "grow" }, h("strong", { text: one.asker || "Someone" }), h("br"), h("span", { class: "small soft", text: `${called(one.by, one.byName)} · ${STATES[one.state]} · ${dayOf(one.at)}` })), one.key && personOf(one.key) ? round("messages", "Message", () => go("chat", one.key)) : null);

  const asked = (one) => h("section", { class: "referral", "aria-label": "Your request" },
    h("p", { class: "wanted any", text: one.text }),
    h("div", { class: "head" }, h("span", { class: "small soft", text: one.closed ? "Closed" : `Open until ${new Date(one.at + LASTS).toLocaleDateString([], { day: "numeric", month: "short" })}` }), one.closed ? null : btn("Close", () => act("referral-close", { id: one.id }))),
    one.given.map((x) => h("button", { type: "button", class: "plain", onclick: () => go("chat", x.key) }, face(x.key, x.name), h("span", { class: "grow" }, h("strong", { text: called(x.key, x.name) }), h("br"), h("span", { class: "small soft", text: `Introduced by ${called(x.by, x.byName)}` })))));

  const seg = (one) => h("div", { class: "seg", role: "group", "aria-label": "How it went" }, [["helpful", "Helpful"], ["not", "Not helpful"]].map(([mark, label]) => h("button", { type: "button", "aria-pressed": String(one.mark === mark), text: label, onclick: () => act("referral-mark", { id: one.id, mark: one.mark === mark ? null : mark }) })));
  const made = (one) => h("section", { class: "referral", "aria-label": `${called(one.to, one.toName)} to ${called(one.asker, one.askerName)}` },
    h("div", { class: "head" }, h("span", { class: "grow" }, h("strong", { text: called(one.to, one.toName) }), " to ", h("strong", { text: called(one.asker, one.askerName) }), h("br"), h("span", { class: "small soft", text: `${STATES[one.state]} · ${dayOf(one.at)}` })), ui.deleting === one.id ? null : round("trash", "Delete", () => { ui.deleting = one.id; render(); }, "bare")),
    ui.deleting === one.id ? h("div", { class: "acts" }, btn("Delete", () => { ui.deleting = null; act("referral-delete", { id: one.id }); }, "red"), btn("Cancel", () => { ui.deleting = null; render(); })) : null,
    quote("Request", one.text), quote("You said", one.reason), one.state === "accepted" ? seg(one) : null);

  const part = (title, list, draw) => (list.length ? h("section", { class: "sec", style: "gap:10px" }, h("h2", { text: title }), list.map(draw)) : null);
  function screen() {
    const { received, asked: mine, made: done, arrived: all } = view(), live = all.filter((one) => ["waiting", "connecting"].includes(one.state)), over = all.filter((one) => !live.includes(one)), requests = received.filter((one) => !one.away);
    return h("div", { class: "main" }, h("div", { class: "pad" },
      h("div", { class: "head" }, h("h1", { text: "Referrals" }), form().ask ? null : btn("Ask", () => open({ ask: true }), "red")),
      form().ask ? asking() : null,
      part("Requests", requests, request),
      live.length || over.length ? h("section", { class: "sec", style: "gap:10px" }, h("h2", { text: "Introductions to you" }), live.map(arrived), over.map(past)) : null,
      part("Your requests", mine, asked),
      part("People you introduced", done, made),
      requests.length || all.length || mine.length || done.length || form().ask ? null : h("p", { class: "small soft", text: "No requests yet" })));
  }

  const record = (key) => view().made.filter((one) => one.to === key).slice(0, 5).map((one) => h("p", { class: "small soft memo", text: `To ${called(one.asker, one.askerName)} · ${one.mark === "helpful" ? "Helpful" : one.mark === "not" ? "Not helpful" : STATES[one.state]} · ${dayOf(one.at)}` }));
  const inChat = (one) => h("div", { class: "referral met" }, h("span", { class: "tiny soft", text: `Introduced by ${one.name || "Someone"} · ${dayOf(one.at)}` }), quote("Request", one.text), one.reason ? quote(`${one.name || "Someone"} says`, one.reason) : null);
  const stops = (p) => [["requests", `Requests from ${nameOf(p)}`], ["introductions", `Introductions from ${nameOf(p)}`]].map(([name, label]) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: !p.stops?.[name], onchange: (e) => act("referral-stop", { key: p.key, [name]: !e.target.checked }) }), label));
  const setting = (two) => [["requests", "Receive requests"], ["introductions", "Receive introductions"]].map(([name, label]) => h("label", {}, two(label), h("input", { type: "checkbox", checked: view()[name], onchange: (e) => act("referral-settings", { [name]: e.target.checked }) })));

  let known = null;
  function hear(alerts) {
    const { received, arrived: all } = view(), now = new Map([...received.map((one) => [`${one.from} ${one.id}`, { title: `Request from ${called(one.from, one.name)}`, state: "" }]), ...all.map((one) => [`${one.by} ${one.id}`, { title: `Introduction from ${called(one.by, one.byName)}`, state: one.state, key: one.key }])]);
    const met = known && [...now].find(([id, one]) => one.state === "accepted" && known.get(id)?.state === "connecting")?.[1].key;
    if (known && alerts) for (const [id, { title }] of now) if (!known.has(id) && (document.hidden || state().route !== "referrals")) alertNow(`referral ${id}`, id, title);
    known = now;
    return met;
  }
  return { screen, record, inChat, stops, setting, hear, news: () => state().referralNews ?? 0 };
}
