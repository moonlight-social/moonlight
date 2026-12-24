const HERE = ["localhost", "127.0.0.1"].includes(location.hostname);
const COMPUTER = HERE ? "this computer" : "your computer";
const given = new URLSearchParams(location.hash.slice(1)).get("key");
if (given) { localStorage.setItem("key", given); history.replaceState(null, "", "/"); }
addEventListener("hashchange", () => { if (location.hash.startsWith("#key=")) location.reload(); });
const call = (action, body, type) => fetch(`/api/${action}`, {
  method: body === undefined ? "GET" : "POST",
  headers: { authorization: `Bearer ${localStorage.getItem("key")}`, ...(type && { "content-type": type }) },
  body: body === undefined ? undefined : type ? body : JSON.stringify(body),
});

let s = null, route = { name: "messages" }, last = "", gate = null, lost = "";
const ui = { note: "", search: "", menu: false, blocking: false, editPage: false, who: false, editWords: false, editName: false, theirs: {}, mine: null, hadCode: false, alerts: localStorage.getItem("alerts") === "1" };

async function act(action, body, type) {
  const r = await call(action, body, type);
  ui.note = r.ok ? "" : (await r.json()).error;
  render();
  return r.ok;
}
function go(name, key) {
  route = { name, key };
  Object.assign(ui, { note: "", menu: false, blocking: false, editPage: false, who: false, editName: false });
  history.pushState(route, "");
  render();
}
addEventListener("popstate", (e) => { route = e.state ?? { name: "messages" }; render(); });

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const own = (cls, html) => { const e = h("span", { class: cls, "aria-hidden": "true" }); e.innerHTML = html; return e; };
const PATHS = {
  messages: '<path d="M4 5h16v11H9l-5 4z"/>', pages: '<path d="M6 3h9l4 4v14H6zM15 3v4h4"/>', find: '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', send: '<path d="M4 12l16-8-6 16-3-7z"/>', plus: '<path d="M12 5v14M5 12h14"/>', more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
};
const ico = (name, size = 22) => own("ico", `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`);
const MOONS = {
  open: '<circle cx="12" cy="12" r="9" fill="#eaf7f6"/>',
  met: '<circle cx="12" cy="12" r="9" fill="none" stroke="#eaf7f6" stroke-width="1.5"/><path d="M12 3a9 9 0 0 1 0 18z" fill="#eaf7f6"/>',
  hidden: '<circle cx="12" cy="12" r="9" fill="none" stroke="#a9cdd0" stroke-width="1.5"/>',
};
const moon = (kind, size = 22) => own("ico", `<svg width="${size}" height="${size}" viewBox="0 0 24 24">${MOONS[kind]}</svg>`);
const SKY = {
  open: '<circle cx="170" cy="110" r="92" fill="#eaf7f6" opacity=".1"/><circle cx="170" cy="110" r="62" fill="#eaf7f6"/><circle cx="152" cy="96" r="14" fill="#cfe9ea" opacity=".6"/><circle cx="188" cy="128" r="9" fill="#cfe9ea" opacity=".6"/>',
  met: '<circle cx="170" cy="110" r="92" fill="#eaf7f6" opacity=".06"/><circle cx="170" cy="110" r="61" fill="#0e3a46" stroke="#eaf7f6" stroke-width="1.5"/><path d="M170 48a62 62 0 0 1 0 124z" fill="#eaf7f6"/>',
  hidden: '<circle cx="170" cy="110" r="61" fill="#0e3a46" stroke="#a9cdd0" stroke-width="1.5" stroke-dasharray="4 6"/>',
};
const PETALS = [[60, 70, 30, "#d81f4a"], [120, 150, -20, "#ff5c7a"], [40, 200, 50, "#d81f4a"], [200, 215, -35, "#ff5c7a"], [330, 230, 25, "#d81f4a"], [95, 285, 15, "#b3173c"], [285, 300, -10, "#d81f4a"], [150, 310, 40, "#ff5c7a"]];
const LEAVES = [[300, 34, 26, "#b3173c"], [338, 52, 30, "#d81f4a"], [372, 30, 28, "#e8345c"], [262, 20, 18, "#d81f4a"], [356, 92, 20, "#b3173c"], [384, 74, 22, "#e8345c"], [322, 12, 20, "#e8345c"], [390, 120, 14, "#d81f4a"]];
const scene = (cls, sky = "open") => own(`art ${cls}`, `<svg viewBox="0 0 390 340" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d3642"/><stop offset="1" stop-color="#2a7480"/></linearGradient></defs>
<rect width="390" height="340" fill="url(#sky)"/>${SKY[sky]}
<path d="M0 210L50 120l34 44 34-26 50 48 38-34 44 58H0z" fill="#1f6370"/><path d="M390 215l-46-96-30 50-36-40-48 86z" fill="#1a5764"/>
<path d="M0 235l40-60 30 30 26-22 50 52z" fill="#0f3d49"/><path d="M390 238l-40-50-34 34-22-14-30 30z" fill="#0f3d49"/>
<ellipse cx="195" cy="236" rx="230" ry="16" fill="#bfe6e6" opacity=".28"/><rect y="240" width="390" height="100" fill="#0c303a"/>
<ellipse cx="170" cy="282" rx="46" ry="34" fill="#eaf7f6" opacity="${sky === "open" ? ".22" : sky === "met" ? ".12" : ".04"}"/>
<path d="M110 268h110M90 290h170M130 312h90" stroke="#bfe6e6" stroke-width="1.2" opacity=".35"/>
<path d="M390 0C340 26 300 30 250 22M352 22c-6 30 4 54 26 76" stroke="#170f14" stroke-width="5" fill="none" stroke-linecap="round"/>
${LEAVES.map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join("")}${PETALS.map(([x, y, r, c]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.4" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`).join("")}</svg>`);

const btn = (label, run, cls = "") => h("button", { type: "button", class: `btn ${cls}`, text: label, onclick: run });
const round = (name, label, run, cls = "") => h("button", { type: "button", class: `round ${cls}`, "aria-label": label, onclick: run }, ico(name));
const field = (label, input) => h("label", { class: "field" }, label, input);
const COLOURS = ["#7a2740", "#1d5a66", "#35506e", "#2a6f6a", "#5a3a6b"];
const nameOf = (p) => p.name || "Someone you met";
function avatar(p, small) {
  const n = [...p.key].reduce((a, c) => a + c.charCodeAt(0), 0);
  return h("span", { class: `av ${small ? "s" : ""}`, style: `background:${COLOURS[n % COLOURS.length]}` }, p.name ? p.name[0].toUpperCase() : "?", h("i", { class: p.online ? "on" : "" }));
}
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dayOf = (at) => (sameDay(at, Date.now()) ? "Today" : sameDay(at, Date.now() - 864e5) ? "Yesterday" : new Date(at).toLocaleDateString([], { day: "numeric", month: "short" }));
const when = (at) => (sameDay(at, Date.now()) ? clock(at) : dayOf(at));

const mode = () => (s.hidden ? "hidden" : s.looking ? "open" : "met");
const MODES = { open: "Open to new people", met: "Visible to people you've met", hidden: "Hidden from everyone" };
const stateLine = () => (s.hidden || s.state === "online" ? "" : `Going online…${s.trouble ? ` ${s.trouble}. Trying again.` : ""}`);
const person = () => s.people.find((p) => p.key === route.key);
const unread = () => s.people.reduce((n, p) => n + p.unread, 0);
const SPLIT = ["messages", "chat"];

function nav() {
  const on = { chat: "messages", theirs: "pages" }[route.name] ?? route.name;
  const item = (name, label, icon, count) => h("button", { type: "button", "aria-current": on === name ? "page" : undefined, onclick: () => go(name) }, icon, h("span", { text: label }), count ? h("span", { class: "badge", text: String(count), "aria-label": `${count} new` }) : null);
  const settings = item("settings", "Settings", ico("gear"));
  settings.classList.add("wide");
  return h("nav", { "aria-label": "Main" }, item("messages", "Messages", ico("messages"), unread()), item("pages", "Pages", ico("pages")), item("find", "Find people", ico("find"), s.asking.length), h("span", { class: "gap" }), item("visibility", "Visibility", moon(mode())), settings);
}
const note = () => (ui.note || lost ? h("p", { class: "note", role: "status", text: ui.note || lost }) : null);

function listPane() {
  const q = ui.search.trim().toLowerCase();
  const people = s.people.filter((p) => !q || [nameOf(p), p.text, ...p.messages.map((m) => m.text)].some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => (b.messages.at(-1)?.at ?? 0) - (a.messages.at(-1)?.at ?? 0));
  return h("div", { class: "list" },
    h("div", { class: "pad", style: "padding-bottom:14px;gap:14px" },
      h("div", { class: "head" }, h("h1", { text: "Messages" }), round("plus", "Find people", () => go("find"), "red")),
      h("button", { type: "button", class: "chip", onclick: () => go("visibility") }, moon(mode(), 20), h("span", { class: "grow", text: stateLine() || MODES[mode()] }), h("span", { class: "go", text: "Change" })),
      h("input", { type: "search", "data-keep": "search", placeholder: "Search people and messages", "aria-label": "Search people and messages", value: ui.search, oninput: (e) => { ui.search = e.target.value; render(); } })),
    route.name === "messages" ? note() : null,
    s.asking.length ? h("button", { type: "button", class: "banner", onclick: () => go("find") }, h("span", { class: "grow" }, h("strong", { text: s.asking.length === 1 ? "1 person asked to meet you" : `${s.asking.length} people asked to meet you` }), h("br"), h("span", { class: "small", text: "They can't message you until you accept." })), h("span", { class: "go", text: "Review" })) : null,
    people.length ? h("div", { class: "rows" }, people.map((p) => {
      const m = p.messages.at(-1);
      return h("button", { type: "button", class: "row", "aria-current": route.key === p.key ? "true" : undefined, onclick: () => go("chat", p.key) }, avatar(p),
        h("span", { class: "grow" }, h("span", { class: "top" }, h("span", { class: "name", text: nameOf(p) }), m ? h("span", { class: "tiny soft", text: when(m.at) }) : null),
          h("span", { class: "line" }, h("span", { class: "last", text: m ? `${m.mine ? "You: " : ""}${m.text}` : p.text }), p.unread ? h("span", { class: "badge", text: String(p.unread) }) : null)));
    })) : h("div", { class: "empty" }, h("p", { text: q ? "Nothing matches." : "No one yet. When you meet someone, your conversation appears here." }), q ? null : btn("Find people", () => go("find"), "red")));
}

function chat() {
  const p = person();
  if (!p) return h("div", { class: "main" }, h("div", { class: "empty" }, h("p", { text: "This conversation has gone." }), btn("Back to messages", () => go("messages"))));
  const them = nameOf(p), kids = [];
  p.messages.forEach((m, i) => {
    if (!i || !sameDay(m.at, p.messages[i - 1].at)) kids.push(h("span", { class: "day", text: dayOf(m.at) }));
    kids.push(h("div", { class: `bub ${m.mine ? "mine" : ""}`, title: clock(m.at), text: m.text }));
    if (m.waiting) kids.push(h("span", { class: "held", text: p.online ? "Sending" : `Waiting on ${COMPUTER} until ${them} is back online` }));
  });
  if (!kids.length) kids.push(h("span", { class: "day", text: `You met through this profile: ${p.text}` }));
  const input = h("input", { type: "text", "data-keep": `say ${p.key}`, maxLength: 2000, placeholder: `Message ${them}`, "aria-label": "Message", autocomplete: "off" });
  const say = async (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; input.value = ""; if (!(await act("message", { key: p.key, text }))) input.value = text; document.querySelector(".composer input")?.focus(); };
  const block = (forget) => { act("block", { key: p.key, forget }); go("messages"); };
  return h("div", { class: "main" },
    h("header", { class: "chat-head" }, h("span", { class: "narrow" }, round("back", "Back to messages", () => go("messages"), "bare")), avatar(p, true),
      h("span", { class: "grow" }, h("strong", { text: them }), h("br"), h("span", { class: "tiny soft", text: p.online ? "Online now" : p.lastSeen ? `Offline since ${when(p.lastSeen)}. Messages wait for them.` : "Offline. Messages wait for them." })),
      h("button", { type: "button", class: "round", "aria-label": "More", "aria-expanded": String(ui.menu), onclick: () => { ui.menu = !ui.menu; ui.blocking = false; render(); } }, ico("more"))),
    ui.menu ? h("div", { class: "menu" },
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: p.mayPhoto, onchange: (e) => act("share", { key: p.key, on: e.target.checked }) }), `${them} can open my page`),
      h("div", { class: "acts" }, p.shares ? btn(`Open ${them}'s page`, () => go("theirs", p.key)) : null, ui.blocking ? null : btn("Block", () => { ui.blocking = true; render(); })),
      ui.blocking ? h("p", { class: "small", text: "Block them? You'll look offline to them, and they won't be told. They keep anything they've already seen. If you are open to new people again, they can still find your new profile under the same words." }) : null,
      ui.blocking ? h("div", { class: "acts" }, btn("Block and keep messages", () => block(false), "red"), btn("Block and delete messages", () => block(true), "red"), btn("Cancel", () => { ui.blocking = false; render(); })) : null) : null,
    note(),
    h("div", { class: "thread", "data-thread": p.key }, kids),
    h("form", { class: "composer", onsubmit: say }, input, h("button", { class: "round red", "aria-label": "Send" }, ico("send", 20))));
}

