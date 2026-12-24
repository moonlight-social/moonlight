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

let s = null, route = { name: "feed" }, last = "", gate = null, lost = "";
const ui = { note: "", search: "", menu: false, blocking: false, editPage: false, who: false, editWords: false, editName: false, theirs: {}, mine: null, hadCode: false, posting: false, picked: 0, loaded: 0, deleting: null, alerts: localStorage.getItem("alerts") === "1" };

async function act(action, body, type) {
  const r = await call(action, body, type);
  ui.note = r.ok ? "" : (await r.json()).error;
  render();
  return r.ok;
}
function go(name, key) {
  route = { name, key };
  Object.assign(ui, { note: "", menu: false, blocking: false, editPage: false, who: false, editName: false, deleting: null });
  history.pushState(route, "");
  render();
}
addEventListener("popstate", (e) => { route = e.state ?? { name: "feed" }; render(); });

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
  feed: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', messages: '<path d="M4 5h16v11H9l-5 4z"/>', pages: '<path d="M6 3h9l4 4v14H6zM15 3v4h4"/>', find: '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/>',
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
const MARK = `<svg viewBox="0 0 24 24" width="28" height="28"><circle cx="11" cy="12" r="8" fill="#eaf7f6"/><circle cx="8.5" cy="10" r="1.8" fill="#b9dcdf"/><circle cx="13" cy="14.5" r="1.2" fill="#b9dcdf"/><path d="M0 -10L1.5 -7.1L3.3 -8L2.5 -2.2L5 -4.7L5.6 -3L8.8 -3.9L8 -1.4L9.7 -0.5L5.3 3.2L5.9 5.1L0.55 4.3L0.55 9.4L-0.55 9.4L-0.55 4.3L-5.9 5.1L-5.3 3.2L-9.7 -0.5L-8 -1.4L-8.8 -3.9L-5.6 -3L-5 -4.7L-2.5 -2.2L-3.3 -8L-1.5 -7.1z" transform="translate(18.5 6.5) scale(.5)" fill="#d81f4a"/></svg>`;
const LEAF = "M0 -10L1.5 -7.1L3.3 -8L2.5 -2.2L5 -4.7L5.6 -3L8.8 -3.9L8 -1.4L9.7 -0.5L5.3 3.2L5.9 5.1L0.55 4.3L0.55 9.4L-0.55 9.4L-0.55 4.3L-5.9 5.1L-5.3 3.2L-9.7 -0.5L-8 -1.4L-8.8 -3.9L-5.6 -3L-5 -4.7L-2.5 -2.2L-3.3 -8L-1.5 -7.1z";
const TONES = {
  night: { sky: ["#17616f", "#3d95a0", "#8ccdd0"], glow: "#e2fbfb", disc: "#f6fefe", mare: ".56 0 0 0 0 .84 0 0 0 0 .9", far: "#63aab1", light: "#7dbcc1", mid: "#327c87", back: "#1b5a66", front: "#0a2f39", fade: "#b7e4e4", mist: "#f0fdfd", bush: "#c2356a", lake: ["#a5dcdd", "#5fabb3", "#1f6470"], ink: "${p.ink}", edge: "#04161d", branch: "${p.branch}", leaf: ["#d81f4a", "#b3173c", "#e8345c", "#ff5c7a", "#c2255a"] },
  day: { sky: ["#4f86c6", "#7fb0e0", "#b4d4f0"], glow: "#bff4ff", disc: "#7fe9ff", mare: ".8 0 0 0 0 .98 0 0 0 0 1", far: "#7ea6d4", light: "#9bbde2", mid: "#5a86bd", back: "#3f6aa3", front: "#234a80", fade: "#cfe3f6", mist: "#f2f8ff", bush: "#8fb4e6", lake: ["#c4dcf4", "#7ea8dc", "#3d68a8"], ink: "#152c57", edge: "#0b1c3d", branch: "#1c2a52", leaf: ["#ffffff", "#d8f4ff", "#a9e4ff", "#7fd0ff", "#eaf7ff"] },
  dusk: { sky: ["#4a5a78", "#d98672", "#f6b089"], glow: "#ffe2c4", disc: "#ffdcb8", mare: ".98 0 0 0 0 .66 0 0 0 0 .5", far: "#b57a78", light: "#cf9484", mid: "#7d5562", back: "#4a3546", front: "#231a26", fade: "#f3b79a", mist: "#ffe3d0", bush: "#6f8fd0", lake: ["#f2b392", "#a8707a", "#3d3350"], ink: "#1a1320", edge: "#120b16", branch: "#1a1218", leaf: ["#bfe0ff", "#ffffff", "#8fb8f0", "#e6d4ff", "#6f9be0"] },
};
const tone = () => { const hour = new Date().getHours(); return hour >= 20 || hour < 5 ? "night" : hour >= 17 || hour < 7 ? "dusk" : "day"; };
const STARTED = Date.now();
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const late = (seconds) => `animation-delay:calc(var(--t) - ${seconds.toFixed(2)}s)`;
const PETAL = "M0-4C2.6-2 2.6 2 0 4C-2.6 2-2.6-2 0-4z";
const skyOf = (p) => ({
  open: `<circle class="pulse" cx="195" cy="98" r="170" fill="url(#glow)"/><circle cx="195" cy="98" r="72" fill="${p.disc}"/><circle cx="195" cy="98" r="72" fill="#fff" filter="url(#mare)"/><circle cx="195" cy="98" r="72" fill="none" stroke="#fff" stroke-width="3" opacity=".5" filter="url(#soft2)"/>`,
  met: `<circle class="pulse" cx="195" cy="98" r="170" fill="url(#glow)" opacity=".55"/><circle cx="195" cy="98" r="72" fill="${p.mid}"/><path d="M195 26a72 72 0 0 1 0 144z" fill="${p.disc}"/><path d="M195 26a72 72 0 0 1 0 144z" fill="#fff" filter="url(#mare)"/>`,
  hidden: `<circle class="pulse" cx="195" cy="98" r="170" fill="url(#glow)" opacity=".2"/><circle class="spin" cx="195" cy="98" r="72" fill="${p.mid}" fill-opacity=".5" stroke="#eaf7f6" stroke-width="1.4" stroke-dasharray="4 7"/>`,
});
const pine = (x, y, t) => `<path d="M${x} ${(y - t).toFixed(1)}l${(t * 0.2).toFixed(1)} ${(t * 0.34).toFixed(1)}h${(-t * 0.09).toFixed(1)}l${(t * 0.2).toFixed(1)} ${(t * 0.32).toFixed(1)}h${(-t * 0.1).toFixed(1)}l${(t * 0.2).toFixed(1)} ${(t * 0.34).toFixed(1)}H${(x - t * 0.41).toFixed(1)}l${(t * 0.2).toFixed(1)} ${(-t * 0.34).toFixed(1)}h${(-t * 0.1).toFixed(1)}l${(t * 0.2).toFixed(1)} ${(-t * 0.32).toFixed(1)}h${(-t * 0.09).toFixed(1)}z"/>`;
function scene(cls, sky = "open", at = tone()) {
  const p = TONES[at], REDS = p.leaf, r = dice(11), full = /tall|hero/.test(cls);
  const row = (x0, y0, x1, y1, n, size) => Array.from({ length: n }, (_, i) => { const k = (i + r() * 0.8) / n; return pine((x0 + (x1 - x0) * k).toFixed(1), y0 + (y1 - y0) * k + r() * 5 + 3, size * (0.6 + r() * 0.7)); }).join("");
  const puffs = (y, n, seed) => { const q = dice(seed); return Array.from({ length: n }, () => `<ellipse cx="${(q() * 430 - 20).toFixed(0)}" cy="${(y + q() * 16).toFixed(0)}" rx="${(26 + q() * 46).toFixed(0)}" ry="${(7 + q() * 9).toFixed(0)}"/>`).join(""); };
  const twigs = [[384, 8], [356, 18], [326, 30], [298, 38], [270, 40], [246, 34], [226, 30], [372, 46], [350, 62], [334, 84], [318, 104], [378, 82], [364, 110], [386, 128], [300, 62], [282, 74], [352, 136], [338, 40], [312, 20]];
  const leaves = Array.from({ length: 300 }, () => { const [tx, ty] = twigs[Math.floor(r() * twigs.length)], a = r() * 6.28, d = r() * r() * 30; return `<path d="${LEAF}" transform="translate(${(tx + Math.cos(a) * d * 1.3).toFixed(1)} ${(ty + Math.sin(a) * d * 0.8 + 5).toFixed(1)}) rotate(${(r() * 360).toFixed(0)}) scale(${(0.32 + r() * 0.5).toFixed(2)})" fill="${REDS[Math.floor(r() * REDS.length)]}"/>`; }).join("");
  const blooms = twigs.map(([tx, ty]) => `<ellipse cx="${tx}" cy="${ty + 5}" rx="${(15 + r() * 12).toFixed(0)}" ry="${(8 + r() * 6).toFixed(0)}"/>`).join("");
  const falling = Array.from({ length: 26 }, (_, n) => `<g class="fall" style="--x:${(30 + r() * 380).toFixed(0)}px;--dx:${(-130 + r() * 70).toFixed(0)}px;--r:${(300 + r() * 600).toFixed(0)}deg;${late(n * 1.7)};animation-duration:${(12 + r() * 14).toFixed(1)}s"><path d="${PETAL}" transform="scale(${(0.5 + r() * 0.8).toFixed(2)})" fill="${REDS[n % 4]}"/></g>`).join("");
  const afloat = Array.from({ length: 34 }, () => { const y = 262 + r() * 76, w = 2 + (y - 250) / 22 + r() * 5; return `<ellipse cx="${(r() * 390).toFixed(0)}" cy="${y.toFixed(0)}" rx="${w.toFixed(1)}" ry="${(w * 0.22).toFixed(1)}"/>`; }).join("");
  const shimmer = Array.from({ length: 13 }, (_, n) => { const y = 244 + n * 6.6, w = 70 - n * 2.5 + Math.sin(n * 1.7) * 16; return `<rect class="shim" x="${(195 - w / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="1.6" rx=".8" style="${late(n * 0.45)}"/>`; }).join("");
  const rings = [0, 1, 2, 3].map((n) => `<ellipse class="ring" cx="195" cy="304" rx="58" ry="9" style="${late(n * 1.5)}"/>`).join("");
  const bush = Array.from({ length: 26 }, () => `<circle cx="${(r() * r() * 70).toFixed(0)}" cy="${(160 + r() * 56).toFixed(0)}" r="${(2.5 + r() * 5).toFixed(1)}"/>`).join("");
  const person = `<path d="M-10-40L0-47 10-40z"/><circle cx="0" cy="-38" r="3.4"/><path d="M-5.5-37C-10-27-11.5-13-9.5-1h19C11.5-13 10-27 5.5-37z"/><path d="M-5-2h3.6v5H-5zM1.4-2H5v5H1.4z"/><path d="M11.5-45l1.6 48" stroke="${p.ink}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;
  return own(`art ${cls}`, `<svg viewBox="${full ? "0 0 390 340" : "0 70 390 150"}" preserveAspectRatio="xMidYMid slice" style="--t:${((STARTED - Date.now()) / 1000).toFixed(2)}s">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset=".4" stop-color="${p.sky[1]}"/><stop offset=".7" stop-color="${p.sky[2]}"/></linearGradient>
<radialGradient id="glow"><stop offset=".4" stop-color="#fff" stop-opacity=".75"/><stop offset=".62" stop-color="${p.glow}" stop-opacity=".28"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>
<radialGradient id="edge" cx=".5" cy=".42" r=".75"><stop offset=".55" stop-color="${p.edge}" stop-opacity="0"/><stop offset="1" stop-color="${p.edge}" stop-opacity=".62"/></radialGradient>
<linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.lake[0]}"/><stop offset=".35" stop-color="${p.lake[1]}"/><stop offset="1" stop-color="${p.lake[2]}"/></linearGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.fade}" stop-opacity="0"/><stop offset="1" stop-color="${p.fade}" stop-opacity=".85"/></linearGradient>
<filter id="soft2" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter><filter id="soft6" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="mare" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".028" numOctaves="4" seed="8"/><feColorMatrix values="0 0 0 0 ${p.mare} -3.2 0 0 0 1.62"/><feGaussianBlur stdDeviation=".7"/><feComposite operator="in" in2="SourceGraphic"/></filter></defs>
<rect width="390" height="340" fill="url(#sky)"/>${skyOf(p)[sky]}
<path d="M0 240V96l26-36 22 16 30-44 28 38 22 52 34 60 44 58z" fill="${p.far}"/><path d="M48 76l30-44 28 38-20 30-12-34z" fill="${p.light}" opacity=".6"/>
<path d="M390 240V84l-30-40-26 34-22-14-30 62-36 62-40 52z" fill="${p.far}"/><path d="M360 44l-26 34 8 40 20-44 28 30V84z" fill="${p.light}" opacity=".55"/>
<rect y="150" width="390" height="90" fill="url(#fade)" opacity=".7"/>
<path d="M0 240V140l34-20 30 26 36-10 40 50 38 54z" fill="${p.mid}"/><path d="M390 240V132l-36-24-30 34-28-6-40 52-34 52z" fill="${p.mid}"/>
<g fill="${p.mist}" opacity=".5" filter="url(#soft6)">${puffs(196, 9, 3)}</g>
<g fill="${p.back}">${row(0, 150, 150, 222, 26, 22)}${row(390, 146, 248, 222, 24, 22)}<path d="M0 240V162l150 68v10zM390 240V158l-142 72v10z"/></g>
<g class="mist" fill="${p.mist}" opacity=".55" filter="url(#soft6)">${puffs(210, 8, 5)}</g>
<g fill="${p.bush}" opacity=".8" filter="url(#soft2)">${bush}</g>
<g fill="${p.front}">${row(-6, 176, 118, 234, 22, 30)}${row(396, 170, 282, 234, 20, 30)}<path d="M0 240V190l118 46v4zM390 240V184l-108 52v4z"/></g>
<rect y="236" width="390" height="104" fill="url(#lake)"/>
<g opacity=".4" filter="url(#soft2)"><path d="M0 236h124L0 292z" fill="${p.front}"/><path d="M390 236H278l112 60z" fill="${p.front}"/></g>
<ellipse cx="195" cy="262" rx="74" ry="22" fill="#fff" opacity=".45" filter="url(#soft6)"/><g fill="#fff" opacity=".32">${shimmer}</g>
<g class="mist" fill="${p.mist}" opacity=".8" filter="url(#soft6)" style="${late(11)}">${puffs(226, 11, 9)}</g>
<g fill="${REDS[0]}" opacity=".85">${afloat}</g>
<g fill="none" stroke="${p.mist}" stroke-width=".9">${rings}</g>
<g transform="translate(195 304) scale(1 -.9)" fill="${p.ink}" opacity=".3" filter="url(#soft2)">${person}</g><g transform="translate(195 304)" fill="${p.ink}">${person}</g>
<g class="sway"><g fill="${REDS[1]}" opacity=".5" filter="url(#soft2)">${blooms}</g><path d="M392 2C352 20 304 44 224 30M372 12c-14 26-34 56-58 96M356 36c10 30 20 60 32 96M326 30l-16-14M300 40c-6 12-12 22-22 36M362 64l-14 74M270 39l-8-12" stroke="${p.branch}" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M392-2c-16 10-30 18-46 24" stroke="${p.branch}" stroke-width="5" fill="none" stroke-linecap="round"/>${leaves}</g>
${falling}<rect width="390" height="340" fill="url(#edge)"/></svg>`);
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
  const on = { chat: "messages", theirs: "feed" }[route.name] ?? route.name;
  const item = (name, label, icon, count) => h("button", { type: "button", "aria-current": on === name ? "page" : undefined, onclick: () => go(name) }, icon, h("span", { text: label }), count ? h("span", { class: "badge", text: String(count), "aria-label": `${count} new` }) : null);
  const settings = item("settings", "Settings", ico("gear"));
  settings.classList.add("wide");
  return h("nav", { "aria-label": "Main" }, h("span", { class: "brand" }, own("mark", MARK), h("span", { text: "Moonlight" })), item("feed", "Feed", ico("feed")), item("messages", "Messages", ico("messages"), unread()), item("pages", "Page", ico("pages")), item("find", "Find", ico("find"), s.asking.length), item("visibility", "Visibility", moon(mode())), settings);
}
const note = () => (ui.note ? h("p", { class: "note", role: "status", text: ui.note }) : null);
const warn = () => h("button", { type: "button", class: "warn", role: "status", "aria-label": lost, "data-tip": lost, text: "!" });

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
      field("Title", title), field("About you", text),
      field("Photo", h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", onchange: async (e) => { const f = e.target.files[0]; if (f && (await act("photo", f, f.type))) loadMine(); } }), `A JPEG, PNG or WebP of up to 1 MB. It stays on ${COMPUTER}.`),
      h("div", { class: "acts" }, h("button", { class: "btn red", text: "Save" }), btn("Cancel", () => { ui.editPage = false; render(); })));
  };
  const who = () => h("div", { class: "in" }, h("p", { class: "small soft", text: "Tick the people who can open your page. Their computers keep a copy of your posts." }),
    s.people.length ? s.people.map((p) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: p.mayPhoto, onchange: (e) => act("share", { key: p.key, on: e.target.checked }) }), nameOf(p))) : h("p", { class: "small", text: "You haven't met anyone yet." }),
    h("div", { class: "acts" }, btn("Done", () => { ui.who = false; render(); })));
  return h("section", { class: "card" }, cover, ui.editPage ? form() : ui.who ? who() : h("div", { class: "in" },
    h("div", {}, h("h2", { text: s.page.title || "Your page" }), h("p", { class: "small soft", style: "margin-top:4px", text: `${open === 1 ? "1 person" : `${open} people`} can open it and get your posts.` })),
    s.page.text ? h("p", { class: "body", text: s.page.text }) : h("p", { class: "small soft", text: "Add a title and a line about you." }),
    h("div", { class: "acts" }, btn("Edit", () => { ui.editPage = true; render(); }, "red"), btn("Who can open it", () => { ui.who = true; render(); }))));
}
function shared() {
  const list = s.people.filter((p) => p.shares);
  return h("section", {}, h("h2", { text: "Shared with you", style: "margin-bottom:8px" }),
    list.length ? list.map((p) => h("button", { type: "button", class: "plain", onclick: () => go("theirs", p.key) }, avatar(p), h("span", { class: "grow" }, h("strong", { text: `${nameOf(p)}'s page` }), h("br"), h("span", { class: "small soft", text: p.online ? "Online now" : "Offline. You can open it when they're online." })))) : h("p", { class: "small soft", text: "Pages people share with you appear here." }));
}
const blobs = new Map();
function mediaOf(key, m) {
  const id = `${key ?? ""}/${m.id}`, video = m.type.startsWith("video/");
  if (key && !m.have) return h("div", { class: "media wait", text: video ? "Fetching the video…" : "Fetching the photo…" });
  const url = blobs.get(id);
  if (url) return video ? h("video", { class: "media", src: url, controls: true, preload: "metadata", playsInline: true }) : h("img", { class: "media", src: url, alt: "Photo" });
  if (url === undefined) {
    blobs.set(id, "");
    call("media-get", { key, id: m.id }).then((r) => (r.ok ? r.blob() : null)).then((b) => { if (b) blobs.set(id, URL.createObjectURL(b)); ui.loaded++; render(); });
  }
  return h("div", { class: "media wait" });
}
function post(p, who) {
  const by = who ?? { key: "me", name: s.name || "You" }, open = who ? () => go("theirs", who.key) : () => go("pages");
  return h("article", { class: "post" },
    h("div", { class: "by" }, h("button", { type: "button", class: "who", onclick: open }, avatar(by, true), h("span", {}, h("strong", { text: nameOf(by) }), h("br"), h("span", { class: "tiny soft", text: when(p.at) }))),
      who ? null : ui.deleting === p.id ? h("span", { class: "acts" }, btn("Delete", () => act("post-delete", { id: p.id }), "red"), btn("Keep", () => { ui.deleting = null; render(); })) : btn("Delete", () => { ui.deleting = p.id; render(); })),
    p.text ? h("p", { class: "body", text: p.text }) : null,
    p.media.length ? h("div", { class: `shots n${p.media.length}` }, p.media.map((m) => mediaOf(who?.key, m))) : null);
}
function composer() {
  const send = async (e) => {
    e.preventDefault();
    const form = e.target, files = [...form.files.files].slice(0, 4), text = form.text.value, media = [];
    ui.posting = true; render();
    for (const file of files) {
      const r = await call("media", file, file.type || "application/octet-stream");
      if (!r.ok) { ui.posting = false; ui.note = r.status === 413 ? "That file is over 50 MB." : (await r.json()).error; return render(); }
      media.push((await r.json()).id);
    }
    ui.posting = false;
    if (await act("post-create", { text, media })) {
      for (const e of document.querySelectorAll("[data-keep=post],[data-files]")) e.value = "";
      ui.picked = 0;
    }
    last = ""; render();
  };
  return h("form", { class: "card compose", onsubmit: send }, h("div", { class: "in" },
    h("textarea", { name: "text", "data-keep": "post", rows: 3, maxLength: 5000, placeholder: "Write a post", "aria-label": "Post text" }),
    h("div", { class: "acts" }, h("label", { class: "btn pick" }, ico("plus", 18), ui.picked ? `${ui.picked === 1 ? "1 file" : `${Math.min(ui.picked, 4)} files`} chosen` : "Photos or video", h("input", { type: "file", name: "files", "data-files": "1", multiple: true, onchange: (e) => { ui.picked = e.target.files.length; render(); }, accept: "image/jpeg,image/png,image/webp,video/mp4,video/webm" })),
      h("span", { class: "grow" }), h("button", { class: "btn red", disabled: ui.posting, text: ui.posting ? "Posting…" : "Post" })),
    h("p", { class: "tiny soft", text: "Up to 4 photos or videos, 50 MB each. People who can open your page get a copy." })));
}
function feed() {
  const all = [...s.posts.map((p) => [p, null]), ...s.people.flatMap((who) => (who.posts ?? []).map((p) => [p, who]))].sort((a, b) => b[0].at - a[0].at);
  return h("div", { class: "main" }, h("div", { class: "pad" }, h("h1", { text: "Feed" }), note(), composer(),
    all.length ? all.map(([p, who]) => post(p, who)) : h("p", { class: "small soft", text: "Your posts appear here, with posts from people who let you open their page." })));
}
const pages = () => h("div", { class: "main" }, h("div", { class: "pad" }, h("h1", { text: "Your page" }), note(), myPage(),
  h("h2", { text: "Your posts" }), s.posts.length ? s.posts.map((p) => post(p, null)) : h("p", { class: "small soft", text: "You haven't posted yet. Write a post in your feed." }), shared()));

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
  if (!p) return h("div", { class: "main" }, h("div", { class: "empty" }, btn("Back to your feed", () => go("feed"))));
  return h("div", { class: "main" }, h("div", { class: "pad" },
    h("div", { class: "head left" }, round("back", "Back to your feed", () => go("feed"), "bare"), h("h1", { text: `${nameOf(p)}'s page`, style: "font-size:26px" })),
    !page || page.loading ? h("p", { class: "soft", role: "status", text: `Opening it from ${nameOf(p)}'s computer…` })
      : page.error ? h("p", { class: "small soft", role: "status", text: p.online ? page.error : `${nameOf(p)} is offline. These are the posts kept on ${COMPUTER}.` })
        : h("section", { class: "card" }, page.src ? h("img", { class: "cover tall", src: page.src, alt: `${nameOf(p)}'s photo` }) : scene(""), h("div", { class: "in" }, h("h2", { text: page.title || nameOf(p) }), page.text ? h("p", { class: "body", text: page.text }) : null)),
    (p.posts ?? []).length ? p.posts.map((x) => post(x, p)) : h("p", { class: "small soft", text: "No posts yet." })));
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
      s.seen.length ? s.seen.map((o) => h("div", { class: "plain" }, h("p", { class: "grow any", text: o.text }), o.asked ? h("span", { class: "small soft", text: "Asked, waiting" }) : h("span", { class: "acts" }, o.open ? btn("Follow", () => act("follow", { pub: o.pub })) : null, btn("Ask to meet", () => act("ask", { pub: o.pub }), "red")))) : h("p", { class: "small soft", text: stateLine() || "No one else is searching these topics now. People appear here as they start." })) : null))));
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
    sec("Your posts", h("label", {}, two("Let anyone follow you", "People who find your profile under your topics can open your page and get your posts without asking. They can message you, and you can block them."), h("input", { type: "checkbox", checked: s.openFollow, onchange: (e) => act("open-follow", { on: e.target.checked }) }))),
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

