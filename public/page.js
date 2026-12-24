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
const MARK = `<svg viewBox="0 0 24 24" width="28" height="28"><circle cx="11" cy="12" r="8" fill="#eaf7f6"/><circle cx="8.5" cy="10" r="1.8" fill="#b9dcdf"/><circle cx="13" cy="14.5" r="1.2" fill="#b9dcdf"/><path d="M0-9l2 3 4-2-1 4 5 1-4 3 2 3-5-1-1 5h-2l-1-5-5 1 2-3-4-3 5-1-1-4 4 2z" transform="translate(18.5 6.5) scale(.5)" fill="#d81f4a"/></svg>`;
const LEAF = "M0-9l2 3 4-2-1 4 5 1-4 3 2 3-5-1-1 5h-2l-1-5-5 1 2-3-4-3 5-1-1-4 4 2z";
const REDS = ["#d81f4a", "#b3173c", "#e8345c", "#ff5c7a", "#8f1230"];
const STARTED = Date.now();
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const late = (seconds) => `animation-delay:calc(var(--t) - ${seconds.toFixed(2)}s)`;
const SKY = {
  open: `<circle class="pulse" cx="170" cy="110" r="128" fill="url(#glow)"/><circle cx="170" cy="110" r="62" fill="url(#disc)"/>
<g fill="#b9dcdf" opacity=".55"><circle cx="150" cy="94" r="14"/><circle cx="189" cy="129" r="9"/><circle cx="182" cy="84" r="6"/><circle cx="143" cy="131" r="7"/><circle cx="205" cy="103" r="4"/><circle cx="164" cy="150" r="5"/><circle cx="128" cy="108" r="3.5"/></g>
<g fill="none" stroke="#f6fdfc" stroke-width=".8" opacity=".5"><path d="M139 88a14 14 0 0 1 16-8"/><path d="M182 124a9 9 0 0 1 10-3"/><path d="M178 81a6 6 0 0 1 6-2"/></g>`,
  met: `<circle class="pulse" cx="170" cy="110" r="128" fill="url(#glow)" opacity=".5"/><circle cx="170" cy="110" r="61" fill="#0e3a46" stroke="#eaf7f6" stroke-width="1.5"/><path d="M170 48a62 62 0 0 1 0 124z" fill="url(#disc)"/>
<g fill="#b9dcdf" opacity=".55"><circle cx="189" cy="129" r="9"/><circle cx="184" cy="84" r="6"/><circle cx="207" cy="103" r="4"/><circle cx="180" cy="152" r="4"/></g>`,
  hidden: `<circle class="spin" cx="170" cy="110" r="61" fill="#0e3a46" stroke="#a9cdd0" stroke-width="1.5" stroke-dasharray="4 6"/>`,
};
const peak = (x, y, w, base, light, dark) => `<path d="M${x - w} ${base}L${x} ${y}L${x + w * 0.16} ${base}z" fill="${light}"/><path d="M${x} ${y}L${x + w} ${base}H${x + w * 0.16}z" fill="${dark}"/>
<path d="M${x} ${y}l${-w * 0.2} ${(base - y) * 0.2} ${w * 0.08} ${-(base - y) * 0.05} ${w * 0.07} ${(base - y) * 0.09} ${w * 0.09} ${-(base - y) * 0.07} ${w * 0.1} ${(base - y) * 0.06}z" fill="#eaf7f6" opacity=".7"/>`;
const pine = (x, y, t) => `<path d="M${x} ${y - t}l${t * 0.28} ${t * 0.4}h${-t * 0.12}l${t * 0.24} ${t * 0.34}h${-t * 0.14}l${t * 0.22} ${t * 0.3}H${x - t * 0.48}l${t * 0.22} ${-t * 0.3}h${-t * 0.14}l${t * 0.24} ${-t * 0.34}h${-t * 0.12}z"/>`;
function scene(cls, sky = "open") {
  const r = dice(7), full = /tall|hero/.test(cls), glow = sky === "open" ? 1 : sky === "met" ? 0.5 : 0.15;
  const stars = Array.from({ length: 70 }, () => { const x = r() * 390, y = r() * 200, size = 0.4 + r() * 1.1; return `<circle class="tw" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${size.toFixed(2)}" style="${late(r() * 6)};animation-duration:${(3 + r() * 5).toFixed(1)}s"/>`; }).join("");
  const clouds = [[40, 14, 120], [96, 9, 170], [150, 11, 140]].map(([y, ry, long], n) => `<g class="drift" style="${late(n * 47)};animation-duration:${long}s" fill="#cfe9ea" opacity=".1"><ellipse cx="0" cy="${y}" rx="62" ry="${ry * 0.5}"/><ellipse cx="34" cy="${y + 5}" rx="48" ry="${ry * 0.4}"/><ellipse cx="-30" cy="${y + 4}" rx="40" ry="${ry * 0.35}"/></g>`).join("");
  const far = [[30, 150, 60], [96, 128, 74], [178, 146, 66], [248, 120, 80], [330, 138, 72], [392, 152, 50]].map(([x, y, w]) => peak(x, y, w, 222, "#2f7f8a", "#256a76")).join("");
  const mid = [[52, 150, 70], [140, 168, 58], [226, 160, 62], [310, 142, 78], [384, 170, 46]].map(([x, y, w]) => peak(x, y, w, 232, "#1f6370", "#174e5a")).join("");
  const hills = `<path d="M0 240V214l34-26 28 20 30-30 34 34 30-18 34 30 34-22 36 26 34-32 32 26 34-20 30 26v42z" fill="#0f3d49"/>`;
  const pines = Array.from({ length: 34 }, () => { const side = r() < 0.5, x = side ? r() * 150 : 240 + r() * 150; return pine(x.toFixed(1), (240 + r() * 2).toFixed(1), 9 + r() * 20); }).join("");
  const shimmer = Array.from({ length: 12 }, (_, n) => { const y = 248 + n * 7.2, w = 26 + Math.sin(n * 1.3) * 12 + n * 2.4; return `<rect class="shim" x="${(170 - w / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="2.2" rx="1.1" style="${late(n * 0.45)}"/>`; }).join("");
  const ripples = Array.from({ length: 16 }, (_, n) => { const y = 250 + r() * 86, x = r() * 340, w = 14 + r() * 44; return `<path class="ripple" d="M${x.toFixed(0)} ${y.toFixed(0)}h${w.toFixed(0)}" style="${late(n * 0.7)};animation-duration:${(5 + r() * 5).toFixed(1)}s"/>`; }).join("");
  const flies = Array.from({ length: 10 }, (_, n) => `<circle class="fly" cx="${(r() < 0.5 ? 20 + r() * 110 : 260 + r() * 120).toFixed(0)}" cy="${(206 + r() * 30).toFixed(0)}" r="1.1" style="${late(n * 1.3)};animation-duration:${(6 + r() * 6).toFixed(1)}s"/>`).join("");
  const twigs = [[372, 6], [340, 20], [306, 26], [270, 24], [252, 22], [356, 44], [366, 70], [378, 96], [322, 40], [296, 44], [384, 40]];
  const leaves = Array.from({ length: 64 }, () => { const [tx, ty] = twigs[Math.floor(r() * twigs.length)]; return `<path d="${LEAF}" transform="translate(${(tx + (r() - 0.5) * 46).toFixed(1)} ${(ty + (r() - 0.4) * 36).toFixed(1)}) rotate(${(r() * 360).toFixed(0)}) scale(${(1 + r() * 1.5).toFixed(2)})" fill="${REDS[Math.floor(r() * REDS.length)]}"/>`; }).join("");
  const falling = Array.from({ length: 14 }, (_, n) => `<g class="fall" style="--x:${(40 + r() * 340).toFixed(0)}px;--dx:${(-110 + r() * 60).toFixed(0)}px;--r:${(300 + r() * 500).toFixed(0)}deg;${late(n * 2.9)};animation-duration:${(13 + r() * 12).toFixed(1)}s"><path d="${LEAF}" transform="scale(${(0.45 + r() * 0.5).toFixed(2)})" fill="${REDS[n % 4]}"/></g>`).join("");
  return own(`art ${cls}`, `<svg viewBox="${full ? "0 0 390 340" : "0 44 390 216"}" preserveAspectRatio="xMidYMid slice" style="--t:${((STARTED - Date.now()) / 1000).toFixed(2)}s">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#061c27"/><stop offset=".45" stop-color="#0e3b48"/><stop offset=".85" stop-color="#2a7480"/><stop offset="1" stop-color="#5aa3a8"/></linearGradient>
<radialGradient id="glow"><stop offset=".45" stop-color="#eaf7f6" stop-opacity=".3"/><stop offset=".7" stop-color="#eaf7f6" stop-opacity=".08"/><stop offset="1" stop-color="#eaf7f6" stop-opacity="0"/></radialGradient>
<radialGradient id="disc" cx=".4" cy=".35"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d6eeee"/></radialGradient>
<linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17505c"/><stop offset=".3" stop-color="#0c303a"/><stop offset="1" stop-color="#061a21"/></linearGradient>
<linearGradient id="haze" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#bfe6e6" stop-opacity="0"/><stop offset=".5" stop-color="#bfe6e6" stop-opacity=".34"/><stop offset="1" stop-color="#bfe6e6" stop-opacity="0"/></linearGradient></defs>
<rect width="390" height="340" fill="url(#sky)"/><g fill="#eaf7f6">${stars}</g><path class="shoot" d="M300 40l16-9" stroke="#eaf7f6" stroke-width="1" stroke-linecap="round"/>
${SKY[sky]}${clouds}${far}<rect class="mist" x="-40" y="196" width="470" height="20" fill="url(#haze)"/>${mid}<rect class="mist" x="-40" y="214" width="470" height="18" fill="url(#haze)" style="${late(9)}"/>${hills}
<g fill="#08252d">${pines}<path d="M58 240v-9l8-6 8 6v9z"/><path d="M55 232l11-9 11 9-1 1-10-8-10 8z"/></g><rect class="flick" x="64" y="233" width="4" height="4" fill="#ffd98a"/>
<rect y="240" width="390" height="100" fill="url(#lake)"/><path d="M0 240h390" stroke="#bfe6e6" stroke-width=".8" opacity=".4"/><rect class="flick" x="64.5" y="243" width="3" height="7" fill="#ffd98a" opacity=".35"/>
<g fill="#eaf7f6" opacity="${glow * 0.6}">${shimmer}</g><g stroke="#bfe6e6" stroke-width=".8" stroke-linecap="round" opacity=".3">${ripples}</g>
<g class="bob"><path d="M262 281h34l-5 6h-24z" fill="#061a21"/><path d="M279 281v-13" stroke="#061a21" stroke-width="1"/><circle class="flick" cx="279" cy="267" r="5" fill="#ffd98a" opacity=".25"/><circle cx="279" cy="267" r="1.6" fill="#ffd98a"/><path d="M266 289h26" stroke="#ffd98a" stroke-width=".8" opacity=".3"/></g>
<g fill="#ffe9a8">${flies}</g>
<g class="sway"><path d="M392-2C346 24 300 30 246 20M372 10c-8 30 0 62 14 92M330 24c-4 10-6 18-4 26M296 27c2 8 0 14-4 20M348 22l-10-16M270 23l-8-12" stroke="#170f14" stroke-width="4" fill="none" stroke-linecap="round"/>${leaves}</g>${falling}</svg>`);
}