async function loadMine() {
  ui.mine = "loading";
  const r = await call("my-photo", {});
  ui.mine = r.ok ? URL.createObjectURL(await r.blob()) : "none";
  render();
}
function myPage() {
  if (s.hasPhoto && !ui.mine) loadMine();
  const open = s.people.filter((p) => p.mayPhoto).length;
  const cover = s.hasPhoto && ui.mine?.startsWith("blob:") ? h("img", { class: "cover", src: ui.mine, alt: "Your photo" }) : scene("");
  const form = () => {
    const title = h("input", { type: "text", "data-keep": "page-title", maxLength: 80, value: s.page.title }), text = h("textarea", { "data-keep": "page-text", rows: 6, maxLength: 5000, value: s.page.text });
    return h("form", { class: "in", onsubmit: async (e) => { e.preventDefault(); if (await act("page-save", { title: title.value, text: text.value })) { ui.editPage = false; render(); } } },
      field("Title", title), field("What you want to say", text),
      field(`Photo, a JPEG, PNG or WebP of up to 1 MB. It stays on ${COMPUTER}.`, h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", onchange: async (e) => { const f = e.target.files[0]; if (f && (await act("photo", f, f.type))) loadMine(); } })),
      h("div", { class: "acts" }, h("button", { class: "btn red", text: "Save" }), btn("Cancel", () => { ui.editPage = false; render(); })));
  };
  const who = () => h("div", { class: "in" }, h("p", { class: "small soft", text: "Tick the people who can open your page. They can open it only while you're both online." }),
    s.people.length ? s.people.map((p) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: p.mayPhoto, onchange: (e) => act("share", { key: p.key, on: e.target.checked }) }), nameOf(p))) : h("p", { class: "small", text: "You haven't met anyone yet." }),
    h("div", { class: "acts" }, btn("Done", () => { ui.who = false; render(); })));
  return h("section", { class: "card" }, cover, ui.editPage ? form() : ui.who ? who() : h("div", { class: "in" },
    h("div", {}, h("h2", { text: s.page.title || "Your page" }), h("p", { class: "small soft", style: "margin-top:4px", text: `${open === 1 ? "1 person" : `${open} people`} can open it, and only while you're visible.` })),
    s.page.text ? h("p", { class: "body", text: s.page.text }) : h("p", { class: "small soft", text: "Nothing on it yet." }),
    h("div", { class: "acts" }, btn("Edit", () => { ui.editPage = true; render(); }, "red"), btn("Who can open it", () => { ui.who = true; render(); }))));
}
function shared() {
  const list = s.people.filter((p) => p.shares);
  return h("section", {}, h("h2", { text: "Shared with you", style: "margin-bottom:8px" }),
    list.length ? list.map((p) => h("button", { type: "button", class: "plain", onclick: () => go("theirs", p.key) }, avatar(p), h("span", { class: "grow" }, h("strong", { text: `${nameOf(p)}'s page` }), h("br"), h("span", { class: "small soft", text: p.online ? "Online now" : "Offline. It opens when they're back." })))) : h("p", { class: "small soft", text: "Pages people share with you appear here." }));
}
const pages = () => h("div", { class: "main" }, h("div", { class: "pad" }, h("h1", { text: "Pages" }), note(), myPage(), shared()));