const SCREENS = { feed, messages: () => h("div", { class: "main" }, h("div", { class: "empty" }, scene("round", mode()), h("p", { text: "Choose a conversation." }))), chat, pages, theirs, find, visibility, settings };
function render() {
  const app = document.getElementById("app");
  if (!gate && !s) return;
  const first = !gate && !s.name && !s.phone, name = gate ? "gate" : first ? "welcome" : SCREENS[route.name] ? route.name : "feed";
  if (name === "theirs" && person() && !ui.theirs[route.key]) return loadTheirs(route.key);
  const now = JSON.stringify([s, route, ui, lost, gate]);
  if (now === last) return;
  const playing = [...app.querySelectorAll("video")].find((v) => !v.paused && !v.ended);
  if (playing) return void playing.addEventListener("pause", render, { once: true });
  last = now;
  const kept = new Map([...app.querySelectorAll("[data-keep]")].map((e) => [e.dataset.keep, e.value]));
  const files = app.querySelector("[data-files]")?.files;
  const active = document.activeElement?.dataset?.keep, at = active ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const thread = app.querySelector(".thread"), atEnd = !thread || thread.scrollHeight - thread.scrollTop - thread.clientHeight < 40, same = thread?.dataset.thread === route.key, top = thread?.scrollTop;
  const scrolled = app.querySelector(".main")?.scrollTop, wasRoute = app.dataset.route;
  const split = !gate && !first && SPLIT.includes(name);
  app.toggleAttribute("data-bare", Boolean(gate) || first);
  app.toggleAttribute("data-split", split);
  app.setAttribute("data-route", name);
  app.replaceChildren(...[...(gate ? [signIn()] : first ? [welcome()] : [nav(), listPane(), SCREENS[name](), split ? h("div", { class: "aside" }, h("div", { class: "pad" }, myPage(), shared())) : null]), lost ? warn() : null].filter(Boolean));
  for (const e of app.querySelectorAll("[data-keep]")) {
    if (kept.has(e.dataset.keep)) e.value = kept.get(e.dataset.keep);
    if (e.dataset.keep === active) { e.focus(); try { e.setSelectionRange(...at); } catch {} }
  }
  const picker = app.querySelector("[data-files]");
  if (picker && files?.length) picker.files = files;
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