const btn = (label, run, cls = "") => h("button", { type: "button", class: `btn ${cls}`, text: label, onclick: run });
const round = (name, label, run, cls = "") => h("button", { type: "button", class: `round ${cls}`, "aria-label": label, onclick: run }, ico(name));
const field = (label, input, hint) => h("label", { class: "field" }, h("b", { text: label }), input, hint ? h("small", { text: hint }) : null);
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
const MODES = { open: "Open to new people", met: "People you've met", hidden: "Hidden" };
const stateLine = () => (s.hidden || s.state === "online" ? "" : `Going online…${s.trouble ? ` ${s.trouble}. Trying again.` : ""}`);
const person = () => s.people.find((p) => p.key === route.key);
const unread = () => s.people.reduce((n, p) => n + p.unread, 0);
const SPLIT = ["messages", "chat"];

function nav() {
  const on = { chat: "messages", theirs: "pages" }[route.name] ?? route.name;
  const item = (name, label, icon, count) => h("button", { type: "button", "aria-current": on === name ? "page" : undefined, onclick: () => go(name) }, icon, h("span", { text: label }), count ? h("span", { class: "badge", text: String(count), "aria-label": `${count} new` }) : null);
  const settings = item("settings", "Settings", ico("gear"));
  settings.classList.add("wide");
  return h("nav", { "aria-label": "Main" }, h("span", { class: "brand" }, own("mark", MARK), h("span", { text: "Moonlight" })), item("messages", "Messages", ico("messages"), unread()), item("pages", "Pages", ico("pages")), item("find", "Find people", ico("find"), s.asking.length), item("visibility", "Visibility", moon(mode())), settings);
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
  if (!p) return h("div", { class: "main" }, h("div", { class: "empty" }, h("p", { text: "This conversation no longer exists." }), btn("Back to messages", () => go("messages"))));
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
      ui.blocking ? h("p", { class: "small", text: "Block them? You'll look offline to them, and they won't be told. They keep anything they've already seen. If you are open to new people again, they can still find your new profile under the same topics." }) : null,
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
      field("Title", title), field("Text", text),
      field("Photo", h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", onchange: async (e) => { const f = e.target.files[0]; if (f && (await act("photo", f, f.type))) loadMine(); } }), `A JPEG, PNG or WebP of up to 1 MB. It stays on ${COMPUTER}.`),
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
    list.length ? list.map((p) => h("button", { type: "button", class: "plain", onclick: () => go("theirs", p.key) }, avatar(p), h("span", { class: "grow" }, h("strong", { text: `${nameOf(p)}'s page` }), h("br"), h("span", { class: "small soft", text: p.online ? "Online now" : "Offline. You can open it when they're online." })))) : h("p", { class: "small soft", text: "Pages people share with you appear here." }));
}
const pages = () => h("div", { class: "main" }, h("div", { class: "pad" }, h("h1", { text: "Pages" }), note(), h("div", { class: "cols" }, myPage(), shared())));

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
    field("Topics", h("input", { type: "text", name: "words", "data-keep": "words", maxLength: 200, placeholder: "film photography, leeds", required: true, value: s.looking?.words ?? "" }), "Separate topics with commas. You see people who enter the same ones."),
    field("Your profile", h("textarea", { name: "text", "data-keep": "outline", rows: 3, placeholder: "I shoot expired slide film around the canals.", maxLength: 280, required: true, value: s.looking?.text ?? "" }), "A line or two about you. Everyone who searches these topics can read it before you meet, so leave out your name and contact details."),
    h("div", { class: "acts" }, s.looking ? h("button", { class: "btn red", text: "Save" }) : h("button", { class: "btn red" }, ico("find", 18), "Search"), s.looking ? btn("Cancel", () => { ui.editWords = false; render(); }) : null));
  const looking = () => [h("div", { class: "words" }, s.looking.words.split(",").map((w) => h("span", { class: "word", text: w.trim() })), btn("Change", () => { ui.editWords = true; render(); }), btn("Stop searching", () => act("stop", {}))),
    h("p", { class: "small soft any", text: `Your profile: ${s.looking.text}` })];
  return h("div", { class: "main" }, h("div", { class: "pad" }, scene("", mode()), h("h1", { text: "Find people" }),
    h("p", { class: "small soft", text: "Enter one or more topics. People who enter the same topics see your profile, and nothing else, until you both agree to meet." }), note(),
    s.hidden ? h("p", { class: "small", text: "You're hidden, so nobody can find you. Searching makes you visible again." }) : null,
    h("div", { class: "cols" }, h("div", { class: "sec", style: "gap:12px" }, !s.looking || ui.editWords ? form() : looking()), h("div", { class: "sec", style: "gap:16px" },
    s.asking.length ? h("section", { class: "sec", style: "gap:8px" }, h("h2", { text: "Asking to meet you" }), s.asking.map((o) => h("div", { class: "ask" }, h("p", { class: "grow any", text: o.text }), btn("Accept", () => act("accept", { pub: o.pub }), "red"), btn("Decline", () => act("decline", { pub: o.pub }))))) : null,
    s.looking ? h("section", {}, h("div", { class: "searching" }, h("span", { class: "radar", "aria-hidden": "true" }, h("i"), h("i"), h("i")), h("h2", { text: "Searching these topics" })),
      s.seen.length ? s.seen.map((o) => h("div", { class: "plain" }, h("p", { class: "grow any", text: o.text }), o.asked ? h("span", { class: "small soft", text: "Asked, waiting" }) : btn("Ask to meet", () => act("ask", { pub: o.pub }), "red"))) : h("p", { class: "small soft", text: stateLine() || "No one else is searching these topics now. People appear here as they start." })) : null))));
}