async function loadTheirs(key) {
  ui.theirs[key] = { loading: true }; render();
  const r = await call("their-page", { key });
  if (!r.ok) ui.theirs[key] = { error: (await r.json()).error };
  else {
    const page = await r.json(), photo = page.hasPhoto ? await call("their-photo", { key }) : null;
    ui.theirs[key] = { ...page, src: photo?.ok ? URL.createObjectURL(await photo.blob()) : null };
  }
  render();
}
function theirs() {
  const p = person(), page = p && ui.theirs[p.key];
  if (!p) return h("div", { class: "main" }, h("div", { class: "empty" }, btn("Back to pages", () => go("pages"))));
  return h("div", { class: "main" }, h("div", { class: "pad" },
    h("div", { class: "head left" }, round("back", "Back to pages", () => go("pages"), "bare"), h("h1", { text: `${nameOf(p)}'s page`, style: "font-size:26px" })),
    !page || page.loading ? h("p", { class: "soft", role: "status", text: `Opening it from ${nameOf(p)}'s computer…` })
      : page.error ? h("div", { class: "sec" }, h("p", { role: "status", text: page.error }), h("div", { class: "acts" }, btn("Try again", () => loadTheirs(p.key))))
        : h("section", { class: "card" }, page.src ? h("img", { class: "cover tall", src: page.src, alt: `${nameOf(p)}'s photo` }) : scene(""), h("div", { class: "in" }, h("h2", { text: page.title || "Untitled" }), h("p", { class: "body", text: page.text }), h("div", { class: "acts" }, btn("Open it again", () => loadTheirs(p.key)))))));
}

