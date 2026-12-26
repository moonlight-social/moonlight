const ENDED = { approved: "Approved", declined: "Declined", expired: "Expired", changed: "Changed since it was asked", failed: "Didn't work", running: "Working…" };

export function aiOn({ h, ico, own, star, btn, round, avatar, two, many, copyKey, sizeOf, act, call, plain, tiny, hold, nameOf, ui, state, render, alertNow, opened }) {
  const inside = h("div", { class: "requests" }), sheet = h("dialog", { class: "asks", "aria-label": "Your AI asks", tabIndex: -1 }, h("header", {}, h("h2", { text: "Your AI asks" }), round("close", "Close", () => sheet.close(), "bare")), inside);
  const pill = h("button", { type: "button", class: "asked", hidden: true, onclick: open }, own("star", star), "Your AI asks", h("span", { class: "badge" }));
  const cards = new Map(), told = new Set();
  document.body.append(sheet);
  sheet.addEventListener("close", clear);
  function alert() {
    for (const one of waiting()) if (!told.has(one.id)) { told.add(one.id); if (document.hidden && ui.alerts && "Notification" in window && Notification.permission === "granted") alertNow("ai", one.id, `Your AI asks: ${one.card.title}`); }
  }
  const requests = () => state()?.ai?.requests ?? [], waiting = () => requests().filter((one) => one.state === "waiting");
  function clear() {
    for (const card of cards.values()) if (card.url) URL.revokeObjectURL(card.url);
    cards.clear();
    inside.replaceChildren();
  }
  function open() {
    clear();
    draw(true);
    if (!cards.size) return;
    sheet.showModal();
    sheet.focus();
    opened();
  }
  const base64 = async (blob) => (await new Promise((done) => { const reader = new FileReader(); reader.onload = () => done(reader.result); reader.readAsDataURL(blob); })).split(",")[1];

  async function approve(card) {
    const { one } = card, say = async (more = {}) => { const r = await call("ai-approve", { id: one.id, ...more }), answer = await r.json(); card.error = r.ok ? "" : answer.error; return r.ok; };
    Object.assign(card, { busy: true, error: "" });
    fill(card);
    try {
      if (one.card.call) { sheet.close(); await hold(say); return; }
      const more = {};
      if (one.file?.picture) {
        const clean = card.blob && (await plain(card.blob));
        if (!clean) throw new Error("That photo can't be opened");
        if (one.picture) more.picture = await base64(clean);
        else {
          const r = await call("media", clean, "image/jpeg"), answer = await r.json();
          if (!r.ok) throw new Error(answer.error);
          more.media = answer.id;
        }
      }
      if (one.card.paid && one.file && card.url) more.preview = await tiny({ outUrl: card.url, video: one.file.video });
      await say(more);
    } catch (e) { card.error = e instanceof TypeError ? "Moonlight isn't answering" : e.message; }
    card.busy = false;
    fill(card);
  }
  async function decline(card) {
    card.busy = true;
    fill(card);
    await call("ai-decline", { id: card.one.id }).catch(() => {});
    card.busy = false;
    fill(card);
  }

  const words = (label, text, cls = "") => h("div", { class: `said ${cls}` }, label ? h("span", { class: "tiny soft", text: label }) : null, h("p", { text }));
  function fileOf(card) {
    const { file } = card.one, shown = file.picture || file.video;
    const stage = shown ? h("div", { class: "still" }) : null;
    if (shown) call("ai-file", { id: card.one.id }).then(async (r) => {
      if (!r.ok) return;
      card.blob = await r.blob();
      card.url = URL.createObjectURL(card.blob);
      stage.append(file.picture ? h("img", { src: card.url, alt: file.name }) : h("video", { src: card.url, controls: true, muted: true, playsInline: true }));
      fill(card);
    }, () => {});
    return h("div", { class: "given" }, stage, h("div", { class: "file" }, ico(file.picture ? "photo" : file.video ? "video" : "file", 24), h("div", { class: "grow" }, h("strong", { class: "any", text: file.name }), h("small", { class: "any soft", text: `${file.folder} · ${sizeOf(file.size)}` }), file.details ? h("small", { class: "soft", text: "Keeps hidden details, such as location" }) : null)));
  }
  function make(one) {
    const { card: { title, to, rows, text, was, quote, about } } = one, card = { one, busy: false, error: "", foot: h("div", { class: "foot" }) };
    const person = to?.key && [...state().people, ...state().sites, ...state().groups].find((p) => (p.key ?? p.id) === to.key);
    card.root = h("article", { class: "request", "aria-label": title }, h("h3", { text: title }),
      to ? h("div", { class: "who" }, avatar(person ?? { key: to.key ?? to.name, name: to.name, group: to.group }, true), h("span", { class: "grow any" }, h("strong", { text: to.name }), to.username ? h("small", { class: "soft", text: to.username }) : null)) : null,
      about ? words("", about, "theirs") : null,
      quote ? words(quote.from, quote.text, "theirs") : null,
      was ? words("Now", was, "theirs") : null,
      text ? words(was ? "Becomes" : "", text) : null,
      one.file ? fileOf(card) : null,
      rows.length ? h("dl", {}, rows.map(([label, next, before]) => h("div", {}, h("dt", { text: label }), h("dd", {}, before === undefined ? null : [h("s", { class: "soft", text: before }), " "], h("span", { text: next }))))) : null, card.foot);
    return card;
  }
  function fill(card) {
    const { one, busy, error } = card, live = one.state === "waiting", needs = one.file?.picture && !card.blob, away = one.here && state().phone;
    card.root.toggleAttribute("data-ended", !live);
    card.foot.replaceChildren(...[
      error || (one.why && !live) ? h("p", { class: "wrong", role: "alert", text: error || one.why }) : null,
      live ? away ? h("span", { class: "small soft", text: "Do this on your computer" }) : h("button", { type: "button", class: `btn ${one.card.danger ? "" : "red"}`, disabled: busy || needs, text: busy ? "Working…" : "Approve", onclick: () => approve(card) }) : null,
      live ? h("button", { type: "button", class: "btn", disabled: busy, text: "Decline", onclick: () => decline(card) }) : null,
      live || one.why ? null : h("span", { class: "small soft", role: "status", text: ENDED[one.state] ?? "Ended" }),
      one.url ? h("a", { class: "btn red", href: one.url, target: "_blank", rel: "noopener noreferrer", text: "Open Stripe" }) : null,
      one.folder ? h("span", { class: "small soft any", text: one.folder }) : null].filter(Boolean));
  }
  function draw(opening = false) {
    alert();
    const count = String(waiting().length);
    pill.hidden = count === "0";
    if (pill.lastChild.textContent !== count) pill.lastChild.textContent = count;
    if (!opening && !sheet.open) return;
    for (const one of waiting()) if (!cards.has(one.id)) { const card = make(one); cards.set(one.id, card); inside.append(card.root); fill(card); }
    for (const card of cards.values()) {
      const one = requests().find((x) => x.id === card.one.id) ?? (["waiting", "running"].includes(card.one.state) ? { ...card.one, state: "ended" } : card.one);
      if (JSON.stringify(one) === JSON.stringify(card.one)) continue;
      card.one = one;
      fill(card);
    }
  }

  const leftOut = (key) => state().ai.out.includes(key), leave = (key, on) => act("ai-leave-out", { key, on });
  function section() {
    const { ai, phone, people, groups, sites } = state();
    if (phone) return null;
    const line = (label, text) => h("div", { class: "col" }, h("p", { class: "small soft", text: label }), h("div", { class: "cmd" }, h("code", { text }), copyKey(text)));
    const all = ai.on ? [...groups, ...people.filter((p) => !p.follower || leftOut(p.key)), ...sites] : [], out = all.filter((p) => leftOut(p.key ?? p.id)).length;
    return [
      h("label", {}, two("AI access", "What it reads goes to the company that runs it"), h("input", { type: "checkbox", checked: ai.on, onchange: (e) => act("ai-switch", { on: e.target.checked }) })),
      ...(ai.on ? [line("Claude Code, in a terminal", ai.lines.code), line("Claude desktop app, in Settings > Developer > Edit Config", ai.lines.app),
        h("label", {}, two("Messages and posts without asking", "Words only. Files still ask"), h("input", { type: "checkbox", checked: ai.free, onchange: (e) => act("ai-free", { on: e.target.checked }) })),
        h("div", {}, two("Left out", out ? many(out, "conversation") : "No conversations"), all.length ? btn(ui.aiPick ? "Done" : "Choose", () => { ui.aiPick = !ui.aiPick; render(); }) : null),
        ...(ui.aiPick ? all.map((p) => { const key = p.key ?? p.id; return h("label", { class: "pick" }, avatar({ ...p, key, group: Boolean(p.id) }, true), h("span", { class: "grow any", text: p.id ? p.name : nameOf(p) }), h("input", { type: "checkbox", checked: leftOut(key), onchange: (e) => leave(key, e.target.checked) })); }) : [])] : []),
    ];
  }
  return {
    pill, draw, section,
    tick: (key) => (state().ai.on && !state().phone ? h("label", { class: "check" }, h("input", { type: "checkbox", checked: leftOut(key), onchange: (e) => leave(key, e.target.checked) }), "Leave out of AI access") : null),
  };
}