function visibility() {
  const m = mode(), opt = (kind, title, text, run) => h("button", { type: "button", class: "opt", "aria-pressed": String(m === kind), onclick: run }, moon(kind, 28), h("span", { class: "grow" }, h("strong", { text: title }), h("br"), h("span", { class: "small soft", text })));
  const show = async () => { if (s.hidden) await act("hide", { on: false }); };
  return h("div", { class: "main side" },
    h("div", { style: "position:relative;flex:none" }, scene("hero", m), h("span", { class: "over r narrow" }, round("gear", "Settings", () => go("settings"), "dark"))),
    h("div", { class: "pad", style: "padding-top:14px;gap:8px" },
      h("div", {}, h("h1", { text: "Visibility" }), h("p", { class: "small soft", style: "margin:6px 0 4px", role: "status", text: stateLine() || "Choose who can find and reach you." })),
      note(),
      opt("open", "Open to new people", s.looking ? `People who enter "${s.looking.words.split(",").join(", ")}" can find your profile.` : "People who enter your topics can find your profile.", async () => { await show(); if (!s.looking) { go("find"); ui.note = "Enter your topics, so new people can find you."; render(); } }),
      opt("met", "People you've met", s.looking ? "Only people you've met can reach you. Choosing this stops your search." : "Only people you've met can reach you.", async () => { await show(); if (s.looking) act("stop", {}); }),
      opt("hidden", "Hidden", "Nobody can find or reach you. Messages sent to you arrive when you return.", () => act("hide", { on: true })),
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: s.broadcast, onchange: (e) => act("broadcast", { on: e.target.checked }) }), `Stay visible with the browser closed, while Moonlight is running on ${COMPUTER}`)));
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
    phone = [h("label", {}, two("Phone access", link || "Open Moonlight in the Tor browser on your phone"), h("input", { type: "checkbox", checked: s.phonesOn, onchange: (e) => act("phone-switch", { on: e.target.checked }) }))];
    if (s.link?.address) {
      const NS = "http://www.w3.org/2000/svg", qr = document.createElementNS(NS, "svg"), dots = document.createElementNS(NS, "path");
      for (const [k, v] of Object.entries({ class: "qr", role: "img", "aria-label": "The address as a QR code", viewBox: `0 0 ${s.link.qr.size} ${s.link.qr.size}` })) qr.setAttribute(k, v);
      dots.setAttribute("fill", "#000"); dots.setAttribute("d", s.link.qr.path); qr.append(dots);
      phone.push(h("div", { class: "col" }, h("p", { class: "small any", text: `http://${s.link.address}` }), qr, h("p", { class: "small soft", text: "Scan this with your phone's camera to copy the address, then paste it into the Tor browser." })),
        ...s.phones.map((p) => h("div", {}, two(p.byPassphrase ? "Phone signed in with your passphrase" : "Phone added with a code", new Date(p.at).toLocaleString()), btn("Remove", () => act("phone-remove", { id: p.id })))),
        h("div", {}, two("Add a phone", s.code ? `Enter ${s.code.slice(0, 4)} ${s.code.slice(4)} on your phone. It works once, for 5 minutes.` : ui.hadCode ? "That code has been used or has ended." : "A code that works once, for 5 minutes"), btn("Get a code", () => act("phone-code", {}), "red")),
        h("form", { class: "col", onsubmit: (e) => { e.preventDefault(); act("phone-passphrase", { passphrase: e.target.passphrase.value }); e.target.reset(); } },
          field("Passphrase", h("input", { type: "password", name: "passphrase", autocomplete: "new-password", maxLength: 200, required: true }), "Signs your phone in when you can't get a code from this computer."),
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
    h("div", { class: "head left" }, h("span", { class: "narrow" }, round("back", "Back to visibility", () => go("visibility"), "bare")), h("h1", { text: "Settings", style: "font-size:28px" })), scene("", mode()), note(),
    h("div", { class: "cols" }, sec("You", you),
    sec("Your phone", phone),
    sec("Blocked people", s.blocked.map((p) => h("div", {}, two(p.name || "Someone you met", p.at ? `Blocked ${dayOf(p.at)}. They can't reach you, and you look offline to them.` : "They can't reach you, and you look offline to them."), btn("Unblock", () => act("unblock", { key: p.key }))))),
    sec(HERE ? "This computer" : "This phone", canAlert ? h("label", {}, two("Message alerts", "Only while Moonlight is open in your browser"), h("input", { type: "checkbox", checked: ui.alerts && Notification.permission === "granted", onchange: alerts })) : null,
      s.folder ? h("div", {}, two("Stored on this computer", s.folder)) : null))));
}