function find() {
  const form = () => h("form", { class: "sec", style: "gap:12px", onsubmit: async (e) => { e.preventDefault(); const d = new FormData(e.target); if (s.hidden) await call("hide", { on: false }); if (await act("look", { words: d.get("words"), text: d.get("text") })) { ui.editWords = false; render(); } } },
    field("Topic words, separated by commas", h("input", { type: "text", name: "words", "data-keep": "words", maxLength: 200, placeholder: "film photography, leeds", required: true, value: s.looking?.words ?? "" })),
    field("Your profile. Anyone with the same words can read it, so leave out your name.", h("textarea", { name: "text", "data-keep": "outline", rows: 2, maxLength: 280, required: true, value: s.looking?.text ?? "" })),
    h("div", { class: "acts" }, h("button", { class: "btn red", text: s.looking ? "Use these words" : "Start looking" }), s.looking ? btn("Cancel", () => { ui.editWords = false; render(); }) : null));
  const looking = () => [h("div", { class: "words" }, s.looking.words.split(",").map((w) => h("span", { class: "word", text: w.trim() })), btn("Change words", () => { ui.editWords = true; render(); }), btn("Stop looking", () => act("stop", {}))),
    h("p", { class: "small soft any", text: `Your profile: ${s.looking.text}` })];
  return h("div", { class: "main" }, h("div", { class: "pad" }, h("h1", { text: "Find people" }),
    h("p", { class: "small soft", text: "People who use the same topic words see your profile, and nothing else, until you both agree to meet." }), note(),
    s.hidden ? h("p", { class: "small", text: "You're hidden, so nobody can find you. Starting to look makes you visible again." }) : null,
    !s.looking || ui.editWords ? form() : looking(),
    s.asking.length ? h("section", { class: "sec", style: "gap:8px" }, h("h2", { text: "Asking to meet you" }), s.asking.map((o) => h("div", { class: "ask" }, h("p", { class: "grow any", text: o.text }), btn("Accept", () => act("accept", { pub: o.pub }), "red"), btn("No", () => act("decline", { pub: o.pub }))))) : null,
    s.looking ? h("section", {}, h("h2", { text: "Using your words now", style: "margin-bottom:6px" }),
      s.seen.length ? s.seen.map((o) => h("div", { class: "plain" }, h("p", { class: "grow any", text: o.text }), o.asked ? h("span", { class: "small soft", text: "Asked, waiting" }) : btn("Ask to meet", () => act("ask", { pub: o.pub }), "red"))) : h("p", { class: "small soft", text: stateLine() || "No one else is online under these words." })) : null));
}

function visibility() {
  const m = mode(), opt = (kind, title, text, run) => h("button", { type: "button", class: "opt", "aria-pressed": String(m === kind), onclick: run }, moon(kind, 28), h("span", { class: "grow" }, h("strong", { text: title }), h("br"), h("span", { class: "small soft", text })));
  const show = async () => { if (s.hidden) await act("hide", { on: false }); };
  return h("div", { class: "main side" },
    h("div", { style: "position:relative;flex:none" }, scene("hero", m), h("span", { class: "over r narrow" }, round("gear", "Settings", () => go("settings"), "dark"))),
    h("div", { class: "pad", style: "padding-top:14px;gap:8px" },
      h("div", {}, h("h1", { text: "Visibility" }), h("p", { class: "small soft", style: "margin:6px 0 4px", role: "status", text: stateLine() || `Everything stays on ${COMPUTER}. You choose who can reach it, and when.` })),
      note(),
      opt("open", "Open to new people", s.looking ? `People using "${s.looking.words.split(",").join(", ")}" can find your profile.` : "People using your topic words can find your profile.", async () => { await show(); if (!s.looking) { go("find"); ui.note = "Choose your topic words, so new people can find you."; render(); } }),
      opt("met", "People you've met", s.looking ? "Stops looking, and clears requests you haven't answered." : "They can message you and open what you share.", async () => { await show(); if (s.looking) act("stop", {}); }),
      opt("hidden", "Hidden", "Nobody can see or reach you. Messages wait.", () => act("hide", { on: true })),
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: s.broadcast, onchange: (e) => act("broadcast", { on: e.target.checked }) }), `Stay visible when I close Moonlight, while ${COMPUTER} is on and awake`)));
}