function welcome() {
  const point = (text) => h("li", {}, moon("open", 16), h("span", { text }));
  return h("div", { class: "main side" }, scene("tall"), h("form", { class: "pad", onsubmit: async (e) => { e.preventDefault(); if (await act("name", { name: e.target.name.value })) go("visibility"); } },
    h("h1", { text: "Moonlight" }),
    h("ul", { class: "points" }, point(`Your messages, photos and page are stored on ${COMPUTER} only.`), point("People can find you only while you choose to be visible."), point(`People can reach you only while Moonlight is running on ${COMPUTER}.`)),
    note(),
    field("Your name", h("input", { type: "text", name: "name", "data-keep": "welcome-name", maxLength: 40, required: true, autocomplete: "off" })),
    h("button", { class: "btn red big", text: "Continue" })));
}
function signIn() {
  return h("div", { class: "main side" }, scene("tall"), h("div", { class: "pad" }, h("h1", { text: "Moonlight" }), h("p", { role: "status", text: gate.text }),
    HERE ? null : h("form", { class: "sec", style: "gap:12px", onsubmit: async (e) => { e.preventDefault(); const r = await call("pair", { code: e.target.code.value }), answer = await r.json(); if (!r.ok) { gate.text = answer.error; return render(); } localStorage.setItem("key", answer.key); location.reload(); } },
      field("Code or passphrase", h("input", { type: "password", name: "code", "data-keep": "code", autocomplete: "off", autocapitalize: "off", maxLength: 200, required: true }), "To get a code, open Settings in Moonlight on your computer and press Get a code."),
      h("button", { class: "btn red big", text: "Open" }))));
}

const SCREENS = { messages: () => h("div", { class: "main" }, h("div", { class: "empty" }, scene("round", mode()), h("p", { text: "Choose a conversation." }))), chat, pages, theirs, find, visibility, settings };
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