function settings() {
  const sec = (title, ...rows) => { const all = rows.flat().filter(Boolean); return all.length ? h("section", { class: "sec" }, h("h2", { class: "soft", text: title }), h("div", { class: "box" }, all)) : null; };
  const two = (title, text) => h("span", { class: "grow" }, h("span", { text: title, style: "font-weight:500" }), text ? h("br") : null, text ? h("span", { class: "small soft any", text }) : null);
  const you = ui.editName
    ? h("form", { onsubmit: async (e) => { e.preventDefault(); if (await act("name", { name: e.target.name.value })) { ui.editName = false; render(); } } }, h("input", { type: "text", name: "name", "data-keep": "name", maxLength: 40, value: s.name, "aria-label": "Your name", required: true }), h("button", { class: "btn red", text: "Save" }))
    : h("div", {}, two(s.name || "No name yet", "Shown to people you've met"), btn("Change", () => { ui.editName = true; render(); }));
  const link = !s.phonesOn ? "" : s.link?.trouble ?? (s.link?.state === "on" ? "Connected to Tor. A new address can take a minute or two to work." : "Connecting to Tor.");
  let phone = [];
  if (!s.phone) {
    phone = [h("label", {}, two("Let my phone in", link || "Opens in the Tor browser on your phone"), h("input", { type: "checkbox", checked: s.phonesOn, onchange: (e) => act("phone-switch", { on: e.target.checked }) }))];
    if (s.link?.address) {
      const NS = "http://www.w3.org/2000/svg", qr = document.createElementNS(NS, "svg"), dots = document.createElementNS(NS, "path");
      for (const [k, v] of Object.entries({ class: "qr", role: "img", "aria-label": "The address as a QR code", viewBox: `0 0 ${s.link.qr.size} ${s.link.qr.size}` })) qr.setAttribute(k, v);
      dots.setAttribute("fill", "#000"); dots.setAttribute("d", s.link.qr.path); qr.append(dots);
      phone.push(h("div", { class: "col" }, h("p", { class: "small any", text: `http://${s.link.address}` }), qr, h("p", { class: "small soft", text: "Scan this with your phone's camera to copy the address, then paste it into the Tor browser." })),
        ...s.phones.map((p) => h("div", {}, two(p.byPassphrase ? "Phone signed in with your passphrase" : "Phone added with a code", new Date(p.at).toLocaleString()), btn("Remove", () => act("phone-remove", { id: p.id })))),
        h("div", {}, two("Add a phone", s.code ? `Enter ${s.code.slice(0, 4)} ${s.code.slice(4)} on your phone. It works once, for 5 minutes.` : ui.hadCode ? "That code has been used or has ended." : "A code that works once, for 5 minutes"), btn("Get a code", () => act("phone-code", {}), "red")),
        h("form", { class: "col", onsubmit: (e) => { e.preventDefault(); act("phone-passphrase", { passphrase: e.target.passphrase.value }); e.target.reset(); } },
          field("Passphrase, for when you're away from this computer", h("input", { type: "password", name: "passphrase", autocomplete: "new-password", maxLength: 200, required: true })),
          h("p", { class: "small soft", text: s.hasPassphrase ? "You have a passphrase. Phones that used it stay signed in until you remove them. Changing or removing it signs them all out." : "Tor browsers often forget your phone when they close. A passphrase lets you back in without a code. Use four or five unrelated words." }),
          h("div", { class: "acts" }, h("button", { class: "btn", text: "Save passphrase" }), s.hasPassphrase ? btn("Remove it", () => act("phone-passphrase", {})) : null)));
    }
    ui.hadCode ||= Boolean(s.code);
  }
  const canAlert = "Notification" in window;
  const alerts = async (e) => {
    ui.alerts = e.target.checked && (await Notification.requestPermission()) === "granted";
    localStorage.setItem("alerts", ui.alerts ? "1" : "0");
    ui.note = e.target.checked && !ui.alerts ? "Your browser hasn't allowed alerts from Moonlight." : "";
    last = ""; render();
  };
  return h("div", { class: "main" }, h("div", { class: "pad" },
    h("div", { class: "head left" }, h("span", { class: "narrow" }, round("back", "Back to visibility", () => go("visibility"), "bare")), h("h1", { text: "Settings", style: "font-size:28px" })), note(),
    sec("You", you),
    sec("Your phone", phone),
    sec("Blocked people", s.blocked.map((p) => h("div", {}, two(p.name || "Someone you met", p.at ? `Blocked ${dayOf(p.at)}. They can't reach you, and you look offline to them.` : "They can't reach you, and you look offline to them."), btn("Unblock", () => act("unblock", { key: p.key }))))),
    sec(HERE ? "This computer" : "This phone", canAlert ? h("label", {}, two("Alert me to new messages", "While Moonlight is open in your browser"), h("input", { type: "checkbox", checked: ui.alerts && Notification.permission === "granted", onchange: alerts })) : null,
      s.folder ? h("div", {}, two("Your files", `Kept on this computer, in ${s.folder}`)) : null)));
}

function welcome() {
  const point = (title, text) => h("li", {}, moon("open", 16), h("span", {}, h("strong", { text: title }), h("br"), h("span", { class: "small soft", text })));
  return h("div", { class: "main side" }, scene("tall"), h("form", { class: "pad", style: "flex:1", onsubmit: async (e) => { e.preventDefault(); if (await act("name", { name: e.target.name.value })) go("visibility"); } },
    h("h1", { text: "Welcome to Moonlight" }),
    h("ul", { class: "points" }, point("Everything stays on this computer", "Your messages, photos and page are kept here and nowhere else."), point("You choose who can see you", "Nobody can find or reach you unless you allow it."), point("Reachable only while this computer is on", "Turn it off, or hide, and you are gone until you come back.")),
    note(), h("span", { style: "flex:1" }),
    field("What should people call you?", h("input", { type: "text", name: "name", "data-keep": "welcome-name", maxLength: 40, required: true, autocomplete: "off" })),
    h("button", { class: "btn red big", text: "Choose who can see me" })));
}
function signIn() {
  return h("div", { class: "main side" }, scene("tall"), h("div", { class: "pad" }, h("h1", { text: "Moonlight" }), h("p", { role: "status", text: gate.text }),
    HERE ? null : h("form", { class: "sec", style: "gap:12px", onsubmit: async (e) => { e.preventDefault(); const r = await call("pair", { code: e.target.code.value }), answer = await r.json(); if (!r.ok) { gate.text = answer.error; return render(); } localStorage.setItem("key", answer.key); location.reload(); } },
      field("In Settings on your computer, press \"Get a code\". Enter that code here, or your passphrase if you have set one.", h("input", { type: "password", name: "code", "data-keep": "code", autocomplete: "off", autocapitalize: "off", maxLength: 200, required: true })),
      h("button", { class: "btn red big", text: "Open" }))));
}

const SCREENS = { messages: () => h("div", { class: "main" }, h("div", { class: "empty" }, moon("open", 40), h("p", { text: "Choose a conversation." }))), chat, pages, theirs, find, visibility, settings };
function render() {
  const app = document.getElementById("app");
  if (!gate && !s) return;
  const first = !gate && !s.name && !s.phone, name = gate ? "gate" : first ? "welcome" : SCREENS[route.name] ? route.name : "messages";
  if (name === "theirs" && person() && !ui.theirs[route.key]) return loadTheirs(route.key);
  const now = JSON.stringify([s, route, ui, lost, gate]);
  if (now === last) return;
  last = now;
  const kept = new Map([...app.querySelectorAll("[data-keep]")].map((e) => [e.dataset.keep, e.value]));
  const active = document.activeElement?.dataset?.keep, at = active ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const thread = app.querySelector(".thread"), atEnd = !thread || thread.scrollHeight - thread.scrollTop - thread.clientHeight < 40, same = thread?.dataset.thread === route.key, top = thread?.scrollTop;
  const scrolled = app.querySelector(".main")?.scrollTop, wasRoute = app.dataset.route;
  const split = !gate && !first && SPLIT.includes(name);
  app.toggleAttribute("data-bare", Boolean(gate) || first);
  app.toggleAttribute("data-split", split);
  app.setAttribute("data-route", name);
  app.replaceChildren(...(gate ? [signIn()] : first ? [welcome()] : [nav(), listPane(), SCREENS[name](), split ? h("div", { class: "aside" }, h("div", { class: "pad" }, myPage(), shared())) : null].filter(Boolean)));
  for (const e of app.querySelectorAll("[data-keep]")) {
    if (kept.has(e.dataset.keep)) e.value = kept.get(e.dataset.keep);
    if (e.dataset.keep === active) { e.focus(); try { e.setSelectionRange(...at); } catch {} }
  }
  const t = app.querySelector(".thread");
  if (t) t.scrollTop = same && !atEnd ? top : t.scrollHeight;
  else if (wasRoute === name && scrolled) app.querySelector(".main").scrollTop = scrolled;
  const p = name === "chat" && person();
  if (p?.unread && !document.hidden) call("read", { key: p.key });
}
addEventListener("visibilitychange", () => { last = ""; render(); });

let before = null;
function alertNew() {
  const counts = Object.fromEntries(s.people.map((p) => [p.key, p.unread]));
  if (before && ui.alerts && "Notification" in window && Notification.permission === "granted") {
    for (const p of s.people) if (p.unread > (before[p.key] ?? 0) && (document.hidden || route.key !== p.key)) try { new Notification("Moonlight", { body: `New message from ${nameOf(p)}`, tag: p.key }); } catch {}
  }
  before = counts;
}

for (;;) {
  try {
    const r = await call("live");
    if (r.status === 401 || r.status === 403) { gate = { text: (await r.json()).error }; render(); break; }
    if (!r.ok) throw new Error();
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ""; ;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop();
      if (lines.length) { s = JSON.parse(lines.at(-1)); lost = ""; alertNew(); render(); }
    }
  } catch {}
  lost = HERE ? "Moonlight isn't running on this computer." : "Can't reach your computer. Trying again. If it has just come back on, close your Tor browser and open it again.";
  if (s) render(); else document.getElementById("app").replaceChildren(h("p", { class: "pad", role: "status", text: lost }));
  await new Promise((r) => setTimeout(r, 2000));
}
