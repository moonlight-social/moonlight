const part = (at) => import(at).catch(() => new Promise(() => setTimeout(() => location.reload(), 1000)));
const [{ stepsOn }, { subscribeOn }, { tipsOn }, { leaveOn }, { isWebAddress, sitesOn }, { sharesOn }, { isMeantAsHandle }, { tidyTyped, usernamesOn }, { aiOn }, { accountsOn, followed }, { shopOn }, { referralsOn }, { ico, moon, redraw }] = await Promise.all(["/steps.js", "/subscribe.js", "/tip.js", "/leave.js", "/sites.js", "/share.js", "/handle.js", "/username.js", "/ai.js", "/accounts.js", "/shop.js", "/referrals.js", "/icons.js"].map(part));

const HERE = ["localhost", "127.0.0.1"].includes(location.hostname);
const COMPUTER = HERE ? "this computer" : "your computer";
const given = new URLSearchParams(location.hash.slice(1)).get("key");
if (given) { localStorage.setItem("key", given); history.replaceState(null, "", "/"); }
addEventListener("hashchange", () => { if (location.hash.startsWith("#key=")) location.reload(); });
const KEY = localStorage.getItem("key");
const call = (action, body, type, key = KEY) => fetch(`/api/${action}`, {
  method: body === undefined ? "GET" : "POST",
  headers: { authorization: `Bearer ${key}`, ...(type && { "content-type": type }) },
  body: body === undefined ? undefined : type ? body : JSON.stringify(body),
});

let s = null, route = history.state?.name ? history.state : { name: "feed" }, last = "", gate = null, lost = "";
const ui = { reload: false, note: "", search: "", menu: false, blocking: false, editPage: false, wantOpen: false, who: false, theirs: {}, faces: {}, mine: null, back: null, hadCode: false, loaded: 0, deleting: null, query: "", emoji: false, pick: null, talk: null, picked: null, unlocking: {}, acting: null, writing: null, rewriting: null, unpaying: null, web: {}, alerts: localStorage.getItem("alerts") === "1" };

async function act(action, body = {}, type) {
  const r = await call(action, body, type);
  ui.note = r.ok ? "" : (await r.json()).error;
  render();
  return r.ok;
}
function go(name, key) {
  route = { name, key };
  Object.assign(ui, { note: "", menu: false, blocking: false, editPage: false, wantOpen: false, who: false, noting: null, crowd: null, deleting: null, query: "", emoji: false, pick: null, talk: null, picked: null, code: null, referring: null });
  history.pushState(route, "");
  render();
}
function toContact(key) {
  const p = s.people.find((one) => one.key === key);
  go(p?.following && !p.left ? "following" : p?.follower ? "followers" : "contacts", key);
  document.querySelector(".contact.here")?.scrollIntoView({ block: "center" });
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
const hunt = (props) => h("label", { class: "hunt" }, ico("find", 20), h("input", { type: "search", ...props }));
const own = (cls, html) => { const e = h("span", { class: cls, "aria-hidden": "true" }); e.innerHTML = html; return e; };
const STAR = '<svg viewBox="0 0 100 100"><path fill="#d81f4a" d="M50 0C54 36 64 46 100 50C64 54 54 64 50 100C46 64 36 54 0 50C36 46 46 36 50 0Z"/></svg>';
const wordmark = () => h("span", { class: "wm", role: "img", "aria-label": "Moonlight" }, h("span", { class: "ink", text: "M" }), h("span", { class: "o" }, h("span", { class: "ink", text: "o" }), own("star", STAR)), h("span", { class: "ink", text: "onlight" }));
const MARK = `<svg viewBox="0 0 1000 1000" width="30" height="30"><path fill="currentColor" fill-rule="evenodd" d="M479 20L461 21L431 25L384 34L355 42L332 50L317 56L291 68L250 90L232 101L206 120L174 147L155 166L140 183L127 197L109 222L92 247L83 262L69 289L60 307L44 350L36 377L31 399L24 437L21 477L20 504L21 528L25 571L30 597L36 624L43 647L51 669L61 694L69 712L90 750L102 769L117 789L147 826L176 854L194 870L213 885L234 900L251 911L290 932L311 942L335 951L354 957L383 966L403 970L430 975L476 980L526 979L570 975L596 971L617 966L647 958L667 950L708 933L749 911L768 899L789 884L824 855L854 825L884 788L899 767L911 750L932 711L950 667L958 646L965 620L970 600L975 572L979 529L980 493L978 481L977 480L977 481L974 490L968 528L963 547L958 565L945 602L937 619L920 651L909 668L894 688L875 711L861 727L837 749L816 766L796 780L770 796L734 814L708 824L684 832L658 838L634 843L613 845L581 847L554 846L532 845L493 839L471 834L442 825L422 817L401 808L379 796L353 780L336 768L333 765L333 764L337 764L376 778L401 785L424 790L452 795L473 797L500 798L530 797L537 796L541 794L539 792L536 791L499 785L470 778L441 768L414 756L387 741L359 722L342 709L317 687L291 658L271 632L252 601L241 580L230 553L222 529L215 499L209 465L207 460L205 462L204 466L202 497L203 528L206 550L210 579L215 601L223 627L237 664L237 666L236 667L232 664L223 653L211 634L202 619L188 591L176 559L166 529L163 513L156 471L153 430L154 406L155 384L161 346L166 325L177 290L186 266L202 233L220 204L232 186L249 166L266 147L294 120L318 101L349 81L382 63L406 52L437 41L470 32L510 26L520 23L520 22L517 21L510 20ZM562 85L521 90L490 98L461 108L440 117L419 128L404 138L388 151L391 150L411 139L435 127L458 118L486 109L511 103L531 100L553 98L578 98L594 98L616 100L655 108L687 118L709 128L731 138L760 155L766 157L772 157L776 155L778 152L777 148L774 144L751 129L732 119L714 110L685 100L655 92L628 87L591 84ZM825 198L822 200L820 203L820 206L821 210L836 229L855 257L872 289L882 312L890 337L895 356L900 385L902 407L903 432L901 458L897 487L892 511L883 540L876 559L863 587L852 607L852 609L862 596L873 579L882 562L893 537L902 512L911 476L914 452L916 419L915 389L910 355L904 327L894 297L885 275L872 251L855 225L843 208L835 200L830 198Z"/><path fill="#d81f4a" d="M799 109L797 112L796 119L790 163L788 167L783 169L738 174L730 177L732 179L736 180L783 185L788 188L791 193L796 240L799 246L800 244L801 239L807 192L809 188L814 186L862 180L866 179L868 177L864 175L860 174L815 169L809 167L807 162L801 115L801 111ZM555 289L553 291L551 298L540 397L539 402L538 405L535 407L532 407L432 419L423 420L421 422L424 424L431 425L532 437L535 437L538 439L540 445L550 541L553 551L554 554L555 554L556 551L558 541L569 444L571 439L574 437L578 436L679 425L685 424L688 422L686 420L678 419L578 407L573 406L571 405L570 402L568 393L558 301L556 292Z"/></svg>`;
if (matchMedia("(prefers-reduced-motion:no-preference)").matches) {
  const splash = h("div", { class: "splash", "aria-hidden": "true" }, own("mark", MARK), wordmark());
  splash.addEventListener("animationend", (e) => { if (e.target === splash) splash.remove(); });
  document.body.append(splash);
}
const TONES = {
  night: { leaf: ["#d81f4a", "#b3173c", "#e8345c", "#c8102e"], petals: 7, slow: 1.2, glows: 34, mist: "#eafafa", shade: "#04161d", feet: [672, 552], top: 40 },
  day: { leaf: ["#ffffff", "#d81f4a", "#e6f7ff", "#b3173c"], petals: 22, slow: 1.25, mist: "#f2f8ff", shade: "#0b1c3d", feet: [672, 566], top: 70 },
  dusk: { leaf: ["#bfe0ff", "#d8f4ff", "#9fd0ff", "#ffd9b0"], petals: 30, slow: 1.1, mist: "#ffe9da", shade: "#120b16", feet: [672, 640], top: 130 },
};
const tone = () => { const hour = new Date().getHours(); return hour >= 20 || hour < 5 ? "night" : hour >= 17 || hour < 7 ? "dusk" : "day"; };
const STARTED = Date.now();
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const late = (seconds) => `animation-delay:calc(var(--t) - ${seconds.toFixed(2)}s)`;
const PETAL = "M0-4C2.6-2 2.6 2 0 4C-2.6 2-2.6-2 0-4z";
function scene(cls, sky = "open", at = tone()) {
  const p = TONES[at], r = dice(11), full = /tall|hero|round/.test(cls), dim = sky === "hidden" ? 0.55 : sky === "met" ? 0.25 : 0;
  const puffs = Array.from({ length: 9 }, () => `<ellipse cx="${(r() * 1500 - 80).toFixed(0)}" cy="${(p.feet[1] - 110 + r() * 60).toFixed(0)}" rx="${(110 + r() * 160).toFixed(0)}" ry="${(18 + r() * 22).toFixed(0)}"/>`).join("");
  const falling = Array.from({ length: p.petals }, (_, n) => `<g class="fall" style="--x:${(120 + r() * 1280).toFixed(0)}px;--dx:${(-420 + r() * 220).toFixed(0)}px;--r:${(300 + r() * 600).toFixed(0)}deg;${late(n * 1.9)};animation-duration:${((13 + r() * 14) * p.slow).toFixed(1)}s"><path d="${PETAL}" transform="scale(${(1.6 + r() * 2.2).toFixed(2)})" fill="${p.leaf[n % 4]}"/></g>`).join("");
  const glows = Array.from({ length: p.glows ?? 0 }, (_, n) => { const x = (r() * 1344).toFixed(0), y = (p.top + 150 + r() * 430).toFixed(0), size = 2 + r() * 2.4; return `<g class="glow" style="${late(n * 0.9)};animation-duration:${(7 + r() * 8).toFixed(1)}s"><circle cx="${x}" cy="${y}" r="${(size * 4).toFixed(1)}" fill="#d9ff9a" opacity=".22"/><circle cx="${x}" cy="${y}" r="${size.toFixed(1)}" fill="#f6ffd6"/></g>`; }).join("");
  const rings = [0, 1, 2].map((n) => `<ellipse class="ring" cx="${p.feet[0]}" cy="${p.feet[1]}" rx="210" ry="30" style="${late(n * 2)}"/>`).join("");
  return own(`art ${cls}`, `<svg viewBox="${cls === "whole" ? "0 0 1344 768" : full ? `0 ${p.top} 1344 600` : `0 ${p.top + 130} 1344 300`}" preserveAspectRatio="xMidYMid slice" style="--t:${((STARTED - Date.now()) / 1000).toFixed(2)}s">
<defs><filter id="soft" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="22"/></filter></defs>
<g class="pan" style="animation-delay:var(--t)"><image href="/${at}.webp" width="1344" height="768"/>
<g class="mist" fill="${p.mist}" opacity=".32" filter="url(#soft)">${puffs}</g>
<g fill="none" stroke="${p.mist}" stroke-width="2.4" opacity=".8">${rings}</g></g>${falling}${glows}
${dim ? `<rect width="1344" height="768" fill="${p.shade}" opacity="${dim}"/>` : ""}</svg>`);
}

const btn = (label, run, cls = "") => h("button", { type: "button", class: `btn ${cls}`, text: label, onclick: run });
const round = (name, label, run, cls = "") => h("button", { type: "button", class: `round ${cls}`, "aria-label": label, title: label, onclick: run }, ico(name));
const shown = new Set();
function hideable(input) {
  const key = input.dataset.keep ?? input.name, button = round("eye", "Show", () => { if (!shown.delete(key)) shown.add(key); turn(); }, "bare");
  const turn = () => { const on = shown.has(key), label = on ? "Hide" : "Show"; input.type = on ? "text" : "password"; input.spellcheck = false; button.title = label; button.setAttribute("aria-label", label); button.replaceChildren(ico(on ? "hide" : "eye")); };
  if (shown.has(key)) turn();
  return h("span", { class: "secret" }, input, button);
}
addEventListener("submit", () => shown.clear(), true);
const field = (label, input, hint) => h("label", { class: "field" }, h("b", { text: label }), input.type === "password" ? hideable(input) : input, typeof hint === "string" ? h("small", { text: hint }) : hint ?? null);
const COLOURS = ["#7a2740", "#4a4e57", "#35506e", "#5f5a52", "#5a3a6b"];
const nameOf = (p) => p.name || "Someone";
function faceOf(p) {
  if (p.key === "me") { if (s.hasPhoto && !ui.mine) loadMine(); return ui.mine?.startsWith("blob:") ? ui.mine : null; }
  const kept = ui.faces[p.key];
  if (kept && kept.id === p.faceId) return kept.src;
  if (kept?.src) URL.revokeObjectURL(kept.src);
  if (!p.faceId) { delete ui.faces[p.key]; return null; }
  const mine = (ui.faces[p.key] = { id: p.faceId, src: null });
  (p.account ? call("account-face", { id: p.account }) : p.group ? call("group-face", { group: p.key }) : call("their-face", { key: p.key })).then(async (r) => { if (r.ok && ui.faces[p.key] === mine) { mine.src = URL.createObjectURL(await r.blob()); render(); } }).catch(() => {});
  return null;
}
function avatar(p, small, open) {
  const n = [...(p.tone ?? p.key)].reduce((a, c) => a + c.charCodeAt(0), 0), src = faceOf(p);
  return h("span", { class: `av ${small ? "s" : ""}`, onclick: open, title: open ? "Open contact" : undefined, style: `background:${COLOURS[n % COLOURS.length]}` }, src ? h("img", { src, alt: "" }) : p.name ? p.name[0].toUpperCase() : "?", p.online && !p.page ? h("i", { role: "img", "aria-label": "Online", title: "Online" }) : null);
}
const copy = async (text) => {
  try { await navigator.clipboard.writeText(text); ui.copied = text; setTimeout(() => { if (ui.copied === text) { ui.copied = null; render(); } }, 2500); } catch { ui.note = "Couldn't copy"; }
  render();
};
const copyKey = (text) => round(ui.copied === text ? "tick" : "copy", ui.copied === text ? "Copied" : "Copy", () => copy(text));
const start = async (run) => { if (s.hidden) await call("hide", { on: false }); return run(); };
const steps = stepsOn({ h, btn, round });
const names = usernamesOn({ steps, h, btn, round, field, ico, avatar, act, call, copy, copyKey, start, go: (...at) => go(...at), render: () => render(), ui, state: () => s, lenders: () => accounts.lenders() });
const checkedMark = (p) => (p.checked ? h("span", { class: "sure", role: "img", "aria-label": "Code checked", title: "Code checked" }, ico("tick", 16)) : null);
const isLinked = (p) => !p.follower && !p.following, byName = (a, b) => nameOf(a).localeCompare(nameOf(b)), linked = () => s.people.filter(isLinked).sort(byName);
const linkedMark = () => h("span", { class: "sure", role: "img", "aria-label": "Connected", title: "Connected" }, ico("group", 16));
const followMark = (p) => (p.helps ? [" ", h("span", { class: "tiny soft kind", text: "Supporting" })] : []);
const supporterMark = (one) => (one.supporter ? h("span", { class: "sure", role: "img", "aria-label": "Supporter", title: "Supporter" }, ico("heart", 14)) : null);
const many = (n, one) => `${n.toLocaleString()} ${one}${n === 1 ? "" : "s"}`;
const nameLine = (name, text, mark) => h("span", { class: "grow" }, h("strong", { text: name || "Someone" }), mark, h("span", { class: "small soft one", text }));
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dayOf = (at) => (sameDay(at, Date.now()) ? "Today" : sameDay(at, Date.now() - 864e5) ? "Yesterday" : new Date(at).toLocaleDateString([], { day: "numeric", month: "short" }));
const when = (at) => (sameDay(at, Date.now()) ? clock(at) : dayOf(at));

const mode = () => (s.hidden ? "hidden" : s.username.on || s.topics.some((t) => t.on) ? "open" : "met");
const MODES = { open: "Open to new people", met: "Connections only", hidden: "Hidden" };
const stateLine = () => (s.hidden || s.state === "online" ? "" : `Going online…${s.trouble ? ` ${s.trouble}. Trying again.` : ""}`);
const pagesNow = sitesOn({ h, btn, avatar, nameLine, call, go, ui, render });
const person = () => s.people.find((p) => p.key === route.key);
const group = () => s.groups.find((g) => g.id === route.key);
const unread = () => [...s.people, ...s.groups].reduce((n, p) => n + p.unread, 0);
const referrals = referralsOn({ h, ico, btn, round, avatar, act, go: (...at) => go(...at), dayOf, nameOf, personOf: (key) => s.people.find((p) => p.key === key), linked, alertNow: (...of) => alertNow(...of), ui, state: () => ({ ...s, route: route.name }), render: () => render() });
const SPLIT = ["messages", "chat", "newgroup", "members"];

function referralsKey() {
  const key = round("handshake", "Referrals", () => go("referrals"), "has"), news = referrals.news();
  if (news) key.append(h("span", { class: "badge", text: String(news), "aria-label": `${news} new` }));
  return key;
}
function nav() {
  const on = { chat: "messages", theirs: "feed", pages: "feed", followers: "profile", following: "profile", order: "shop" }[route.name] ?? route.name;
  const item = (name, label, icon, count) => h("button", { type: "button", "aria-current": on === name ? "page" : undefined, onclick: () => go(name) }, icon, h("span", { text: label }), count ? h("span", { class: "badge", text: String(count), "aria-label": `${count} new` }) : null);
  const settings = item("settings", "Settings", ico("gear")), contacts = item("contacts", "Contacts", ico("group")), introducing = item("referrals", "Referrals", ico("handshake"), referrals.news()), profile = item("profile", "Profile", ico("person"), s.joined.count), elsewhere = accounts.mark();
  if (elsewhere) profile.append(elsewhere);
  const sells = shop.active() ? item("shop", "Shop", ico("basket"), shop.news()) : null;
  if (shop.news()) profile.append(h("span", { class: "badge narrow", text: String(shop.news()), "aria-label": `${shop.news()} in your shop` }));
  if (on === "shop") sells ? profile.classList.add("near") : profile.setAttribute("aria-current", "page");
  for (const wide of [settings, contacts, introducing, sells].filter(Boolean)) wide.classList.add("wide");
  return h("nav", { "aria-label": "Main" }, h("span", { class: "brand" }, own("mark", MARK), wordmark()), item("feed", "Home", ico("feed")), item("messages", "Messages", ico("messages"), unread()), item("find", "Search", ico("find"), s.asking.length), contacts, introducing, sells ?? "", profile, item("visibility", "Privacy", moon(mode())), settings, accounts.opener("me"));
}
const alerted = new Map();
function alertNow(about, mark, body, account = accounts.called()) {
  alerted.get(about)?.close();
  try { alerted.set(about, new Notification(accounts.several() ? `Moonlight · ${account}` : "Moonlight", { body, tag: `${about} ${mark}` })); } catch {}
}
const note = () => null;
const updateCard = h("div", { class: "update" });
const behind = h("button", { type: "button", class: "behind", hidden: true, onclick: () => { if (route.name !== "settings") go("settings"); updateCard.scrollIntoView({ block: "center" }); if (updateCard.dataset.phase === "available") updateCard.querySelector(".act button")?.click(); } }, own("star", STAR), h("span"));
let updating = "", drawnUpdate = "";
function drawUpdate() {
  const u = s?.update;
  if (!u) return;
  if (updating === "install" && u.state !== "available") updating = "";
  if (updating === "cancel" && u.state !== "installing") updating = "";
  if (u.state === "restart" && !s.call && !s.accounts?.some((one) => one.call)) { updating = "restart"; ui.reload = u.version; }
  const now = JSON.stringify([u, updating, s.phone]);
  if (now === drawnUpdate) return;
  drawnUpdate = now;
  const phase = updating === "restart" ? "restarting" : updating === "install" ? "installing" : u.state, share = u.share ?? 0;
  if (!updateCard.firstChild) {
    updateCard.append(own("phase", '<svg viewBox="0 0 64 64"><defs><clipPath id="disc"><circle cx="32" cy="32" r="20"/></clipPath></defs><circle class="halo" cx="32" cy="32" r="27"/><circle class="dark" cx="32" cy="32" r="20"/><g clip-path="url(#disc)"><circle class="lit" cx="32" cy="32" r="20"/><circle class="shade" cx="32" cy="32" r="21"/></g><g class="orbit"><path d="M32 0c.6 3.8 1.2 4.400 5 5c-3.800.6-4.400 1.200-5 5c-.6-3.800-1.200-4.400-5-5c3.800-.6 4.400-1.200 5-5z"/></g></svg>'),
      h("div", { class: "grow" }, h("span", { class: "title" }), h("div", { class: "line" }, h("span", { class: "say", role: "status" }), h("span", { class: "share", "aria-hidden": "true" })), h("div", { class: "bar", role: "progressbar", "aria-label": "Update" }, h("i"))),
      h("span", { class: "act" }));
  }
  const at = (name) => updateCard.querySelector(name), put = (name, text) => { if (at(name).textContent !== text) at(name).textContent = text; };
  updateCard.dataset.phase = phase === "installing" && u.waiting ? "waiting" : phase;
  const news = { available: `Update to ${u.next}`, installing: `Updating ${share}%`, restart: "Restart to update", restarting: "Restarting" }[phase];
  behind.hidden = !news;
  behind.title = `Version ${u.next ?? u.version}`;
  if (news && behind.lastChild.textContent !== news) behind.lastChild.textContent = news;
  updateCard.style.setProperty("--share", phase === "installing" ? share : ["current", "restart", "restarting"].includes(phase) ? 100 : 0);
  put(".title", `Version ${u.next ?? u.version}`);
  put(".say", {
    checking: "Checking for updates", current: "Up to date", installing: u.waiting ? "Waiting for someone who has it" : "Downloading", restart: "Restarts after your call", restarting: "Restarting",
    available: u.trouble ? `Update failed: ${u.trouble}` : u.notes || "Ready",
  }[phase]);
  put(".share", phase === "installing" ? `${share}%` : "");
  at(".bar").setAttribute("aria-valuenow", share);
  const ask = async (name) => { updating = name; drawUpdate(); if (!(await act(`update-${name}`)) || name !== "restart") updating = ""; drawUpdate(); };
  const key = s.phone ? null : { available: ["Install", "install"], installing: ["Cancel", "cancel"], restart: ["Restart", "restart"] }[phase];
  if (at(".act").textContent !== (key?.[0] ?? "")) at(".act").replaceChildren(...(key ? [btn(key[0], () => { if (key[1] === "restart") ui.reload = s.update.version; ask(key[1]); })] : []));
}
const PLAIN = ["Sent", "Call ended", "No answer"];
const toast = h("div", { class: "toast", role: "status", hidden: true }, h("span", { class: "sr" }), h("span", { "aria-hidden": "true" }));
document.body.append(toast);
let noted = "", noteTimer = 0;
function tell() {
  if (ui.note === noted) return;
  const text = (noted = ui.note), [whole, typed] = toast.children, calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  clearInterval(noteTimer);
  toast.className = PLAIN.includes(text) || text === followed(s.joined) ? "toast" : "toast bad";
  toast.hidden = !text;
  whole.textContent = text;
  typed.textContent = calm ? text : "";
  if (!text) return;
  const leave = () => { noteTimer = setTimeout(() => { toast.classList.add("gone"); noteTimer = setTimeout(() => { if (ui.note === text) { ui.note = ""; render(); } }, 700); }, 3500); };
  if (calm) return leave();
  noteTimer = setInterval(() => {
    typed.textContent = text.slice(0, typed.textContent.length + 1);
    if (typed.textContent.length < text.length) return;
    clearInterval(noteTimer);
    leave();
  }, 30);
}
const warn = () => h("button", { type: "button", class: "warn", role: "status", "aria-label": lost, "data-tip": lost, text: "!" });

function listPane() {
  const q = ui.search.trim().toLowerCase();
  const people = [...s.people.filter((p) => isLinked(p) || p.messages.length), ...s.groups].filter((p) => !q || [p.id ? p.name : nameOf(p), p.text ?? "", ...p.messages.map((m) => m.text)].some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => (b.messages.at(-1)?.at ?? 0) - (a.messages.at(-1)?.at ?? 0));
  return h("div", { class: "list" },
    h("div", { class: "pad", style: "padding-bottom:14px;gap:14px" },
      h("div", { class: "head" }, h("h1", { text: "Messages" }), h("span", { class: "acts" }, referralsKey(), round("group", "Contacts", () => go("contacts")), round("find", "Search for people", () => go("find"), "red"))),
      h("button", { type: "button", class: "chip", onclick: () => go("visibility") }, moon(mode(), 20), h("span", { class: "grow", text: stateLine() || MODES[mode()] }), h("span", { class: "go", text: "Change" })),
      hunt({ "data-keep": "search", placeholder: "Search", "aria-label": "Search people and messages", value: ui.search, oninput: (e) => { ui.search = e.target.value; render(); } })),
    route.name === "messages" ? note() : null,
    s.asking.length ? h("button", { type: "button", class: "banner", onclick: () => go("find") }, h("span", { class: "grow" }, h("strong", { text: s.asking.length === 1 ? "1 person asked to connect" : `${s.asking.length} people asked to connect` })), h("span", { class: "go", text: "Review" })) : null,
    people.length ? h("div", { class: "rows" }, people.map((p) => {
      const m = p.messages.at(-1), key = p.id ?? p.key, from = !m ? "" : m.mine ? "You: " : p.id ? `${m.name || "Someone"}: ` : "";
      return h("button", { type: "button", class: "row", "aria-current": route.key === key ? "true" : undefined, onclick: () => go("chat", key) }, avatar(p.id ? { key, name: p.name, online: p.online, faceId: p.faceId, group: true } : p, false, p.id ? null : (e) => { e.stopPropagation(); toContact(key); }),
        h("span", { class: "grow" }, h("span", { class: "top" }, h("span", { class: "name", text: p.id ? p.name : nameOf(p) }), m ? h("span", { class: "tiny soft", text: when(m.at) }) : null),
          h("span", { class: "line" }, h("span", { class: m?.tip ? "last tipped" : "last" }, m?.tip ? ico("tip", 16) : null, m ? `${from}${lineOf(m)}` : p.id ? p.names.join(", ") : p.text), p.unread ? h("span", { class: "badge", text: String(p.unread) }) : null)));
    })) : h("div", { class: "empty" }, h("p", { text: q ? "Nothing matches." : "No conversations yet" }), q ? null : btn("Search for people", () => go("find"), "red")));
}

const EMOJI = "😀 😂 🥰 😍 😊 😉 😎 🤔 😅 😭 😡 😴 👍 👎 👏 🙏 💪 🙌 👋 🤝 ❤️ 🔥 ✨ 🎉 💯 🌙 ⭐ ☀️ 🌧️ 🌸 🍂 ☕ 🍷 🍕 🎂 🎵 📷 🎬 ✈️ 🏠 💼 ✅ ❌ ❓ 💬 👀 🤣 😇".split(" ");
const emojis = (input) => (ui.emoji ? h("div", { class: "emoji", role: "group", "aria-label": "Emoji" }, EMOJI.map((e) => h("button", { type: "button", text: e, onmousedown: (ev) => ev.preventDefault(), onclick: () => { input.setRangeText(e, input.selectionStart, input.selectionEnd, "end"); input.focus(); } }))) : null);
const emojiKey = () => h("button", { type: "button", class: "round bare", "aria-label": "Emoji", "aria-expanded": String(ui.emoji), onclick: () => { ui.emoji = !ui.emoji; render(); } }, ico("smile"));
const kindIn = (media) => (media?.type.startsWith("video/") ? "Video" : "Photo");
const lineOf = (m) => (m.gone ? "Deleted" : m.tip ? `Tipped ${money(m.tip)}` : m.once ? (m.opened ? "Opened" : `View once ${m.kind}`) : m.text || m.media?.name || kindIn(m.media));
const sameMessage = (x, m) => x?.id === m.id && x.mine === m.mine;
const picking = (m) => ui.acting && sameMessage(ui.acting, m);
const drafts = new Map();
const kept = (element, name) => { element.dataset.keep = name; return element; };
const still = () => { for (const video of document.querySelectorAll("#app video")) video.pause(); };
const write = (kind, at, m) => { still(); const box = document.querySelector('.composer [data-keep^="say "]'); if (box) drafts.set(box.dataset.keep, box.value); ui.acting = null; ui.writing = { kind, at, id: m.id, mine: m.mine }; render(); document.querySelector(".composer [data-keep]")?.focus(); };
const stopWriting = () => { still(); ui.writing = null; render(); document.querySelector(".composer [data-keep]")?.focus(); };
function writingIn(at, messages) {
  const m = ui.writing?.at === at && messages.find((x) => sameMessage(ui.writing, x) && !x.gone);
  if (!m) ui.writing = null;
  return m ? { ...ui.writing, m } : null;
}
const MARKS = { waiting: ["clock", "Waiting"], sent: ["tick", "Sent"], delivered: ["ticks", "Delivered"] };
function markOf(m) {
  const [icon, label] = MARKS[!m.waiting ? "delivered" : m.held ? "sent" : "waiting"];
  return h("span", { class: "sent-mark", role: "img", title: label, "aria-label": label }, ico(icon, 14));
}
function bubble(m, { at, messages, nameFor, shown, asFile, remove, forAll, closed, marked }) {
  const quoted = m.re && messages.find((x) => x.id === m.re.id && (m.re.mine === undefined || x.mine === m.re.mine)), open = picking(m);
  const act = (icon, label, run) => round(icon, label, run, "bare");
  return h("div", { class: `turn ${m.mine ? "mine" : ""}` },
    h("div", { class: `bub ${m.mine ? "mine" : ""} ${m.tip ? "gift" : ""} ${asFile ? "doc" : shown ? "pic" : ""} ${m.gone ? "gone" : ""}` },
      m.mine || !messages.group ? null : h("strong", { class: "from", text: m.name || "Someone" }),
      quoted ? h("div", { class: `quote ${quoted.mine ? "own" : ""}` }, h("strong", { text: quoted.mine ? "You" : nameFor(quoted) }), h("span", { class: "one", text: lineOf(quoted) })) : null,
      m.story && !m.gone ? h("small", { class: "to", text: "Story reply" }) : null,
      m.tip ? h("div", { class: "file tipped" }, ico("tip", 24), h("strong", { text: lineOf(m) })) : null,
      shown, m.gone ? h("span", { text: "Deleted" }) : m.text && !m.once ? h("span", { text: m.text }) : null),
    m.gone ? null : h("button", { type: "button", class: "round bare acts-key", "data-keep": `acts ${m.mine} ${m.id}`, "aria-label": "Message options", title: "Options", "aria-expanded": String(Boolean(open)), onclick: () => { ui.acting = open ? null : { id: m.id, mine: m.mine }; render(); } }, ico("more", 18)),
    h("small", { class: "at" }, m.fade ? h("span", { class: "fades", title: "Disappears", "aria-label": "Disappears" }, ico("timer", 12)) : null, `${m.edited && !m.gone ? "Edited · " : ""}${clock(m.at)}`, marked && m.mine ? markOf(m) : null),
    open ? h("div", { class: "msg-acts" }, ui.acting.sure
      ? [btn(forAll(m) ? "Delete" : "Delete for me", () => { ui.acting = null; remove(m); }, "red"), kept(btn("Keep", () => { ui.acting = null; render(); document.querySelector(`[data-keep="acts ${m.mine} ${m.id}"]`)?.focus(); }), `sure ${m.mine} ${m.id}`)]
      : [closed ? null : act("reply", "Reply", () => write("reply", at, m)), !closed && m.mine && !m.once ? act("edit", "Edit", () => write("edit", at, m)) : null, kept(act("trash", "Delete", () => { ui.acting.sure = true; render(); }), `sure ${m.mine} ${m.id}`)]) : null);
}
function composer({ at, to, messages, nameFor, send, edit, extra }) {
  const now = writingIn(at, messages), editing = now?.kind === "edit", long = editing && now.m.text.includes("\n"), common = { "data-keep": editing ? `edit ${now.id}` : `say ${at}`, maxLength: 2000, "aria-label": editing ? "Edit message" : "Message", autocomplete: "off", onkeydown: (e) => { if (e.key === "Escape" && ui.writing) stopWriting(); }, value: editing ? now.m.text : drafts.get(`say ${at}`) ?? "", oninput: () => drafts.delete(`say ${at}`) };
  const input = long ? h("textarea", { ...common, rows: Math.min(6, now.m.text.split("\n").length) }) : h("input", { ...common, type: "text", placeholder: editing ? "Edit message" : `Message ${to}` });
  const submit = async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text && !(editing && now.m.media)) return;
    if (editing) { if (await edit(now.m, text)) stopWriting(); return; }
    input.value = ""; drafts.delete(`say ${at}`);
    if (await send(text, now?.m)) { if (now) { still(); ui.writing = null; } render(); } else input.value = text;
    document.querySelector(".composer [data-keep]")?.focus();
  };
  return [emojis(input),
    now ? h("div", { class: "writing" }, ico(editing ? "edit" : "reply", 18), h("span", { class: "grow" }, h("strong", { text: editing ? "Edit" : now.m.mine ? "You" : nameFor(now.m) }), h("span", { class: "one small soft", text: lineOf(now.m) })), round("close", "Cancel", stopWriting, "bare")) : null,
    h("form", { class: "composer", onsubmit: submit }, editing ? null : extra, emojiKey(), input, h("button", { class: "round red", "aria-label": editing ? "Save" : "Send" }, ico(editing ? "tick" : "send", 20)))];
}
const heldLine = (m, online, them) => (m.waiting ? h("span", { class: "held", text: !online ? `Sends when ${them} is online` : m.old ? `Sends when ${them} updates Moonlight` : "Sending" }) : null);
function groupChat(g) {
  const kids = [], messages = Object.assign([...g.messages], { group: true }), nameFor = (m) => m.name || "Someone";
  g.messages.forEach((m, i) => {
    if (!i || !sameDay(m.at, g.messages[i - 1].at)) kids.push(h("span", { class: "day", text: dayOf(m.at) }));
    kids.push(bubble(m, { at: g.id, messages, nameFor, closed: g.closed, forAll: (x) => g.mine || x.mine, remove: (x) => act("group-message-delete", { group: g.id, id: x.id }) }), heldLine(m, g.online, "the group"));
  });
  const end = async () => { if (await act(g.mine ? "group-delete" : "group-leave", { group: g.id })) go("messages"); };
  return h("div", { class: "main" },
    h("header", { class: "chat-head" }, h("span", { class: "narrow" }, round("back", "Back to messages", () => go("messages"), "bare")), avatar({ key: g.id, name: g.name, online: g.online, faceId: g.faceId, group: true }, true),
      h("span", { class: "grow" }, h("strong", { text: g.name }), h("br"), h("span", { class: "tiny soft", text: g.names.map((name) => name || "Someone").join(", ") })),
      h("button", { type: "button", class: "round", "aria-label": "More", "aria-expanded": String(ui.menu), onclick: () => { ui.menu = !ui.menu; ui.blocking = false; render(); } }, ico("more"))),
    ui.menu ? h("div", { class: "menu" }, ui.blocking ? h("div", { class: "acts" }, btn(g.mine ? "Delete group" : "Leave group", end, "red"), btn("Cancel", () => { ui.blocking = false; render(); }))
      : [ai.tick(g.id), h("div", { class: "acts" }, g.mine ? btn("Members", () => go("members", g.id)) : null, btn(g.mine ? "Delete group" : "Leave group", () => { ui.blocking = true; render(); }))]) : null,
    note(),
    h("div", { class: "thread", "data-thread": g.id }, kids),
    g.closed ? null : composer({ at: g.id, to: g.name, messages, nameFor, send: (text, re) => act("group-message", { group: g.id, text, re: re?.id }), edit: (m, text) => act("group-message-edit", { group: g.id, id: m.id, text }) }));
}
function groupForm() {
  const g = route.name === "members" ? group() : null;
  if (route.name === "members" && !g?.mine) return h("div", { class: "main" }, h("div", { class: "empty" }, btn("Back to messages", () => go("messages"))));
  ui.picked ??= Object.fromEntries((g?.members ?? []).map((key) => [key, true]));
  const name = h("input", { type: "text", "data-keep": "group-name", maxLength: 40, required: true, value: g?.name ?? "", autocomplete: "off" });
  const save = async (e) => {
    e.preventDefault();
    const r = await call(g ? "group-members" : "group-create", { group: g?.id, name: name.value, members: Object.keys(ui.picked).filter((key) => ui.picked[key]) });
    if (r.ok) return go("chat", (await r.json()).id);
    ui.note = (await r.json()).error; render();
  };
  return h("div", { class: "main" }, h("form", { class: "pad", onsubmit: save },
    h("div", { class: "head left" }, round("back", "Back", () => go(g ? "chat" : "messages", g?.id), "bare"), h("h1", { text: g ? "Members" : "New group", style: "font-size:26px" })), note(),
    field("Name", name),
    g ? field("Picture", h("div", { class: "acts" },
      h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", onchange: async (e) => { const f = e.target.files[0], clean = f && (await plain(f)); if (f && !clean) { ui.note = "That photo can't be opened."; return render(); } if (clean) act(`group-photo/${g.id}`, clean, "image/jpeg"); } }),
      g.faceId ? btn("Remove", () => act("group-photo-remove", { group: g.id })) : null)) : null,
    h("div", { class: "box" }, s.people.filter(isLinked).map((p) => h("label", {}, avatar(p, true), h("span", { class: "grow", text: nameOf(p) }), h("input", { type: "checkbox", checked: Boolean(ui.picked[p.key]), onchange: (e) => { ui.picked[p.key] = e.target.checked; } })))),
    h("div", { class: "acts" }, h("button", { class: "btn red", text: g ? "Save" : "Create" }))));
}
const asking = (p) => (p.left ? null : h("div", { class: "asking acts" }, p.asks
  ? [btn("Accept", () => act("connect", { key: p.key }), "red"), btn("Decline", () => act("connect-decline", { key: p.key }))]
  : p.wants ? h("span", { class: "small soft", text: "Asked, waiting" }) : btn("Ask to connect", () => act("connect", { key: p.key }), "red")));
const said = (text) => h("span", { class: "small soft", text });
const backing = (p) => (!p.follower ? null : p.back ? said("Following…") : p.shut ? said("Not taking followers") : btn("Follow back", () => act("follow-back", { key: p.key })));
const leaving = (p) => {
  if (!p.following || p.left) return null;
  const stay = () => { ui.leaving = null; render(); };
  return ui.leaving === p.key ? [btn("Unfollow", async () => { ui.leaving = null; await act("unfollow", { key: p.key }); }, "red"), btn("Keep", stay)] : btn("Unfollow", () => { ui.leaving = p.key; render(); });
};
const ties = (p, here) => (isLinked(p) ? null : h("div", { class: "ties" }, p.following && here === "followers" ? said("Following") : p.followsYou && here === "following" ? said("Follows you") : null, backing(p), leaving(p), ui.leaving === p.key ? null : asking(p)));
function chat() {
  const g = group();
  if (g) return groupChat(g);
  const p = person();
  if (!p) return h("div", { class: "main" }, h("div", { class: "empty" }, h("p", { text: "This conversation no longer exists." }), btn("Back to messages", () => go("messages"))));
  const them = nameOf(p), kids = [];
  const introduced = [...(p.introduced ?? [])], upTo = (at) => { while (introduced.length && introduced[0].at <= at) kids.push(referrals.inChat(introduced.shift())); };
  p.messages.forEach((m, i) => {
    upTo(m.at);
    if (!i || !sameDay(m.at, p.messages[i - 1].at)) kids.push(h("span", { class: "day", text: dayOf(m.at) }));
    const held = m.media && isFile(m.media) && !(m.once && (m.mine || m.media.have)), asFile = held || m.once, shown = m.once && !held && !m.gone ? onceOf(p, m) : held ? fileOf(p, m) : m.media ? mediaOf(p.key, m.media, true) : null;
    if (shown && !asFile) shown.onload = shown.onloadedmetadata = () => { const t = shown.closest(".thread"); if (t && t.scrollHeight - t.scrollTop - t.clientHeight < shown.clientHeight + 80) t.scrollTop = t.scrollHeight; };
    kids.push(bubble(m, { at: p.key, messages: p.messages, nameFor: () => them, shown, asFile, closed: !isLinked(p), marked: isLinked(p), forAll: (x) => x.mine, remove: (x) => act("message-delete", { key: p.key, id: x.id, mine: x.mine }) }), isLinked(p) && m.old && p.online ? heldLine(m, p.online, them) : null);
  });
  upTo(Infinity);
  if (!p.messages.length) kids.push(h("span", { class: "day", text: `Their profile: ${p.text}` }));
  if (p.fade) kids.push(h("span", { class: "day fades" }, ico("timer", 14), `Disappear ${FADES.find(([after]) => after === p.fade)[1]} after being seen`));
  const block = (forget) => { act("block", { key: p.key, forget }); go("messages"); };
  const showCode = async () => {
    if (ui.code?.key === p.key && ui.code.groups.length) { ui.code = null; return render(); }
    ui.code = { key: p.key, groups: [] };
    const r = await call("security-code", { key: p.key }).catch(() => null);
    if (ui.code?.key !== p.key) return;
    if (r?.ok) ui.code.groups = (await r.json()).code.split(" ");
    else Object.assign(ui, { code: null, note: r ? (await r.json()).error : "Moonlight isn't answering" });
    render();
  };
  return h("div", { class: "main" },
    h("header", { class: "chat-head" }, h("span", { class: "narrow" }, round("back", "Back to messages", () => go("messages"), "bare")),
      h("button", { type: "button", class: "who grow", title: "Open contact", onclick: () => toContact(p.key) }, avatar(p, true), h("span", { class: "grow" }, h("strong", { text: them }), checkedMark(p), h("br"), h("span", { class: "tiny soft", text: p.online ? "Online now" : p.lastSeen ? `Offline since ${when(p.lastSeen)}` : "Offline" }))),
      p.online && isLinked(p) && !s.phone && !s.call ? round("call", "Call", () => ringThem(p.key)) : null,
      h("button", { type: "button", class: "round", "aria-label": "More", "aria-expanded": String(ui.menu), onclick: () => { ui.menu = !ui.menu; ui.blocking = false; render(); } }, ico("more"))),
    ui.menu ? h("div", { class: "menu" },
      names.aboutThem(p),
      ai.tick(p.key),
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: p.mayPhoto, onchange: (e) => act("share", { key: p.key, on: e.target.checked }) }), `${them} can see my posts`),
      p.canHelp ? h("label", { class: "check" }, h("input", { type: "checkbox", checked: p.helps === true, onchange: (e) => act("help", { key: p.key, on: e.target.checked }) }), h("span", { class: "grow" }, "Help share", h("br"), h("span", { class: "small soft", text: `${them}'s followers can see your internet address` }))) : null,
      !isLinked(p) ? null : field("Disappearing messages", h("select", { onchange: (e) => act("fade", { key: p.key, after: Number(e.target.value) }) }, [[0, "Off"], ...FADES].map(([after, label]) => h("option", { value: String(after), text: label, selected: after === p.fade }))), "After being seen"),
      isLinked(p) ? referrals.stops(p) : null,
      h("div", { class: "acts" }, p.shares || p.posts?.length ? btn(`See ${them}'s posts`, () => go("theirs", p.key)) : null, h("button", { type: "button", class: "btn", text: "Security code", "aria-expanded": String(ui.code?.key === p.key && ui.code.groups.length > 0), onclick: showCode }), leaving(p), ui.blocking ? null : btn("Block", () => { ui.blocking = true; render(); })),
      ui.code?.key === p.key && ui.code.groups.length ? h("div", { class: "code" },
        h("strong", { class: "digits", role: "group", "aria-label": "Security code" }, ui.code.groups.map((digits) => h("span", { text: digits }))),
        h("label", { class: "check" }, h("input", { type: "checkbox", checked: p.checked === true, onchange: (e) => act("checked", { key: p.key, on: e.target.checked }) }), `Same as ${them}'s`)) : null,
      ui.blocking ? h("p", { class: "small", text: `Block ${them}? They won't be told.` }) : null,
      ui.blocking && p.subscriber ? h("p", { class: "small", text: "Subscription still running in Stripe" }) : null,
      ui.blocking ? subscribe.ending(p) : null,
      ui.blocking ? h("div", { class: "acts" }, btn("Block and keep messages", () => block(false), "red"), btn("Block and delete messages", () => block(true), "red"), btn("Cancel", () => { ui.blocking = false; render(); })) : null) : null,
    note(),
    h("div", { class: "thread", "data-thread": p.key }, kids),
    !isLinked(p) ? asking(p) : composer({ at: p.key, to: them, messages: p.messages, nameFor: () => them, send: (text, re) => act("message", { key: p.key, text, re: re && { id: re.id, mine: re.mine } }), edit: (m, text) => act("message-edit", { key: p.key, id: m.id, mine: true, text }),
      extra: round("clip", "Attach a file", () => openMaker(p.key), "bare") }));
}

async function loadMine(what = "mine") {
  ui[what] = "loading";
  const r = await call(what === "mine" ? "my-photo" : "my-cover", {});
  ui[what] = r.ok ? URL.createObjectURL(await r.blob()) : "none";
  render();
}
const myTop = () => {
  if (s.hasPhoto && !ui.mine) loadMine();
  if (s.hasCover && !ui.back) loadMine("back");
  const face = s.hasPhoto && ui.mine?.startsWith("blob:") ? h("img", { class: "face", src: ui.mine, alt: "Your photo" }) : null;
  return h("div", { class: face ? "top has" : "top" }, s.hasCover && ui.back?.startsWith("blob:") ? h("img", { class: "backdrop", src: ui.back, alt: "" }) : scene(""), face);
};
const iFollow = () => s.people.filter((p) => isLinked(p) || (p.following && !p.left)).sort(byName), followerCount = () => s.followers + linked().length;
const tallies = () => [["following", "Following", iFollow().length + s.sites.length], ["followers", followerCount() === 1 ? "Follower" : "Followers", followerCount()]];
const about = (...acts) => h("div", { class: "in" },
  h("div", {}, h("h2", { text: s.name || "About you" }), s.page.title ? h("p", { class: "small soft", style: "margin-top:4px", text: s.page.title }) : null),
  s.page.text ? h("p", { class: "body", text: s.page.text }) : h("p", { class: "small soft", text: "Add a title and a short description of yourself" }),
  h("div", { class: "tally" }, tallies().map(([name, label, count]) => h("button", { type: "button", onclick: () => go(name) }, h("strong", { text: count.toLocaleString() }), ` ${label}`))),
  s.topics.length ? h("div", { class: "words" }, s.topics.map((t) => h("span", { class: "word", text: t.word }))) : null,
  h("div", { class: "acts" }, acts));
const myPage = () => h("section", { class: "card" }, myTop(), about(btn("Edit profile", () => { go("profile"); ui.editPage = true; render(); })));
function profile() {
  const picture = (label, action, what, has) => field(label, h("div", { class: "acts" },
    h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", onchange: async (e) => { const f = e.target.files[0], clean = f && (await plain(f)); if (f && !clean) { ui.note = "That photo can't be opened."; return render(); } if (clean && (await act(action, clean, "image/jpeg"))) loadMine(what); } }),
    has ? btn("Remove", async () => { if (await act(`${action}-remove`, {})) { ui[what] = null; render(); } }) : null));
  const form = () => {
    const name = h("input", { type: "text", "data-keep": "profile-name", maxLength: 40, required: true, value: s.name }), title = h("input", { type: "text", "data-keep": "page-title", maxLength: 80, value: s.page.title });
    const text = h("textarea", { "data-keep": "page-text", rows: 3, maxLength: 280, value: s.page.text }), topics = h("input", { type: "text", "data-keep": "page-topics", maxLength: 600, placeholder: "film photography, leeds", value: s.topics.map((t) => t.word).join(", ") });
    return h("form", { class: "in", onsubmit: async (e) => { e.preventDefault(); if (await act("page-save", { name: name.value, title: title.value, text: text.value, topics: topics.value, search: ui.wantOpen === true })) { ui.editPage = ui.wantOpen = false; render(); } } },
      field("Name", name), field("Title", title), field("About you", text), field("Topics", topics, "Anyone searching these sees your name and description"),
      picture("Photo", "photo", "mine", s.hasPhoto), picture("Background", "cover", "back", s.hasCover),
      h("div", { class: "acts" }, h("button", { class: "btn red", text: "Save" }), btn("Cancel", () => { ui.editPage = ui.wantOpen = false; render(); })));
  };
  return h("div", { class: "main" }, h("div", { class: "pad" }, h("div", { class: "head" }, h("h1", { text: "Profile" }), accounts.opener("chip me narrow")), note(),
    h("section", { class: "card" }, myTop(), ui.editPage ? form() : about(btn("Edit", () => { ui.editPage = true; render(); }, "red"), shop.button())),
    names.mine()));
}
function access() {
  const known = s.people.filter((p) => !p.follower && !p.left), all = [...known, ...s.newest.filter((p) => !known.some((one) => one.key === p.key))], open = known.filter((p) => p.mayPhoto && !p.followsYou).length + s.followers - s.withheld;
  return h("section", { class: "card" }, h("div", { class: "in" }, ui.who
    ? [...(all.length ? all.map((p) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: p.mayPhoto, onchange: (e) => act("share", { key: p.key, on: e.target.checked }) }), avatar(p, true), nameOf(p))) : [h("p", { class: "small", text: "No connections yet" })]),
      h("div", { class: "acts" }, btn("Done", () => { ui.who = false; render(); }))]
    : h("div", { class: "head" }, h("span", { class: "small soft", text: `${open === 1 ? "1 person has" : `${open.toLocaleString()} people have`} access` }), btn("Who has access", () => { ui.who = true; render(); }))));
}
function shared() {
  const list = s.people.filter((p) => p.shares);
  return h("section", {}, h("h2", { text: "Shared with you", style: "margin-bottom:8px" }),
    list.length ? list.map((p) => h("button", { type: "button", class: "plain", onclick: () => go("theirs", p.key) }, avatar(p), h("span", { class: "grow" }, h("strong", { text: `${nameOf(p)}'s posts` }), h("br"), h("span", { class: "small soft", text: p.online ? "Online now" : "Offline" })))) : h("p", { class: "small soft", text: "No one yet" }));
}
const sizeOf = (bytes) => { const at = Math.min(3, Math.max(0, Math.floor(Math.log10(bytes) / 3))), size = bytes / 1000 ** at; return `${size < 10 && at ? size.toFixed(1) : Math.round(size)} ${["bytes", "KB", "MB", "GB"][at]}`; };
const isFile = (m) => !KINDS.includes(m.type) || m.size > ALONE_MOST || (m.press && !m.have);
const FILMS = /\.(mp4|m4v|mov|webm|avi|mkv)$/i, PICTURES = /\.(jpe?g|png|webp|gif|hei[cf]|tiff?|dng|avif)$/i;
const fileIcon = (type, name = "") => ico(type.startsWith("video/") || FILMS.test(name) ? "video" : type.startsWith("image/") || PICTURES.test(name) ? "photo" : "file", 24);
const wanted = new Set();
async function saveFile(key, id) {
  const r = await call("file-open", { key, id }), got = await r.json();
  if (!r.ok) { ui.note = got.error; return render(); }
  h("a", { href: got.url, download: "" }).click();
}
function saveReady() {
  for (const p of s.people) for (const m of p.messages) if (m.media?.have && !m.mine && wanted.delete(m.media.id)) saveFile(p.key, m.media.id);
}
const shareOf = (id, size) => `${s.getting[id] ?? 0}% of ${sizeOf(size)}`;
function drawGetting() {
  for (const e of document.querySelectorAll("[data-getting]")) {
    const id = e.dataset.getting, said = e.querySelector("[data-size]");
    if (said) said.textContent = shareOf(id, Number(said.dataset.size));
    e.style.setProperty("--share", s.getting[id] ?? 0);
  }
}
function fileOf(p, message) {
  const m = message.media, coming = m.asked && p.online, name = m.name ?? kindIn(m);
  const told = m.gone ? "Unavailable" : m.asked ? (coming ? shareOf(m.id, m.size) : `Downloads when ${nameOf(p)} is online`) : m.trouble ?? sizeOf(m.size);
  return h("div", { class: "file", "data-getting": m.asked ? m.id : undefined, style: `--share:${m.asked ? s.getting[m.id] ?? 0 : 0}` }, fileIcon(m.type, m.name),
    h("div", { class: "grow" }, h("strong", { text: name }), h("small", { "data-size": coming ? String(m.size) : undefined, text: told }), m.asked ? h("div", { class: "got", "aria-hidden": "true" }, h("i")) : null),
    message.mine || m.gone ? null
      : m.have ? round("down", "Save", () => saveFile(p.key, m.id), "bare")
        : m.asked ? round("close", "Cancel", () => { wanted.delete(m.id); act("file-stop", { key: p.key, id: message.id }); }, "bare")
          : round("down", "Download", () => { if (!message.once) wanted.add(m.id); act("file-get", { key: p.key, id: message.id }); }, "bare"));
}
const FADES = [[300_000, "5 minutes"], [86_400_000, "24 hours"], [604_800_000, "7 days"]];
const viewer = h("dialog", { class: "viewer", "aria-label": "Viewer", tabIndex: -1 });
let playing = null;
document.body.append(viewer);
viewer.addEventListener("close", () => { if (!playing) return; clearTimeout(playing.timer); if (playing.url) giveBack(playing); playing = null; viewer.replaceChildren(); render(); });
viewer.addEventListener("keydown", (e) => { if (e.target.tagName !== "INPUT" && playing?.move && ["ArrowLeft", "ArrowRight"].includes(e.key)) playing.move(e.key === "ArrowLeft" ? -1 : 1); });
function giveBack({ url, once }) { if (url.startsWith("blob:")) URL.revokeObjectURL(url); else if (once) call("once-close", { url }).catch(() => {}); }
const madeUrl = async (r) => (r.headers.get("content-type") === "application/json" ? (await r.json()).url : URL.createObjectURL(await r.blob()));
function openViewer(next) {
  playing = next;
  if (!viewer.open) viewer.showModal();
  viewer.focus();
  showCall();
}
const viewed = (video, url, more = {}) => (video ? h("video", { src: url, autoplay: true, playsInline: true, ...more }) : h("img", { src: url, alt: "Photo", ...more }));
const viewHead = (who, at, ...keys) => h("header", {}, avatar(who, true), h("span", { class: "grow" }, h("strong", { text: nameOf(who) }), h("br"), h("span", { class: "tiny", text: at })), ...keys, round("close", "Close", () => viewer.close(), "bare"));
async function openOnce(p, m) {
  if (ui.opening) return;
  ui.opening = true;
  const { text, at, kind } = m, r = await call("once-open", { key: p.key, id: m.id }).catch(() => null);
  ui.opening = false;
  if (!r?.ok) { ui.note = r ? (await r.json()).error : "Moonlight isn't answering"; return render(); }
  const url = await madeUrl(r);
  openViewer({ url, once: true });
  viewer.replaceChildren(viewHead(p, when(at)), h("div", { class: "scene" }, viewed(kind === "video", url, kind === "video" ? { controls: true } : {})), text ? h("p", { class: "says", text }) : "");
}
function onceOf(p, m) {
  const label = m.kind === "video" ? "Video" : "Photo", ready = !m.mine && !m.opened && m.media?.have;
  const card = [ico("once", 24), h("span", { class: "grow" }, h("strong", { text: ready ? `View ${m.kind}` : label }), h("small", { text: m.opened ? "Opened" : m.media?.gone ? "Unavailable" : m.mine || ready ? "View once" : "Fetching…" }))];
  return ready ? h("button", { type: "button", class: "file", onclick: () => openOnce(p, m) }, card) : h("div", { class: "file" }, card);
}
const STORY_SHOWS = 6000;
const readyStories = (p) => (p.stories ?? []).filter((story) => story.media.every((m) => m.have || m.press || m.asked));
const newStory = (p) => readyStories(p).some((story) => story.at > (p.storyAt ?? 0));
const tellers = () => s.people.filter((p) => readyStories(p).length).sort((a, b) => newStory(b) - newStory(a) || b.stories.at(-1).at - a.stories.at(-1).at);
function openStories(who) {
  const line = who ? tellers().map((p) => p.key) : ["me"], from = who ? line.indexOf(who.key) : 0, list = (key) => (key === "me" ? s.stories : readyStories(s.people.find((p) => p.key === key) ?? {}));
  if (from < 0 || !list(line[from]).length) return;
  const first = who ? list(who.key).findIndex((story) => story.at > (who.storyAt ?? 0)) : 0;
  const move = (by) => { const now = playing, all = list(now.key), i = all.findIndex((x) => x.id === now.id), next = i < 0 ? all[0] : all[i + by]; if (next) return showStory(now.key, next.id); const at = line.indexOf(now.key) + by, other = line[at] && list(line[at]); if (other?.length) return showStory(line[at], (by > 0 ? other[0] : other.at(-1)).id); if (by > 0) viewer.close(); };
  async function showStory(key, id) {
    clearTimeout(playing?.timer);
    if (playing?.url) giveBack(playing);
    const mine = key === "me", teller = mine ? { key, name: s.name } : s.people.find((p) => p.key === key), all = list(key), story = all.find((x) => x.id === id), media = story.media[0], video = media?.type.startsWith("video/");
    const now = { key, id, move, left: STORY_SHOWS };
    openViewer(now);
    const bars = h("div", { class: "bars", "aria-hidden": "true" }, all.map((x) => h("i", { class: x.at < story.at ? "done" : x === story ? "now" : "" }, h("b")))), scene = h("div", { class: "scene" });
    const bar = bars.querySelector(".now b"), hold = () => { if (!now.since) return; clearTimeout(now.timer); now.left -= Date.now() - now.since; now.since = 0; bar.style.animationPlayState = "paused"; if (video) scene.querySelector("video")?.pause(); };
    const run = (ms) => { if (playing !== now || now.since) return; now.since = Date.now(); if (ms) { now.left = ms; bar.style.animationDuration = `${ms}ms`; } bar.style.animationName = "fill"; bar.style.animationPlayState = "running"; if (video) scene.querySelector("video")?.play().catch(() => {}); now.timer = setTimeout(() => move(1), Math.max(300, now.left)); };
    const say = async (text) => { if (await act("message", { key, text, story: id })) { ui.note = "Sent"; render(); return true; } };
    const input = h("input", { type: "text", maxLength: 2000, placeholder: "Reply", "aria-label": "Reply", autocomplete: "off", onfocus: hold, onblur: () => run() });
    const drop = async () => { hold(); if (await act("story-delete", { id })) (all.length > 1 ? move(all.at(-1) === story ? -1 : 1) : viewer.close()); };
    viewer.replaceChildren(bars, viewHead(teller, when(story.at), mine ? round("trash", "Delete", drop, "bare") : ""), scene,
      h("button", { type: "button", class: "side prev", "aria-label": "Previous", onclick: () => move(-1) }), h("button", { type: "button", class: "side next", "aria-label": "Next", onclick: () => move(1) }),
      media && story.text ? h("p", { class: "says", text: story.text }) : "",
      mine || !(isLinked(teller) || teller.tips) ? "" : !isLinked(teller) ? h("div", { class: "answer" }, h("div", { class: "composer" }, round("tip", "Tip", () => { hold(); tip.open(key, () => run()); }, "give"))) : h("form", { class: "answer", onsubmit: async (e) => { e.preventDefault(); const text = input.value.trim(); if (text && (await say(text))) { input.value = ""; input.blur(); } } },
        h("div", { class: "rxs" }, REACTIONS.map((emoji) => h("button", { type: "button", text: emoji, "aria-label": `Send ${emoji}`, onclick: () => say(emoji) }))), h("div", { class: "composer" }, input, teller.tips ? round("tip", "Tip", () => { hold(); tip.open(key, () => run()); }, "give") : null, h("button", { class: "round red", "aria-label": "Send" }, ico("send", 20)))));
    if (!mine) call("story-read", { key, id });
    if (!media) { scene.append(h("p", { class: "told", text: story.text })); return run(STORY_SHOWS); }
    const stage = (m) => (m.have || mine ? "have" : m.asked ? "asked" : "press"), was = stage(media);
    if (was !== "have") {
      scene.append(awaited(key, media, video));
      now.look = () => { const m = list(key).find((x) => x.id === id)?.media[0]; if (m && stage(m) !== was) showStory(key, id); };
      return;
    }
    const r = await call(isLarge(media.size) ? "media-link" : "media-get", { ...(!mine && { key }), id: media.id }).catch(() => null);
    if (playing !== now) return;
    if (!r?.ok) return move(1);
    now.url = await madeUrl(r);
    if (playing !== now) return giveBack(now);
    const seen = viewed(video, now.url);
    if (video) seen.addEventListener("loadedmetadata", () => run(Number.isFinite(seen.duration) ? seen.duration * 1000 : STORY_SHOWS), { once: true });
    else run(STORY_SHOWS);
    scene.append(seen);
  }
  showStory(line[from], list(line[from])[Math.max(0, first)].id);
}
const storyRow = () => h("div", { class: "stories" },
  h("button", { type: "button", onclick: () => openMaker(null, true) }, h("span", { class: "halo add" }, ico("plus", 24)), h("span", { class: "tiny one", text: "Add story" })),
  s.stories.length ? h("button", { type: "button", onclick: () => openStories() }, h("span", { class: "halo" }, avatar({ key: "me", name: s.name })), h("span", { class: "tiny one", text: "Your story" })) : null,
  tellers().map((p) => h("button", { type: "button", "aria-label": `${nameOf(p)}'s story${newStory(p) ? ", new" : ""}`, onclick: () => openStories(p) }, h("span", { class: `halo ${newStory(p) ? "new" : ""}` }, avatar(p)), h("span", { class: "tiny one", text: nameOf(p) }))));
const blobs = new Map(), lent = new Map();
const isLarge = (size) => size > ALONE_MOST;
function awaited(key, m, video) {
  const p = s.people.find((one) => one.key === key), coming = m.asked && (m.shared ? s.getting[m.id] !== undefined : p?.online || p?.canHelp), at = m.shared ? { shared: m.id, size: m.size } : { key, id: m.id };
  const told = coming ? shareOf(m.id, m.size) : m.asked && p ? `Downloads when ${nameOf(p)} is online` : m.trouble ?? sizeOf(m.size);
  return h("div", { class: "media wait press", "data-getting": m.asked ? m.id : undefined, style: `--share:${m.asked ? s.getting[m.id] ?? 0 : 0}` }, ico(video ? "video" : "photo", 28), h("small", { "data-size": coming ? String(m.size) : undefined, text: told }), m.asked ? h("div", { class: "got", "aria-hidden": "true" }, h("i")) : null,
    m.asked ? round("close", "Cancel", () => act("post-stop", at), "bare") : round("down", "Download", () => act("post-get", at), "bare"));
}
function mediaOf(key, m, said) {
  const id = `${said ? "said " : ""}${key ?? ""}/${m.id}`, video = m.type.startsWith("video/"), large = isLarge(m.size);
  if (m.gone) return h("div", { class: "media wait", text: "Unavailable" });
  if (key && !m.have && (m.press || m.asked)) return awaited(key, m, video);
  if (key && !m.have) return h("div", { class: "media wait", text: video ? "Fetching the video…" : "Fetching the photo…" });
  const url = blobs.get(id);
  const again = () => { if (large && Date.now() - lent.get(id) > 10_000) { blobs.delete(id); ui.loaded++; render(); } };
  if (url) return video ? h("video", { class: "media", src: url, controls: true, preload: "metadata", playsInline: true, onerror: again }) : h("img", { class: "media", src: url, alt: "Photo", onerror: again });
  if (url === undefined) {
    blobs.set(id, "");
    lent.set(id, Date.now());
    call(large ? "media-link" : "media-get", m.shared ? { shared: m.id } : { key, id: m.id, ...(said && { said: true }) }).then(async (r) => (!r.ok ? null : large ? (await r.json()).url : URL.createObjectURL(await r.blob()))).then((from) => { if (from) blobs.set(id, from); ui.loaded++; render(); });
  }
  return h("div", { class: "media wait" });
}
const REACTIONS = ["❤️", "👍", "😂", "😮", "😢", "🔥"];
function likes(x, send, id) {
  const give = (emoji) => { ui.pick = null; send(x.liked === emoji ? "" : emoji); };
  return [...REACTIONS.filter((emoji) => x.likes?.[emoji]).map((emoji) => h("button", { type: "button", class: "rx", disabled: !send, "aria-pressed": String(x.liked === emoji), text: `${emoji} ${x.likes[emoji]}`, onclick: () => give(emoji) })),
    !send ? null : ui.pick === id ? h("span", { class: "rxs" }, REACTIONS.map((emoji) => h("button", { type: "button", text: emoji, onclick: () => give(emoji) }))) : h("button", { type: "button", class: "rx", "aria-label": "React", onclick: () => { ui.pick = id; render(); } }, ico("smile", 18))];
}
const money = ({ amount, currency }) => new Intl.NumberFormat(undefined, { style: "currency", currency, trailingZeroDisplay: "stripIfInteger" }).format(amount / 100);
const symbolOf = (currency) => new Intl.NumberFormat(undefined, { style: "currency", currency }).formatToParts(0).find((part) => part.type === "currency").value;
const saleOf = (p, who) => `${who.key} ${p.id}`;
async function unlock(p, who) {
  const at = saleOf(p, who);
  if (ui.unlocking[at]?.step === "asking") return;
  const tab = window.open("", "_blank");
  for (const video of document.querySelectorAll("#app video")) video.pause();
  ui.unlocking[at] = { step: "asking" }; ui.note = ""; render();
  let answer;
  try { const r = await call("unlock", { key: who.key, post: p.id }); answer = await r.json(); } catch { answer = { error: "Moonlight didn't answer" }; }
  if (answer.url && tab) { tab.opener = null; tab.location.replace(answer.url); } else tab?.close();
  if (answer.url) ui.unlocking[at] = { step: "paying", url: tab ? null : answer.url };
  else if (answer.paid) { const paid = ui.unlocking[at] = { step: "paid" }; setTimeout(() => { if (ui.unlocking[at] === paid) { delete ui.unlocking[at]; render(); } }, 60_000); }
  else { delete ui.unlocking[at]; ui.note = answer.error; }
  render();
}
function lockedBody(p, who) {
  const now = ui.unlocking[saleOf(p, who)], paying = now?.step === "paying", press = (label, cls) => h("button", { type: "button", class: `btn ${cls}`, disabled: !who.online, onclick: () => unlock(p, who), text: label });
  return h("div", { class: p.preview ? "locked" : "locked bare" }, p.preview ? h("img", { src: `data:image/jpeg;base64,${p.preview}`, alt: "" }) : null,
    h("div", { class: "front" }, ico("lock", 26), h("span", { class: "small", text: passing.holds(p) }),
      paying ? [h("span", { class: "small", role: "status", text: "Waiting for payment" }), now.url ? h("a", { class: "btn", href: now.url, target: "_blank", rel: "noopener noreferrer", text: "Open Stripe" }) : press("Open Stripe", "")]
        : now ? h("button", { type: "button", class: "btn red", disabled: true, text: now.step === "paid" ? "Unlocking…" : "Opening Stripe…" })
          : press(who.online ? `Unlock ${money(p.price)}` : `${money(p.price)} when online`, "red")));
}
function rewrite(p) {
  const text = h("textarea", { "data-keep": `rewrite ${p.id}`, rows: Math.min(12, Math.max(3, p.text.split("\n").length)), maxLength: 5000, "aria-label": "Post text", value: p.text }), title = p.price ? h("input", { type: "text", "data-keep": `retitle ${p.id}`, maxLength: 80, value: p.title }) : null;
  const sharing = ui.sharing?.id === p.id ? ui.sharing.on : p.sharing, done = () => { ui.rewriting = ui.reaching = ui.sharing = null; render(); }, open = ui.reaching ?? p.public === true;
  return h("form", { class: "rewrite", onsubmit: async (e) => { e.preventDefault(); if (await act("post-edit", { id: p.id, text: text.value, title: title?.value, ...(!p.subscribers && { public: open, share: sharing }) })) done(); } },
    title ? field("Title", title) : null, text, p.subscribers ? null : audience(open ? FOR_ALL : FOR_KNOWN, (now) => { ui.reaching = now === FOR_ALL; render(); }), p.subscribers ? null : passing.tick(sharing, (on) => { ui.sharing = { id: p.id, on }; render(); }), h("div", { class: "acts" }, h("button", { class: "btn red", text: "Save" }), btn("Cancel", done)));
}
const lit = (text) => {
  const q = ui.query.trim();
  if (!q || !text) return [text ?? ""];
  return text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "giu")).map((part, i) => (i % 2 ? h("mark", { text: part }) : part));
};
function post(p, who) {
  const by = who ?? { key: "me", name: s.name || "You" }, open = who?.page ? () => pagesNow.visit(who) : who ? () => toContact(who.key) : () => go("pages");
  const key = who?.key, can = !who || who.online, like = (comment) => can && ((emoji) => act("react", { key, post: p.id, comment, emoji })), talk = ui.talk === p.id;
  const add = async (e) => { e.preventDefault(); const box = e.target.elements.text, text = box.value.trim(); if (!text) return; box.value = ""; if (!(await act("comment", { key, post: p.id, text }))) box.value = text; };
  return h("article", { class: "post" },
    h("div", { class: "by" }, h("button", { type: "button", class: "who", title: who?.page ? "Open page" : who ? "Open contact" : undefined, onclick: open }, avatar(by, true), h("span", {}, h("strong", {}, who ? lit(nameOf(by)) : nameOf(by)), h("br"), h("span", { class: "tiny soft", text: `${when(p.at)}${p.edited ? " · Edited" : ""}${p.subscribers ? " · Subscribers" : p.public ? " · Public" : ""}` }))),
      who ? null : ui.deleting === p.id ? h("span", { class: "acts" }, btn("Delete", () => act("post-delete", { id: p.id }), "red"), btn("Keep", () => { ui.deleting = null; render(); })) : ui.rewriting === p.id ? null : h("span", { class: "acts" }, round("edit", "Edit", () => { ui.rewriting = p.id; ui.reaching = null; render(); document.querySelector(`[data-keep="rewrite ${p.id}"]`)?.focus(); }, "bare"), round("trash", "Delete", () => { ui.deleting = p.id; render(); }, "bare"))),
    !who && ui.rewriting === p.id ? rewrite(p) : null,
    p.price ? h("div", { class: "priced" }, h("h2", { class: "any" }, lit(p.title)), who ? null : h("span", { class: "small soft", text: `${money(p.price)} · ${p.sold} sold` })) : null,
    p.locked ? lockedBody(p, who) : null,
    p.text && (who || ui.rewriting !== p.id) ? h("p", { class: "body" }, lit(p.text)) : null,
    p.media.length ? h("div", { class: `shots n${p.media.length}` }, p.media.map((m) => mediaOf(who?.key, m))) : null,
    who?.page ? null : p.locked ? (who?.tips || p.share ? h("div", { class: "react" }, who?.tips ? tip.small(who) : null, passing.button(p, who)) : null) : h("div", { class: "react" }, likes(p, like(), p.id), h("button", { type: "button", class: "rx", "aria-label": "Comments", "aria-expanded": String(talk), onclick: () => { ui.talk = talk ? null : p.id; render(); } }, ico("messages", 18), p.comments?.length ? String(p.comments.length) : null), who?.tips ? tip.small(who) : null, passing.button(p, who)),
    talk ? h("div", { class: "talk" },
      (p.comments ?? []).map((c) => h("div", { class: "said" }, h("div", {}, h("strong", { text: c.name || "Someone" }), supporterMark(c), " ", h("span", { text: c.text })),
        h("div", { class: "react" }, likes(c, like(c.id), c.id), h("span", { class: "tiny soft", text: when(c.at) }), can && (c.mine || !who) ? h("button", { type: "button", class: "link", text: "Delete", onclick: () => act("comment-delete", { key, post: p.id, comment: c.id }) }) : null))),
      can ? h("form", { class: "composer flat", onsubmit: add }, h("input", { type: "text", name: "text", "data-keep": `talk ${p.id}`, maxLength: 500, placeholder: "Comment", "aria-label": "Comment", autocomplete: "off" }), h("button", { class: "round red", "aria-label": "Send" }, ico("send", 20))) : null) : null);
}
const getKey = steps({ title: "Get a Stripe key", site: "Stripe", page: "https://dashboard.stripe.com/apikeys/create?name=Moonlight&permissions%5B%5D=rak_payment_links_write&permissions%5B%5D=rak_checkout_session_read&permissions%5B%5D=rak_product_write&permissions%5B%5D=rak_plan_write&permissions%5B%5D=rak_subscription_read&permissions%5B%5D=rak_charge_read", label: "Get a key", paste: "Paste key", field: "stripe", list: [["Sign in to Stripe, or sign up free"], ["Press ", "Create key"], ["Copy the key"], ["Come back here and paste it"]] });
const tip = tipsOn({ h, ico, btn, round, field, money, symbolOf, priceOf: (text) => priceOf(text), call, nameOf, personOf: (key) => s?.people.find((p) => p.key === key), opened: () => showCall() });
const two = (title, text) => h("span", { class: "grow" }, h("span", { text: title, style: "font-weight:500" }), text ? h("br") : null, text ? h("span", { class: "small soft any", text }) : null);
const leave = leaveOn({ h, btn, round, field, two, call, many: (...of) => many(...of), wordmark: () => wordmark(), scene: (...of) => scene(...of), several: () => accounts.several(), enter: (key) => accounts.enter(key), state: () => s });
const subscribe = subscribeOn({ steps, h, ico, btn, round, field, two, money, symbolOf, priceOf: (text) => priceOf(text), many: (...of) => many(...of), call, act, nameOf, personOf: (key) => s?.people.find((p) => p.key === key), state: () => s, render: () => { last = ""; render(); }, opened: () => showCall() });
const shop = shopOn({ token: () => [names.tokenField("New Cloudflare token"), names.getToken()], steps, h, ico, btn, round, field, two, seek: hunt, money, symbolOf, priceOf: (text) => priceOf(text), many: (...of) => many(...of), when, dayOf, avatar, nameOf, personOf: (key) => s?.people.find((p) => p.key === key), call, act, copyKey, mediaOf, plain, kinds: ["image/jpeg", "image/png", "image/webp", "video/mp4"], tidyKind: (file) => kindOf(file), go, ui, state: () => s, route: () => route, render: () => { last = ""; render(); }, opened: () => showCall() });
const passing = sharesOn({ h, ico, btn, round, avatar, act, nameOf, when, money, mediaOf, toContact, lit, personOf: (key) => s?.people.find((p) => p.key === key), ui, render: () => render() });
const ai = aiOn({ h, ico, own, star: STAR, btn, round, avatar, two, many: (...of) => many(...of), copyKey, sizeOf, act, call, plain, tiny: (m) => tiny(m), hold: (start) => hold(start), nameOf, ui, state: () => s, render: () => { last = ""; render(); }, alertNow, opened: () => showCall() });
const KINDS = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"], ALONE_MOST = 50_000_000, TEXT_MAX = 5000;
const SHAPES = [["Original", 0], ["Square", 1], ["Portrait", 0.8], ["Wide", 16 / 9]];
const CAMERA = HERE && Boolean(navigator.mediaDevices?.getUserMedia);
const kindOf = (file) => file.type.split(";")[0];
const maker = h("dialog", { class: "maker", "aria-label": "New post", tabIndex: -1 });
let make = null, aside = null;
document.body.append(maker);
maker.addEventListener("cancel", (e) => { e.preventDefault(); if (!make?.busy) closeMaker(); });

const POST_MOST = 4;
const mostIn = (m) => (m.to || m.story ? 1 : POST_MOST);
const onShow = (m) => m.items[m.at];

function openMaker(to, story = false) {
  make = (typeof to !== "string" && !story && aside) || { story, step: "pick", text: "", note: "", items: [], at: 0, to: typeof to === "string" ? to : null, re: typeof to === "string" && ui.writing?.kind === "reply" && ui.writing.at === to ? { id: ui.writing.id, mine: ui.writing.mine } : null };
  if (make === aside) aside = null;
  drawMaker();
  maker.showModal();
  showCall();
}
function setAside(at, awaits) {
  aside = Object.assign(make, { awaits });
  make = null;
  maker.close();
  maker.replaceChildren();
  go("settings");
  showCall();
  document.querySelector(`[data-keep=${at}]`)?.focus();
}
function stopCamera() {
  clearInterval(make.tick);
  if (make.recorder && make.recorder.state !== "inactive") { make.recorder.onstop = null; make.recorder.stop(); }
  for (const track of make.stream?.getTracks() ?? []) track.stop();
  make.stream = make.recorder = null;
}
const letGo = (one) => { for (const url of [one.url, one.outUrl]) if (url) URL.revokeObjectURL(url); };
function drop(m = make) {
  m.items.forEach(letGo);
  Object.assign(m, { items: [], at: 0 });
}
function unframe(one) {
  if (one.outUrl && one.outUrl !== one.url) URL.revokeObjectURL(one.outUrl);
  one.out = one.outUrl = one.sent = null;
}
function closeMaker(sure) {
  if (!make) return;
  if (make.step === "camera") { stopCamera(); make.step = "pick"; }
  if (!sure && (make.items.length || make.text.trim())) { make.leaving = true; return drawMaker(); }
  drop();
  make = null;
  maker.close();
  maker.replaceChildren();
  showCall();
}
async function opened(file, clean) {
  const type = kindOf(file);
  if (!KINDS.includes(type) || (!clean && type === "video/webm")) return "Use a JPEG, PNG, WebP or MP4";
  const one = { file, clean, url: URL.createObjectURL(file), video: type.startsWith("video/"), zoom: 1, shape: 0 };
  if (one.video) return one;
  const img = new Image();
  img.src = one.url;
  try { await img.decode(); } catch { letGo(one); return "That photo can't be opened"; }
  return Object.assign(one, { img, w: img.naturalWidth, h: img.naturalHeight, cx: img.naturalWidth / 2, cy: img.naturalHeight / 2 });
}
async function take(files, clean) {
  const m = make, most = mostIn(m), given = m.to || m.story ? [...files].slice(0, 1) : [...files], made = [];
  if (!given.length || m.taking || (most === 1 && m.items.length)) return;
  Object.assign(m, { taking: true, note: given.length > most - m.items.length ? `Up to ${most} per post` : "" });
  for (const file of given.slice(0, most - m.items.length)) {
    const one = await opened(file, clean);
    if (make !== m) { made.forEach(letGo); if (one.url) letGo(one); return; }
    if (typeof one !== "string") made.push(one); else if (m.to) { m.taking = false; return sendAsIs(file); } else m.note = one;
  }
  m.taking = false;
  if (made.length) Object.assign(m, { at: m.items.length, step: "frame" });
  m.items.push(...made);
  drawMaker();
}
function sendAsIs(file) {
  drop();
  Object.assign(make, { items: [{ asIs: true, file, out: file, video: false }], note: "", step: "text" });
  drawMaker();
}
const hidesPlace = (file) => /^(image|video)\//.test(file.type) || FILMS.test(file.name) || PICTURES.test(file.name);
async function plain(file) {
  const img = new Image(), url = URL.createObjectURL(file);
  img.src = url;
  try { await img.decode(); } catch { return null; } finally { URL.revokeObjectURL(url); }
  const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), canvas = h("canvas", { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) }), ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.85));
}
function region(m) {
  const r = m.shape || m.w / m.h, wide = m.w / m.h > r, vw = (wide ? m.h * r : m.w) / m.zoom, vh = (wide ? m.h : m.w / r) / m.zoom;
  m.cx = Math.min(m.w - vw / 2, Math.max(vw / 2, m.cx));
  m.cy = Math.min(m.h - vh / 2, Math.max(vh / 2, m.cy));
  return { r, vw, vh, x: m.cx - vw / 2, y: m.cy - vh / 2 };
}
async function framed(m) {
  if (m.video || (m.clean && !m.shape && m.zoom === 1)) return m.file;
  const { vw, vh, x, y } = region(m), k = Math.min(1, 4096 / Math.max(vw, vh)), canvas = h("canvas", { width: Math.round(vw * k), height: Math.round(vh * k) }), ctx = canvas.getContext("2d"), type = kindOf(m.file);
  if (type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(m.img, x, y, vw, vh, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((done) => canvas.toBlob(done, type, 0.92));
  return blob && new File([blob], "photo", { type: blob.type });
}
async function startCamera() {
  const m = make;
  m.note = "";
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
  catch (e) { m.note = e.name === "NotAllowedError" ? "Camera blocked. Allow it in your browser." : "No camera found"; return void (make === m && drawMaker()); }
  if (make !== m || m.step !== "pick") return void stream.getTracks().forEach((track) => track.stop());
  Object.assign(m, { stream, step: "camera", mode: "photo" });
  drawMaker();
}
async function sound(m) {
  if (m.stream.getAudioTracks().length) return;
  try {
    const heard = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of heard.getAudioTracks()) m.stream ? m.stream.addTrack(track) : track.stop();
  } catch { m.note = "Microphone blocked. The video will have no sound."; }
}
function snap(view) {
  const canvas = h("canvas", { width: view.videoWidth, height: view.videoHeight });
  if (!canvas.width) return;
  canvas.getContext("2d").drawImage(view, 0, 0);
  canvas.toBlob((blob) => { if (!make?.stream || !blob) return; stopCamera(); take([new File([blob], "photo.jpg", { type: "image/jpeg" })], true); }, "image/jpeg", 0.92);
}
function record(shutter, time) {
  const m = make, type = window.MediaRecorder && ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) { m.note = "This browser can't record video."; return drawMaker(); }
  const rec = new MediaRecorder(m.stream, { mimeType: type, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 128_000 }), parts = [], began = Date.now(), stop = () => rec.state !== "inactive" && rec.stop();
  let size = 0;
  rec.ondataavailable = (e) => { parts.push(e.data); size += e.data.size; if (size > 46_000_000) stop(); };
  rec.onstop = () => { stopCamera(); take([new File(parts, type.startsWith("video/mp4") ? "video.mp4" : "video.webm", { type: type.split(";")[0] })], true); };
  m.tick = setInterval(() => { const sec = Math.floor((Date.now() - began) / 1000); time.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; if (sec >= 120) stop(); }, 250);
  m.recorder = rec;
  rec.start(1000);
  time.textContent = "0:00";
  shutter.classList.add("rec");
  shutter.setAttribute("aria-label", "Stop recording");
}
async function tiny(m) {
  const video = m.video, seen = h(video ? "video" : "img", { ...(video && { muted: true, playsInline: true, preload: "auto" }) });
  const ready = (name) => new Promise((done, failed) => { seen.addEventListener(name, done, { once: true }); seen.addEventListener("error", failed, { once: true }); setTimeout(failed, 5000); });
  try {
    if (video) {
      const loaded = ready("loadeddata");
      seen.src = m.outUrl;
      seen.play().then(() => seen.pause(), () => {});
      await loaded;
      const moved = ready("seeked");
      seen.currentTime = Number.isFinite(seen.duration) ? Math.min(1, seen.duration / 2) : 0.1;
      await moved;
    } else { seen.src = m.outUrl; await seen.decode(); }
    const w = seen.videoWidth || seen.naturalWidth, high = seen.videoHeight || seen.naturalHeight, k = 24 / Math.max(w, high), canvas = h("canvas", { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(high * k)) }), ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(seen, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.6).split(",")[1];
  } catch { return null; } finally { if (video) { seen.removeAttribute("src"); seen.load(); } }
}
const priceOf = (text) => (/^\d{1,6}([.,]\d{1,2})?$/.test(text) ? Math.round(Number(text.replace(",", ".")) * 100) : null);
async function share() {
  const m = make, media = [], first = m.items[0], price = m.to || m.story || !m.paywall ? undefined : priceOf(m.price?.trim() ?? "");
  if (!first && !m.text.trim()) { m.note = "Write something first."; return drawMaker(); }
  if (price !== undefined && !s.pay) { m.note = "Paywall needs your Stripe key"; return drawMaker(); }
  if (price === null) { m.note = "Enter a price like 3 or 3.50"; return drawMaker(); }
  if (price !== undefined && (price < s.pay.least || price > s.pay.most)) { m.note = `Set a price from ${money({ amount: s.pay.least, currency: s.pay.currency })} to ${money({ amount: s.pay.most, currency: s.pay.currency })}`; return drawMaker(); }
  if (price !== undefined && !m.title?.trim()) { m.note = "Give it a title"; return drawMaker(); }
  if (m.public && !m.to && !m.story && !m.paywall && m.items.some((one) => one.out.size > PUBLIC_MAX)) { m.note = m.items.length > 1 ? "Public takes up to 25MB each" : "Public takes up to 25MB"; return drawMaker(); }
  Object.assign(m, { busy: true, leaving: false, note: "" });
  drawMaker();
  const failed = async (r) => { const note = (await r.json()).error; if (make !== m) return; Object.assign(m, { busy: false, note }); drawMaker(); };
  const preview = first && price !== undefined ? await tiny(first) : null;
  if (make !== m) return;
  for (const one of m.items) {
    if (!one.sent) {
      const r = await call("media", one.out, one.asIs ? "application/octet-stream" : kindOf(one.out));
      if (make !== m) return;
      if (r.status === 400 && m.to && one.video && !one.asIs) { m.busy = false; return sendAsIs(one.file); }
      if (!r.ok) return failed(r);
      one.sent = (await r.json()).id;
      if (make !== m) return;
    }
    media.push(one.sent);
  }
  const r = m.to ? await call("message", { key: m.to, text: m.text, media: media[0], ...(first && { name: first.file.name }), ...(m.once && canOnce(m) && { once: true }), ...(m.re && { re: m.re }) }) : m.story ? await call("story-create", { text: m.text, media: media[0] }) : await call("post-create", { text: m.text, media, ...(!m.subscribers && { share: m.sharing ?? s.allowShare }), ...(m.public && { public: true }), ...(m.subscribers && { subscribers: true }), ...(price !== undefined && { price, title: m.title, preview }) });
  if (make !== m) return;
  if (!r.ok) { for (const one of m.items) one.sent = null; return failed(r); }
  if (m.re) ui.writing = null;
  closeMaker(true);
  last = ""; render();
}
const canOnce = (m) => { const one = onShow(m); return Boolean(m.to && one?.out && !one.asIs); };
const onceKey = (m) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: m.once === true, disabled: m.busy, onchange: (e) => { m.once = e.target.checked; } }), "View once");
const placing = (m) => h("div", { class: "seg", role: "group", "aria-label": "Share as" }, [[false, "Post"], [true, "24-hour story"]].map(([story, label]) => h("button", { type: "button", disabled: m.busy, "aria-pressed": String(m.story === story), text: label, onclick: () => { if (story && m.items.length > 1) { m.note = "A story holds one"; return drawMaker(); } m.story = story; m.note = ""; if (story) m.text = m.text.slice(0, 500); drawMaker(); } })));
const PUBLIC_MAX = 25 * 1024 * 1024;
const FOR_KNOWN = "known", FOR_ALL = "public", FOR_PAID = "subscribers";
const audience = (now, choose, off, paid) => h("div", { class: "audience" }, h("div", { class: "seg", role: "group", "aria-label": "Audience" }, [[FOR_KNOWN, "Connections and followers"], [FOR_ALL, "Public"], ...(paid ? [[FOR_PAID, "Subscribers"]] : [])].map(([who, label]) => h("button", { type: "button", disabled: off, "aria-pressed": String(now === who), text: label, onclick: () => choose(who) }))));
const reaching = (m) => [audience(m.subscribers ? FOR_PAID : m.public ? FOR_ALL : FOR_KNOWN, (who) => { Object.assign(m, { public: who === FOR_ALL, subscribers: who === FOR_PAID, note: "" }, who === FOR_PAID && { paywall: false }); drawMaker(); }, m.busy, s.canPostToSubscribers),
  m.public && !s.web ? h("div", { class: "need", role: "status" }, s.phone ? h("span", { class: "grow", text: "Turn on your public page on your computer" }) : h("span", { class: "grow" }, "Turn on your public page in ", h("button", { type: "button", class: "link", text: "Settings", onclick: () => { ui.web.adding = true; setAside("cloud", "web"); } }))) : null];
function pricing(m) {
  const tick = h("label", { class: "check" }, h("input", { type: "checkbox", checked: m.paywall, disabled: m.busy, onchange: (e) => { m.paywall = e.target.checked; m.note = ""; drawMaker(); maker.querySelector(m.paywall ? ".pricing input[type=text]" : ".pricing input")?.focus(); } }), "Paywall");
  if (m.paywall && !s.pay) return h("div", { class: "pricing" }, tick, h("div", { class: "need", role: "status" },
    s.phone ? h("span", { class: "grow", text: "Add Stripe key on your computer" }) : h("span", { class: "grow" }, "Add Stripe key in ", h("button", { type: "button", class: "link", text: "Settings", onclick: () => setAside("stripe", "pay") })),
    round("close", "Dismiss", () => { m.paywall = false; m.note = ""; drawMaker(); }, "bare")));
  return h("div", { class: "pricing" }, tick, m.paywall ? [
    field(`Price (${symbolOf(s.pay.currency)})`, h("input", { type: "text", inputMode: "decimal", maxLength: 9, placeholder: "3.00", value: m.price ?? "", disabled: m.busy, autocomplete: "off", oninput: (e) => { m.price = e.target.value; } })),
    field("Title", h("input", { type: "text", maxLength: 80, value: m.title ?? "", disabled: m.busy, autocomplete: "off", oninput: (e) => { m.title = e.target.value; } }), "Shown before they pay")] : null);
}
const thumb = (one) => (one.video ? h("video", { src: `${one.url}#t=0.1`, muted: true, playsInline: true, preload: "metadata", tabIndex: -1 }) : h("img", { src: one.url, alt: "", draggable: false }));
function strip(m) {
  const many = m.items.length, show = (at) => { m.at = at; m.note = ""; drawMaker(`[data-item="${at}"]`); };
  const move = (from, to) => { m.items.splice(to, 0, ...m.items.splice(from, 1)); m.at = to; m.note = ""; };
  const shift = (by, name) => { const to = m.at + by; if (to < 0 || to >= many) return; move(m.at, to); drawMaker(`[aria-label="${name}"]`); };
  const remove = () => { letGo(m.items.splice(m.at, 1)[0]); m.at = Math.min(m.at, m.items.length - 1); m.note = ""; if (m.items.length) return drawMaker(`[data-item="${m.at}"]`); Object.assign(m, { at: 0, step: "pick" }); drawMaker(); };
  const key = (icon, name, run, off) => { const one = round(icon, name, run, "bare"); one.setAttribute("aria-disabled", String(Boolean(off))); return one; };
  return h("div", { class: "strip" },
    h("div", { class: "set", role: "group", "aria-label": "Photos and videos" }, m.items.map((one, at) => h("button", { type: "button", class: "one", "data-item": String(at), draggable: many > 1, "aria-pressed": String(at === m.at), "aria-label": `${one.video ? "Video" : "Photo"} ${at + 1} of ${many}`, onclick: () => show(at),
      onkeydown: (e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!by || !m.items[at + by]) return; e.preventDefault(); if (e.altKey) { move(at, at + by); drawMaker(`[data-item="${at + by}"]`); } else show(at + by); },
      ondragstart: (e) => { m.held = at; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", ""); }, ondragend: () => { m.held = null; }, ondragover: (e) => { if (m.held != null) e.preventDefault(); },
      ondrop: (e) => { if (m.held == null) return; e.preventDefault(); e.stopPropagation(); const from = m.held; m.held = null; move(from, at); drawMaker(`[data-item="${at}"]`); } }, thumb(one), one.video ? ico("play", 16) : null)),
      many < mostIn(m) ? h("button", { type: "button", class: "one add", "aria-label": "Add more", title: "Add more", onclick: () => { Object.assign(m, { step: "pick", note: "" }); drawMaker(); } }, ico("plus")) : null),
    h("div", { class: "acts" }, many > 1 ? [key("back", "Move left", () => shift(-1, "Move left"), !m.at), key("next", "Move right", () => shift(1, "Move right"), m.at === many - 1)] : null, many > 1 ? key("trash", "Remove", remove) : null));
}
async function frameAll(m) {
  if (m.taking) return;
  m.taking = true;
  for (const [at, one] of m.items.entries()) {
    const out = await framed(one);
    if (make !== m) return;
    if (!out) { Object.assign(m, { at, taking: false, note: "Photo too large. Crop it smaller." }); return drawMaker(); }
    unframe(one);
    Object.assign(one, { out, outUrl: out === one.file ? one.url : URL.createObjectURL(out) });
  }
  Object.assign(m, { taking: false, step: "text", note: "" });
  drawMaker();
}
function drawMaker(focus) {
  const m = make, one = onShow(m), several = m.items.length > 1, back = (run) => round("back", "Back", () => m.busy || run(), "bare"), go = (label, run) => h("button", { type: "button", class: "do", disabled: m.busy, text: label, onclick: run });
  const wanted = mostIn(m) > 1, dropping = { ondragover: (e) => e.preventDefault(), ondrop: (e) => { e.preventDefault(); if (e.dataTransfer.files.length) take(e.dataTransfer.files); } };
  const file = (label, cls, more = {}) => h("label", { class: `btn pick ${cls}` }, label, h("input", { type: "file", multiple: wanted, accept: m.to ? undefined : KINDS.filter((kind) => kind !== "video/webm").join(","), onchange: (e) => { if (e.target.files.length) take(e.target.files); }, ...more }));
  const to = m.to && s.people.find((p) => p.key === m.to), title = to ? nameOf(to) : m.story ? "New story" : "New post", max = to ? 2000 : m.story ? 500 : TEXT_MAX;
  let bar, body;
  if (m.step === "pick") {
    bar = one ? [back(() => { Object.assign(m, { step: "frame", note: "" }); drawMaker(); }), "Add more"] : [round("close", "Close", () => closeMaker(), "bare"), title];
    body = h("div", { class: "drop", ...dropping },
      ico(to ? "clip" : "photo", 56), h("p", { text: `${HERE ? "Drag" : "Choose"} ${to ? "a file" : wanted ? "photos or videos" : "a photo or video"}${HERE ? " here" : ""}` }),
      h("div", { class: "acts" }, file(HERE ? "Choose from this computer" : "Choose from this device", "red"),
        CAMERA ? h("button", { type: "button", class: "btn", onclick: startCamera }, ico("camera", 18), "Use the camera") : HERE ? null : [file("Take a photo", "", { accept: "image/*", capture: "environment", multiple: false }), file("Record a video", "", { accept: "video/*", capture: "environment", multiple: false })]),
      to || !wanted ? null : h("p", { class: "tiny soft", text: `Up to ${POST_MOST}` }),
      to || one ? null : h("button", { type: "button", class: "link", text: m.story ? "Text only" : "Post text only", onclick: () => { Object.assign(m, { step: "text", note: "" }); drawMaker(); } }));
  } else if (m.step === "camera") {
    const view = h("video", { class: "live", autoplay: true, muted: true, playsInline: true }), time = h("span", { class: "small", role: "timer" });
    view.srcObject = m.stream;
    const shutter = h("button", { type: "button", class: `shutter ${m.mode}`, "aria-label": m.mode === "photo" ? "Take the photo" : "Start recording", onclick: () => (m.mode === "photo" ? snap(view) : m.recorder ? m.recorder.stop() : record(shutter, time)) });
    const mode = (name, label) => h("button", { type: "button", "aria-pressed": String(m.mode === name), text: label, onclick: async () => { if (m.recorder || m.mode === name) return; m.mode = name; if (name === "video") await sound(m); if (make === m && m.step === "camera") drawMaker(); } });
    bar = [back(() => { stopCamera(); m.step = "pick"; drawMaker(); }), "Camera"];
    body = [h("div", { class: "stage" }, view), h("div", { class: "camrow" }, h("div", { class: "tools" }, mode("photo", "Photo"), mode("video", "Video")), shutter, time)];
  } else if (m.step === "frame") {
    bar = [several ? round("close", "Close", () => closeMaker(), "bare") : back(() => { drop(); m.step = "pick"; m.note = ""; drawMaker(); }), one.video ? "Preview" : "Crop", go("Next", () => frameAll(m))];
    if (one.video) body = [h("div", { class: "stage", ...dropping }, h("video", { src: one.url, controls: true, playsInline: true }))];
    else {
      const pic = h("img", { src: one.url, alt: "", draggable: false }), frame = h("div", { class: "frame", tabIndex: 0, role: "img", "aria-label": "Your photo. Drag it, or press the arrow keys, to move it in the frame.", style: `--r:${region(one).r}` }, pic);
      const place = () => { const { vw, x, y } = region(one), k = frame.clientWidth / vw; Object.assign(pic.style, { width: `${one.w * k}px`, height: `${one.h * k}px`, left: `${-x * k}px`, top: `${-y * k}px` }); };
      let from = null;
      frame.onpointerdown = (e) => { from = [e.clientX, e.clientY]; frame.setPointerCapture(e.pointerId); };
      frame.onpointermove = (e) => { if (!from) return; const k = frame.clientWidth / region(one).vw; one.cx -= (e.clientX - from[0]) / k; one.cy -= (e.clientY - from[1]) / k; from = [e.clientX, e.clientY]; place(); };
      frame.onpointerup = frame.onpointercancel = () => { from = null; };
      frame.onkeydown = (e) => { const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!by) return; e.preventDefault(); one.cx += (by[0] * m.w) / 40; one.cy += (by[1] * m.h) / 40; place(); };
      new ResizeObserver(place).observe(frame);
      body = [h("div", { class: "stage", ...dropping }, frame), h("div", { class: "tools" }, SHAPES.map(([label, r]) => h("button", { type: "button", "data-shape": label, "aria-pressed": String(one.shape === r), text: label, onclick: () => { one.shape = r; drawMaker(`[data-shape="${label}"]`); } })),
        h("input", { type: "range", min: 1, max: 3, step: 0.01, value: one.zoom, "aria-label": "Zoom", oninput: (e) => { one.zoom = Number(e.target.value); place(); } }))];
    }
    if (wanted) body.push(strip(m));
  } else {
    const counted = () => `${m.text.length.toLocaleString()} / ${max.toLocaleString()}`, count = h("span", { class: "tiny soft", text: counted() });
    bar = [back(() => { if (one?.asIs) drop(); m.items.forEach(unframe); Object.assign(m, { step: m.items.length ? "frame" : "pick", note: "" }); drawMaker(); }), title, go(to ? (m.busy ? "Sending…" : "Send") : m.busy ? "Sharing…" : "Share", share)];
    body = h("div", { class: `write ${one && !one.asIs ? "" : "solo"}` }, one?.asIs ? h("div", { class: "file" }, fileIcon(one.file.type, one.file.name), h("div", { class: "grow" }, h("strong", { text: one.file.name }), h("small", { text: sizeOf(one.file.size) }), hidesPlace(one.file) ? h("small", { text: "Keeps hidden details, such as location" }) : null)) : several ? h("div", { class: "stage many" }, h("div", { class: `shots n${m.items.length}` }, m.items.map((x) => (x.video ? h("video", { class: "media", src: x.outUrl, controls: true, playsInline: true }) : h("img", { class: "media", src: x.outUrl, alt: "Your photo" }))))) : one ? h("div", { class: "stage" }, one.video ? h("video", { src: one.outUrl, controls: true, playsInline: true }) : h("img", { src: one.outUrl, alt: "Your photo" })) : null,
      h("div", { class: "cap" }, h("div", { class: "who" }, avatar({ key: "me", name: s.name }, true), h("strong", { text: s.name || "You" })),
        h("textarea", { rows: 6, maxLength: max, "data-first": "1", placeholder: to ? "Add a message" : one ? "Write a caption" : m.story ? "Write a story" : "Write a post", "aria-label": to ? "Message" : one ? "Caption" : "Post text", value: m.text, disabled: m.busy, oninput: (e) => { m.text = e.target.value; count.textContent = counted(); } }), count, to ? (canOnce(m) ? onceKey(m) : null) : [placing(m), m.story ? null : [...reaching(m), ...(m.subscribers ? [] : [pricing(m), passing.tick(m.sharing ?? s.allowShare, (on) => { m.sharing = on; }, m.busy)])]].flat()));
  }
  maker.replaceChildren(h("header", {}, bar[0], h("h2", { text: bar[1] }), bar[2] ?? h("span")), h("div", { class: "mbody" },
    m.leaving && !m.busy ? h("div", { class: "ask" }, h("span", { class: "grow", text: "Discard?" }), btn("Discard", () => closeMaker(true), "red"), btn("Keep", () => { m.leaving = false; drawMaker(); })) : null,
    m.note ? h("p", { class: "note", role: "status", text: m.note }) : null, body));
  showCall();
  ((focus && maker.querySelector(focus)) ?? maker.querySelector("[data-first]") ?? maker).focus();
}
const newPost = () => h("button", { type: "button", class: "btn red", onclick: () => openMaker() }, ico("plus", 18), "New post");
const seek = () => hunt({ "data-keep": "query", placeholder: "Search posts", "aria-label": "Search posts", value: ui.query, oninput: (e) => { ui.query = e.target.value; render(); } });
const sift = (list) => { const q = ui.query.trim().toLowerCase(); return q ? list.filter(([p, who]) => `${p.title ?? p.name ?? ""} ${p.text} ${who ? nameOf(who) : ""}`.toLowerCase().includes(q)) : list; };
const posts = (list) => { const found = sift(list); return list.length ? [seek(), ...(found.length ? found.map(([p, who]) => (p.options ? shop.card(p, who) : p.sharers ? passing.post(p, route.name === "pages") : post(p, who))) : [h("p", { class: "small soft", text: "Nothing matches" })])] : h("p", { class: "small soft", text: "No posts yet" }); };
const homeHead = () => h("div", { class: "head" }, h("h1", { text: "Home" }), h("span", { class: "acts" }, shop.basketKey(), newPost()));
const which = () => h("div", { class: "seg", role: "group", "aria-label": "Posts" }, [["feed", "All posts"], ["pages", "Your posts"]].map(([name, label]) => h("button", { type: "button", "aria-pressed": String(route.name === name), text: label, onclick: () => go(name) })));
const byTime = ([a], [b]) => (b.sharedAt ?? b.at) - (a.sharedAt ?? a.at);
function feed() {
  const all = [...s.posts.map((p) => [p, null]), ...[...s.people, ...s.sites].flatMap((who) => (who.posts ?? []).map((p) => [p, who])), ...shop.inFeed(), ...passing.seen(s.shared.filter((p) => p.sharers.length && !p.original))].sort(byTime);
  if (!all.length) return h("div", { class: "main bleed" }, scene("whole", mode()), h("div", { class: "pad" }, homeHead(), which(), storyRow(), note(), h("p", { class: "last", text: "No posts yet" })));
  return h("div", { class: "main" }, h("div", { class: "pad" }, homeHead(), which(), storyRow(), note(), posts(all)));
}
const pages = () => h("div", { class: "main" }, h("div", { class: "pad" }, homeHead(), which(), note(), access(),
  posts([...s.posts.map((p) => [p, null]), ...shop.own(), ...passing.seen(s.shared.filter((p) => p.mine))].sort(byTime)), shared()));

async function loadTheirs(key) {
  ui.theirs[key] = { loading: true }; render();
  const r = await call("their-page", { key });
  if (!r.ok) ui.theirs[key] = { error: (await r.json()).error };
  else {
    const page = await r.json(), photo = page.hasPhoto ? await call("their-photo", { key }) : null, back = page.hasCover ? await call("their-cover", { key }) : null;
    ui.theirs[key] = { ...page, src: photo?.ok ? URL.createObjectURL(await photo.blob()) : null, back: back?.ok ? URL.createObjectURL(await back.blob()) : null };
  }
  render();
}
function theirs() {
  const p = person(), page = p && ui.theirs[p.key];
  if (!p) return h("div", { class: "main" }, h("div", { class: "empty" }, btn("Back to Home", () => go("feed"))));
  return h("div", { class: "main" }, h("div", { class: "pad" },
    h("div", { class: "head left" }, round("back", "Back", () => history.back(), "bare"), h("h1", { class: "grow", text: `${nameOf(p)}'s posts`, style: "font-size:26px" }), shop.basketKey(), round("messages", "Message", () => go("chat", p.key))),
    !page || page.loading ? h("p", { class: "soft", role: "status", text: "Loading…" })
      : page.error ? [h("div", { class: "plain" }, avatar(p), nameLine(p.name, p.text)), h("p", { class: "small soft", role: "status", text: p.online ? page.error : `${nameOf(p)} is offline` }), p.subscription ? h("div", { class: "acts" }, subscribe.button(p)) : null]
        : h("section", { class: "card" }, h("div", { class: page.src ? "top has" : "top" }, page.back ? h("img", { class: "backdrop", src: page.back, alt: "" }) : scene(""), page.src ? h("img", { class: "face", src: page.src, alt: `${nameOf(p)}'s photo` }) : null), h("div", { class: "in" }, h("div", {}, h("h2", { text: page.title || nameOf(p) }), page.supporters ? h("p", { class: "small soft crowd", style: "margin-top:4px", text: many(page.supporters, "supporter") }) : null), page.text ? h("p", { class: "body", text: page.text }) : null, p.tips || p.monthly || p.subscription || p.webShop ? h("div", { class: "acts" }, names.shopKey(p), subscribe.button(p), p.tips ? tip.wide(p) : null) : null, names.aboutThem(p))),
    posts([...(p.posts ?? []).map((x) => [x, p]), ...shop.inTheirs(p), ...passing.seen(s.shared.filter((x) => x.sharers.includes(p.key) && !x.original))].sort(byTime))));
}

async function moreFollowers(query, from = 0) {
  ui.crowd = { list: s.newest, more: false, ...ui.crowd, query };
  const r = await call("followers", { query, from }).catch(() => null), found = r?.ok ? await r.json() : null;
  if (!found || ui.crowd?.query !== query) return;
  Object.assign(ui.crowd, { list: from ? [...ui.crowd.list, ...found.followers] : found.followers, more: found.more });
  render();
}
async function writeTo(p) {
  if (!p.follower || s.people.some((x) => x.key === p.key) || (await act("talk", { key: p.key }))) go("chat", p.key);
}
function contactRow(p, here) {
  const text = h("textarea", { "data-keep": `memo-${p.key}`, rows: 3, maxLength: 1000, "aria-label": "Note", placeholder: "Add a note", value: p.note ?? "" });
  return h("div", { class: route.key === p.key ? "contact here" : "contact" }, h("div", { class: "plain" },
    h("button", { type: "button", class: "who grow", "aria-label": [p.follower ? nameOf(p) : `${nameOf(p)}'s posts`, p.checked && "Code checked", p.supporter && "Supporter", p.follower ? "Follower" : p.helps ? "Supporting" : p.following ? "Following" : here && "Connected", p.online && "Online"].filter(Boolean).join(", "), onclick: () => (p.follower ? writeTo(p) : go("theirs", p.key)) }, avatar(p), nameLine(p.name, p.text, [here && isLinked(p) ? linkedMark() : null, checkedMark(p), supporterMark(p), ...followMark(p)])),
    round("edit", "Note", () => { ui.noting = ui.noting === p.key ? null : p.key; render(); }), isLinked(p) ? round("messages", "Message", () => writeTo(p)) : round("more", "More", () => writeTo(p))),
    here ? ties(p, here) : null,
    ui.noting === p.key ? h("form", { class: "memo", onsubmit: async (e) => { e.preventDefault(); if (await act("note", { key: p.key, text: text.value })) { ui.noting = null; render(); } } }, text, h("div", { class: "acts" }, h("button", { class: "btn red", text: "Save" }), btn("Cancel", () => { ui.noting = null; render(); })))
      : p.note ? h("p", { class: "small memo", text: p.note }) : null,
    here ? null : referrals.record(p.key));
}
function contacts() {
  const people = linked();
  return h("div", { class: "main" }, h("div", { class: "pad" },
    h("div", { class: "head" }, h("h1", { text: "Contacts" }), people.length ? btn("New group", () => go("newgroup")) : null), note(),
    people.length ? h("section", { class: "sec", style: "gap:8px" }, people.map((p) => contactRow(p)))
      : [h("p", { class: "small soft", text: "No connections yet" }), h("div", { class: "acts" }, btn("Search", () => go("find"), "red"))]));
}
const upTo = () => h("button", { type: "button", class: "up", "aria-label": "Back to Profile", onclick: () => go("profile") }, ico("back", 18), "Profile");
const followTabs = () => h("div", { class: "seg", role: "group", "aria-label": "Following and followers" }, tallies().map(([name, label, count]) => h("button", { type: "button", "aria-pressed": String(route.name === name), text: `${name === "followers" ? "Followers" : label} ${count.toLocaleString()}`, onclick: () => go(name) })));
function following() {
  const people = iFollow();
  return h("div", { class: "main" }, h("div", { class: "pad" }, upTo(), h("h1", { text: "Following" }), followTabs(), note(),
    people.length ? h("section", { class: "sec", style: "gap:8px" }, people.map((p) => contactRow(p, "following"))) : null,
    pagesNow.list(s.sites),
    people.length || s.sites.length ? null : [h("p", { class: "small soft", text: "You follow no one yet" }), h("div", { class: "acts" }, btn("Search", () => go("find"), "red"))]));
}
function followers() {
  const noted = new Map(s.people.map((p) => [p.key, p])), full = (p) => noted.get(p.key) ?? p, more = ui.crowd ? ui.crowd.more : s.followers > s.newest.length;
  const wanted = (ui.crowd?.query ?? "").trim().toLowerCase(), close = linked().filter((p) => `${nameOf(p)} ${p.name}`.toLowerCase().includes(wanted));
  const shownNow = [...close, ...(ui.crowd ? ui.crowd.list : [...s.newest, ...s.people.filter((p) => (p.follower || p.followsYou) && !s.newest.some((one) => one.key === p.key))])];
  const search = hunt({ "data-keep": "followers", placeholder: "Search", "aria-label": "Search followers", value: ui.crowd?.query ?? "", oninput: (e) => { const query = e.target.value; if (query.trim()) moreFollowers(query); else { ui.crowd = null; render(); } } });
  return h("div", { class: "main" }, h("div", { class: "pad" }, upTo(), h("h1", { text: "Followers" }), followTabs(), note(),
    s.supporters.length ? h("section", { class: "sec supporters" }, h("h2", { text: many(s.supporters.length, "supporter") }),
      h("div", {}, s.supporters.slice(0, 50).map((one) => h("button", { type: "button", class: "plain", onclick: () => writeTo({ ...one, follower: true }) }, avatar({ ...full(one), online: one.here }), h("span", { class: "grow" }, h("strong", { text: nameOf(one) })), h("span", { class: "small soft", text: `Online ${Math.round(one.online * 100)}%` }))))) : null,
    followerCount() ? h("section", { class: "sec followers", style: "gap:8px" }, s.followers > s.newest.length ? search : null,
      shownNow.length ? shownNow.map((p) => contactRow(full(p), "followers")) : h("p", { class: "small soft", text: "Nothing matches" }),
      more ? h("div", { class: "acts" }, btn("Show more", () => moreFollowers(ui.crowd?.query ?? "", (ui.crowd?.list ?? s.newest).length))) : null)
      : h("p", { class: "small soft", text: "No followers yet" })));
}
const whole = (() => {
  const inside = h("div"), sheet = h("dialog", { class: "tip", tabIndex: -1 }, inside);
  document.body.append(sheet);
  return {
    open(o, acts) {
      const name = o.name || "Someone", foot = h("div", { class: "about" }, acts(o));
      sheet.setAttribute("aria-label", name);
      foot.addEventListener("click", (e) => { if (e.target.closest("button")) sheet.close(); });
      inside.replaceChildren(h("header", {}, h("h2", { text: name }), round("close", "Close", () => sheet.close(), "bare")), h("div", { class: "paying steps" }, h("p", { class: "body", text: o.text }), foot));
      sheet.showModal(); sheet.focus();
    },
  };
})();
function find() {
  const word = h("input", { type: "text", "data-keep": "topic", maxLength: 300, placeholder: "Topic or @username", "aria-label": "Topic or username", required: true });
  const add = async (e) => { e.preventDefault(); const text = word.value.trim(); if (!text) return; word.value = ""; if (!(isMeantAsHandle(text) ? await act("topic-add", { word: text }) : isWebAddress(text) ? await pagesNow.follow(text) : await start(() => act("topic-add", { word: text })))) { const live = document.querySelector("[data-keep=topic]"); if (live) live.value = text; } };
  const who = (o, acts) => h("button", { type: "button", class: "who grow", "aria-haspopup": "dialog", onclick: () => whole.open(o, acts) }, o.key ? avatar(o) : null, nameLine(o.name, o.text, o.bond === "connected" ? linkedMark() : null));
  const code = () => [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => "0123456789abcdefghjkmnpqrstvwxyz"[byte & 31]).join("").replace(/(.{4})(?=.)/g, "$1-");
  const state = (text) => h("span", { class: "small soft", text });
  const choices = (o) => (o.asked ? state(o.following ? "Following…" : "Asked, waiting") : h("span", { class: "acts" }, o.open ? btn("Follow", () => act("follow", { pub: o.pub })) : null, btn("Ask to connect", () => act("ask", { pub: o.pub }), "red")));
  const BONDS = { following: "Following", follower: "Follower" }, known = (o) => ({ ...(s.people.find((p) => p.key === o.key) ?? s.newest.find((p) => p.key === o.key)), ...o });
  const bonded = (o) => {
    if (!o.key) return null;
    const p = s.people.find((one) => one.key === o.key) ?? { key: o.key, follower: true };
    return h("span", { class: "acts bond" }, BONDS[o.bond] ? state(BONDS[o.bond]) : null, p.follower ? [backing(p), asking(p)] : btn("Open", () => (p.following ? go("theirs", p.key) : writeTo(p))));
  };
  const answers = (o) => [btn("Accept", () => (o.key ? act("connect", { key: o.key }) : act("accept", { pub: o.pub })), "red"), btn("Decline", () => (o.key ? act("connect-decline", { key: o.key }) : act("decline", { pub: o.pub })))];
  const row = (acts) => (o) => h("div", { class: "plain" }, who(o, acts), acts(o));
  const topic = (t) => {
    const here = (o) => o.word === t.word, found = [...s.seen.filter(here).map(row(choices)), ...s.met.filter(here).map(known).map(row(bonded))];
    return h("section", { class: "topic" },
      h("div", { class: "trow" }, h("span", { class: t.on ? "radar" : "radar off", "aria-hidden": "true", style: `--at:-${Date.now() % 2600}ms` }, h("i"), h("i")), h("span", { class: "grow any" }, names.kindMark("topic", "Topic"), h("strong", { text: t.word })),
        t.on ? round("pause", "Pause", () => act("topic", { word: t.word, on: false })) : round("play", "Search", () => start(() => act("topic", { word: t.word, on: true }))),
        copyKey(t.word), round("close", "Remove", () => act("topic-remove", { word: t.word }))),
      t.on ? (found.length ? found : h("p", { class: "small soft", text: stateLine() || "No one yet" })) : null);
  };
  const first = () => h("section", { class: "topic" }, h("div", { class: "trow" }, h("span", { class: "grow any" }, names.kindMark("topic", "Suggested topic"), h("strong", { text: "moonlight" })), round("play", "Search", () => start(() => act("topic-add", { word: "moonlight" })))));
  return h("div", { class: "main" }, h("div", { class: "pad" }, scene("", mode()), h("h1", { text: "Search" }),
    note(),
    s.hidden ? h("p", { class: "small", text: "You're hidden. Searching makes you visible." }) : null,
    s.asking.length ? h("section", { class: "sec", style: "gap:8px" }, h("h2", { text: "Asking to connect" }), s.asking.map((o) => h("div", { class: "ask" }, h("span", { class: "grow" }, who(o, answers), o.username ? names.kindMark("at", "Found your username") : null, o.pub ? names.alikeLine(false, o.name) : null), answers(o)))) : null,
    h("form", { class: "adder", onsubmit: add }, word, round("dice", "Private code", () => start(() => act("topic-add", { word: code() }))), h("button", { class: "round red", "aria-label": "Search", title: "Search" }, ico("find", 20))),
    names.sought(), s.topics.length ? s.topics.map(topic) : first(), pagesNow.form()));
}

function visibility() {
  const m = mode(), opt = (kind, title, text, run) => h("button", { type: "button", class: "opt", "aria-pressed": String(m === kind), onclick: run }, moon(kind, 28), h("span", { class: "grow" }, h("strong", { text: title }), h("br"), h("span", { class: "small soft", text })));
  const show = async () => { if (s.hidden) await act("hide", { on: false }); };
  return h("div", { class: "main side" },
    h("div", { style: "position:relative;flex:none" }, scene("hero", m), h("span", { class: "over r narrow" }, round("gear", "Settings", () => go("settings"), "dark"))),
    h("div", { class: "pad", style: "padding-top:14px;gap:8px" },
      h("div", {}, h("h1", { text: "Privacy" }), stateLine() ? h("p", { class: "small soft", style: "margin:6px 0 4px", role: "status", text: stateLine() }) : null,
        s.vpn === false ? h("p", { class: "sort small soft no-vpn", role: "note" }, ico("alert", 16), "No VPN found") : null),
      note(),
      opt("open", "Open to new people", `Anyone ${s.username.on && !s.topics.some((t) => t.on) ? "with your username" : "searching your topics"} can find you`, async () => {
        await show();
        if (s.topics.some((t) => t.on) || (s.topics.length && (await act("look", {})))) return;
        const why = ui.note || "Add your topics first";
        go("profile"); Object.assign(ui, { editPage: true, wantOpen: true, note: why }); render();
      }),
      opt("met", "Connections only", "Only your connections can reach you", async () => { await show(); if (s.username.on || s.topics.some((t) => t.on)) act("stop", {}); }),
      opt("hidden", "Hidden", "Nobody can find or reach you", () => act("hide", { on: true })),
      names.tick(),
      h("label", { class: s.hidden ? "check off" : "check" }, h("input", { type: "checkbox", checked: s.broadcast && !s.hidden, disabled: s.hidden, onchange: (e) => act("broadcast", { on: e.target.checked }) }), "Stay visible when the browser is closed")));
}

const desk = (sky, hill, pane, side, line) => `<rect width="80" height="52" fill="${sky}"/><path d="M0 40L18 25L31 36L50 20L80 42V52H0z" fill="${hill}"/><rect x="16" y="13" width="64" height="39" rx="4" fill="${pane}"/><path d="M20 13h12v39H16V17a4 4 0 0 1 4-4z" fill="${side}"/><circle cx="20.5" cy="17.5" r="1.3" fill="#d81f4a"/><path d="M38 21h20M38 28h32M38 35h26M38 42h30" stroke="${line}" stroke-width="2.5" stroke-linecap="round"/>`;
const LIT = desk("#bcd0e6", "#7f9bbb", "#ffffff", "#e6e8eb", "#c2c6cd"), UNLIT = desk("#22304a", "#101a2c", "#1c1e22", "#0d0e10", "#4b505a");
const screenIn = (look) => `<svg viewBox="0 0 80 52" aria-hidden="true">${look === "light" ? LIT : look === "dark" ? UNLIT : `<defs><clipPath id="night-half"><path d="M40 0h40v52H40z"/></clipPath></defs>${LIT}<g clip-path="url(#night-half)">${UNLIT}</g>`}</svg>`;
function settings() {
  const sec = (title, ...rows) => { const all = rows.flat().filter(Boolean); return all.length ? h("section", { class: "sec" }, h("h2", { class: "soft", text: title }), h("div", { class: "box" }, all)) : null; };
  const amount = (name, title, text, min, max, step) => h("label", {}, two(title, text), h("input", { type: "number", min, max, step, required: true, value: String(s.sharing[name]), "data-keep": `sharing ${name}`, onchange: (e) => act("sharing", { [name]: e.target.valueAsNumber }) }));
  const link = !s.phonesOn ? "" : s.link?.trouble ?? (s.link?.state === "on" ? "Connected to Tor. A new address takes a minute or two." : "Connecting to Tor.");
  let phone = [];
  if (!s.phone) {
    phone = [h("label", {}, two("Other devices", link), h("input", { type: "checkbox", checked: s.phonesOn, onchange: (e) => act("phone-switch", { on: e.target.checked }) }))];
    const install = { darwin: "brew install tor", linux: "sudo apt install tor" }[s.platform];
    if (s.phonesOn && s.link?.missing) phone.push(install ? h("div", { class: "col" }, h("p", { class: "small soft", text: "Install it in a terminal" }), h("div", { class: "cmd" }, h("code", { text: install }), copyKey(install))) : h("p", { class: "small soft", text: "Not tested on Windows" }));
    if (s.link?.address) {
      const NS = "http://www.w3.org/2000/svg", qr = document.createElementNS(NS, "svg"), dots = document.createElementNS(NS, "path");
      for (const [k, v] of Object.entries({ class: "qr", role: "img", "aria-label": "The address as a QR code", viewBox: `0 0 ${s.link.qr.size} ${s.link.qr.size}` })) qr.setAttribute(k, v);
      dots.setAttribute("fill", "#000"); dots.setAttribute("d", s.link.qr.path); qr.append(dots);
      phone.push(h("div", { class: "col" }, h("p", { class: "small any", text: `http://${s.link.address}` }), qr, h("p", { class: "small soft", text: "Scan to copy the address, then paste it into the Tor browser" })),
        ...s.phones.map((p) => h("div", {}, two(p.byPassphrase ? "Device signed in with your passphrase" : "Device added with a code", new Date(p.at).toLocaleString()), btn("Remove", () => act("phone-remove", { id: p.id })))),
        h("div", {}, two("Add a device", s.code ? `Enter ${s.code.slice(0, 4)} ${s.code.slice(4)} on it within 5 minutes` : ui.hadCode ? "Code used or expired" : "One-time code, valid 5 minutes"), btn("Get a code", () => act("phone-code", {}), "red")),
        h("form", { class: "col", onsubmit: (e) => { e.preventDefault(); act("phone-passphrase", { passphrase: e.target.passphrase.value }); e.target.reset(); } },
          field("Passphrase", h("input", { type: "password", name: "passphrase", autocomplete: "new-password", maxLength: 200, required: true })),
          h("p", { class: "small soft", text: s.hasPassphrase ? "Changing or removing it signs out every device that used it" : "Use four or five unrelated words" }),
          h("div", { class: "acts" }, h("button", { class: "btn", text: "Save passphrase" }), s.hasPassphrase ? btn("Remove it", () => act("phone-passphrase", {})) : null)));
    }
    ui.hadCode ||= Boolean(s.code);
  }
  const stripeForm = () => h("form", { class: "col", onsubmit: async (e) => { e.preventDefault(); const form = e.target; ui.keying = true; ui.keyWrong = ""; render(); await call("pay-key", { key: form.stripe.value, currency: form.currency.value }).then(async (r) => { ui.keyWrong = r.ok ? "" : (await r.json()).error; if (r.ok) document.querySelector("[data-keep=stripe]")?.removeAttribute("data-keep"); }, () => { ui.keyWrong = "Moonlight isn't answering"; }); ui.keying = false; render(); } },
    field("Stripe restricted key", h("input", { type: "password", name: "stripe", "data-keep": "stripe", autocomplete: "off", maxLength: 300, required: true, placeholder: "rk_live_…" }), ui.keyWrong ? h("small", { class: "wrong", role: "alert", text: ui.keyWrong }) : null),
    field("Currency", h("select", { name: "currency", "data-keep": "currency" }, ["gbp", "eur", "usd", "aud", "cad"].map((c) => h("option", { value: c, text: c.toUpperCase() })))),
    h("div", { class: "acts" }, h("button", { class: "btn red", disabled: ui.keying, text: ui.keying ? "Checking…" : "Save key" }), getKey()));
  const paid = s.pay ? h("div", {}, two(s.pay.test ? "Stripe, test mode" : "Stripe", s.pay.trouble ?? (s.pay.test ? "No real money" : s.pay.currency.toUpperCase())), s.phone ? null : ui.unpaying === "now" ? h("button", { type: "button", class: "btn", disabled: true, text: "Removing…" })
    : ui.unpaying ? h("span", { class: "acts" }, btn("Remove", async () => { ui.unpaying = "now"; render(); await act("pay-remove"); ui.unpaying = null; render(); }, "red"), btn("Keep", () => { ui.unpaying = null; render(); })) : btn("Remove", () => { ui.unpaying = "ask"; render(); })) : s.phone ? h("div", {}, two("Stripe", "Add it on your computer")) : stripeForm();
  const cloudCall = async (step, action, body) => {
    ui.web.busy = step; render();
    const r = await call(action, body).catch(() => null), answer = r ? await r.json() : { error: "Moonlight isn't answering" };
    ui.web.busy = null;
    ui.note = r?.ok ? "" : answer.error;
    ui.web.looks = answer.looks ? body.name : null;
    if (r?.ok && !answer.looks) { for (const box of document.querySelectorAll("[data-keep^=cloud]")) box.removeAttribute("data-keep"); ui.web = {}; }
    else if (answer.accounts) ui.web.accounts = answer.accounts;
    render();
    return r?.ok ? answer : null;
  };
  const site = s.web, owned = s.username, lapsed = site?.refused || owned.refused, busy = ui.web.busy, slug = s.name.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 58);
  const siteState = !site ? null : site.trouble ?? (site.state === "waiting" ? "Waiting for Cloudflare" : site.state === "updating" ? "Updating…" : `Updated ${when(site.at)}`);
  const adding = !site && ui.web.adding ? h("form", { class: "col", onsubmit: (e) => {
      e.preventDefault();
      const { address, username } = e.target, body = names.wayIn(e.target);
      if (address) return cloudCall("adding", "web-on", { ...body, name: address.value });
      const name = tidyTyped(username.value);
      cloudCall("adding", "username-reserve", { ...body, name, page: true, sure: ui.web.looks === name });
    } },
      ...names.tokenFields("Cloudflare token"),
      ui.web.accounts ? names.accountField(ui.web.accounts) : null,
      ui.web.plain ? field("Address", h("span", { class: "ends" }, h("input", { type: "text", name: "address", "data-keep": "cloud-address", autocomplete: "off", autocapitalize: "off", spellcheck: false, maxLength: 58, required: true, value: slug }), h("span", { class: "soft", text: ".pages.dev" })))
        : names.nameField(owned.suggested, "Your page's address", "cloud-name", true),
      ui.web.looks ? h("p", { class: "small", role: "status", text: `@${ui.web.looks} looks taken` }) : null,
      h("button", { type: "button", class: "link", text: ui.web.plain ? "Use a username" : "Use an address without a username", onclick: () => { ui.web.plain = !ui.web.plain; ui.web.looks = null; render(); } }),
      h("div", { class: "acts" }, h("button", { class: "btn red", disabled: Boolean(busy), text: busy ? "Checking…" : ui.web.looks ? "Try anyway" : "Turn on" }), names.lent() ? null : names.getToken())) : null;
  const open = s.phone ? [h("div", {}, two("Public page", siteState ?? "Add it on your computer"))] : [
    h("label", {}, two("Public page", siteState), h("input", { type: "checkbox", checked: Boolean(site || ui.web.adding), disabled: Boolean(busy), onchange: (e) => { if (!site && owned.name) return void cloudCall("adding", "web-on", {}); ui.web = site ? { ending: true } : { adding: e.target.checked }; last = ""; render(); } })),
    site ? h("div", {}, h("a", { class: "grow any", href: site.address, target: "_blank", rel: "noopener noreferrer", text: site.address.slice(8) }), copyKey(site.address)) : null,
    site && ui.web.ending ? h("div", {}, h("span", { class: "grow any", text: site.refused ? `Delete ${site.project} in Cloudflare first` : site.named ? "Turn off your page?" : "Delete your page?" }), busy ? h("button", { type: "button", class: "btn", disabled: true, text: site.named ? "Turning off…" : "Deleting…" }) : h("span", { class: "acts" }, btn(site.refused ? "Remove" : site.named ? "Turn off" : "Delete", () => cloudCall("ending", "web-off", site.refused ? { forget: true } : {}), "red"), btn("Keep", () => { ui.web = {}; render(); }))) : null,
    lapsed && !ui.web.ending ? h("form", { class: "col", onsubmit: (e) => { e.preventDefault(); cloudCall("token", "web-token", { token: e.target.token.value }); } }, names.tokenField("New Cloudflare token"), h("div", { class: "acts" }, h("button", { class: "btn red", disabled: Boolean(busy), text: busy ? "Checking…" : "Save token" }), names.getToken())) : null,
    adding,
    h("div", {}, two("Save as a website", ui.saved), btn("Save", async () => { const r = await call("web-save", {}), answer = await r.json(); ui.note = r.ok ? "" : answer.error; if (r.ok) ui.saved = answer.folder; render(); }))];
  const canAlert = "Notification" in window, alerting = canAlert && ui.alerts && Notification.permission === "granted";
  const allow = /Mac/.test(navigator.userAgent) ? "Allow your browser in System Settings > Notifications" : /Windows/.test(navigator.userAgent) ? "Allow your browser in Settings > System > Notifications" : "Allow your browser in your computer's notification settings";
  const alerts = async (e) => {
    ui.alerts = e.target.checked && (await Notification.requestPermission()) === "granted";
    localStorage.setItem("alerts", ui.alerts ? "1" : "0");
    ui.note = e.target.checked && !ui.alerts ? "Alerts are blocked in your browser" : "";
    if (ui.alerts) alertNow("alerts", Date.now(), "Alerts are on");
    last = ""; render();
  };
  return h("div", { class: "main" }, h("div", { class: "pad" },
    h("div", { class: "head left" }, h("span", { class: "narrow" }, round("back", "Back to Privacy", () => go("visibility"), "bare")), h("h1", { text: "Settings", style: "font-size:28px" })), scene("", mode()), note(),
    h("div", { class: "cols" }, sec("Username", names.setting()), sec("Your devices", phone),
    sec("Blocked people", s.blocked.map((p) => h("div", {}, two(p.name || "Someone", p.at ? `Blocked ${dayOf(p.at)}` : "Blocked"), btn("Unblock", () => act("unblock", { key: p.key })))), s.blocked.map(subscribe.ending)),
    sec("Your posts", h("label", {}, two("Let anyone follow you"), h("input", { type: "checkbox", checked: s.openFollow, onchange: (e) => act("open-follow", { on: e.target.checked }) })),
      s.openFollow || s.followers ? h("div", { class: "count" }, two(many(followerCount(), "follower"))) : null,
      s.openFollow || s.followers ? amount("places", "Direct sharing", "Followers your computer sends to", 10, 500, 1) : null),
    sec("Messages", h("label", {}, two("Hold messages for connections"), h("input", { type: "checkbox", checked: s.holdsMessages, onchange: (e) => act("hold-messages", { on: e.target.checked }) }))),
    sec("Referrals", referrals.setting(two)),
    sec("Storage", [amount("kept", "Other people's posts, GB", `${sizeOf(s.keeping)} used`, 0.1, 1000, "any")]),
    sec("Public page", open),
    sec("Helping share", s.people.some((p) => p.helps) ? [amount("upload", "Upload a day, GB", `${sizeOf(s.passed)} today`, 0.1, 1000, "any"), amount("disk", "Storage, GB", null, 0.1, 1000, "any")] : null),
    sec("Payments", paid, subscribe.running(ui.unpaying), s.pay ? h("label", {}, two("Tips"), h("input", { type: "checkbox", checked: s.tips, onchange: (e) => act("tips", { on: e.target.checked }) })) : null, subscribe.setting(), shop.row()),
    sec("AI", ai.section()),
    sec("Updates", s.update ? updateCard : null),
    sec("Appearance", BOTH && h("div", {}, h("div", { class: "looks", role: "group", "aria-label": "Appearance" }, [["Auto", null], ["Light", "light"], ["Dark", "dark"]].map(([label, look]) => h("button", { type: "button", "aria-pressed": String(localStorage.getItem("look") === look), onclick: () => { if (look) localStorage.setItem("look", look); else localStorage.removeItem("look"); wear(); last = ""; render(); } }, own("look", screenIn(look)), h("span", { text: label })))))),
    sec(HERE ? "This computer" : "This device", canAlert ? h("label", {}, two("Message alerts", alerting ? allow : "Only while Moonlight is open in your browser"), h("input", { type: "checkbox", checked: alerting, onchange: alerts })) : null,
      s.folder ? h("div", {}, two("Stored on this computer", s.folder)) : null, s.phone ? null : leave.row()))));
}

function welcome() {
  const point = (text) => h("li", {}, moon("open", 16), h("span", { text }));
  return h("div", { class: "main side" }, scene("tall"), h("form", { class: "pad", onsubmit: async (e) => { e.preventDefault(); if (await act("name", { name: e.target.name.value })) go("visibility"); } },
    h("h1", {}, wordmark()),
    h("ul", { class: "points" }, point(`Everything is stored on ${COMPUTER}`), point("You're visible only when you choose"), point("You're reachable only while Moonlight is running")),
    note(),
    field("Your name", h("input", { type: "text", name: "name", "data-keep": "welcome-name", maxLength: 40, required: true, autocomplete: "off" })),
    h("button", { class: "btn red big", text: "Continue" }), accounts.cancel()));
}
function signIn() {
  return h("div", { class: "main side" }, scene("tall"), h("div", { class: "pad" }, h("h1", {}, wordmark()), h("p", { role: "status", text: gate.text }),
    HERE ? null : h("form", { class: "sec", style: "gap:12px", onsubmit: async (e) => { e.preventDefault(); const r = await call("pair", { code: e.target.code.value }), answer = await r.json(); if (!r.ok) { gate.text = answer.error; return render(); } localStorage.setItem("key", answer.key); location.reload(); } },
      field("Code or passphrase", h("input", { type: "password", name: "code", "data-keep": "code", autocomplete: "off", autocapitalize: "off", maxLength: 200, required: true }), "Get a code in Settings on your computer"),
      h("button", { class: "btn red big", text: "Open" }))));
}

const SCREENS = { feed, messages: () => h("div", { class: "main" }, h("div", { class: "empty" }, scene("round", mode()), h("p", { text: "Choose a conversation." }))), chat, newgroup: groupForm, members: groupForm, pages, theirs, contacts, followers, following, find, profile, visibility, settings, referrals: () => referrals.screen(), shop: () => shop.screen(), order: () => shop.order() };
const kit = { ctx: null, module: null, mic: null, micWait: null, cam: null, camTurn: 0, shoot: null, shot: 0, video: null, source: null, micNode: null, ear: null, reader: null, decoding: false, id: null, was: null, busy: false, ended: false, seen: 0, level: "0", ring: 0, tick: 0, camTimer: 0, stage: h("div", { class: "callroot" }), drawn: "", theirs: h("canvas", { class: "theirs", width: 640, height: 480 }), mine: h("canvas", { class: "mine", width: 320, height: 240 }) };
const outbox = { "call-audio": { busy: false, parts: [] }, "call-video": { busy: false, parts: [] } };
const span = (since) => { const n = Math.max(0, Math.floor((Date.now() - since) / 1000)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; };
async function send(action, bytes) {
  const box = outbox[action];
  box.parts = action === "call-video" ? [bytes] : [...box.parts.slice(-8), bytes];
  if (box.busy) return;
  box.busy = true;
  while (box.parts.length && s?.call?.state === "on") await call(action, new Blob(box.parts.splice(0)), "application/octet-stream").catch(() => {});
  Object.assign(box, { busy: false, parts: [] });
}
function wake() {
  try {
    kit.ctx ??= new AudioContext();
    return kit.ctx.resume();
  } catch (e) { return Promise.reject(e); }
}
const rest = () => { if (!s?.call && !kit.busy && !kit.mic) kit.ctx?.suspend().catch(() => {}); };
for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => { if (!kit.ctx) wake().then(rest).catch(() => {}); }, { once: true, capture: true });
async function listen() {
  await wake();
  kit.mic ??= await (kit.micWait ??= navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).finally(() => { kit.micWait = null; }));
}
function ring(way) {
  clearInterval(kit.ring);
  kit.ring = 0;
  if (!way) return;
  const [notes, loud, every] = way === "in" ? [[587.33, 739.99, 880], 0.1, 2600] : [[440, 554.37], 0.04, 3400];
  const chime = () => wake().then(() => {
    if (!kit.ring) return;
    notes.forEach((hz, i) => {
      const t = kit.ctx.currentTime + i * 0.17, bell = kit.ctx.createGain();
      bell.gain.setValueAtTime(0.0001, t);
      bell.gain.exponentialRampToValueAtTime(loud, t + 0.012);
      bell.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
      bell.connect(kit.ctx.destination);
      for (const [times, part] of [[1, 1], [2, 0.28], [3, 0.08]]) {
        const o = kit.ctx.createOscillator(), level = kit.ctx.createGain();
        o.frequency.value = hz * times;
        level.gain.value = part;
        o.connect(level).connect(bell);
        o.start(t);
        o.stop(t + 1.35);
      }
    });
  }).catch(() => {});
  kit.ring = setInterval(chime, every);
  chime();
}
function cameraOff() {
  kit.camTurn++;
  clearInterval(kit.camTimer);
  kit.cam?.getTracks().forEach((t) => t.stop());
  kit.video?.remove();
  Object.assign(kit, { cam: null, video: null, shoot: null });
  ui.camOn = false;
}
function release() {
  clearInterval(kit.tick);
  cameraOff();
  for (const node of [kit.source, kit.micNode, kit.ear]) node?.disconnect();
  kit.mic?.getTracks().forEach((t) => t.stop());
  kit.reader?.cancel?.()?.catch(() => {});
  Object.assign(kit, { mic: null, source: null, micNode: null, ear: null, reader: null, seen: 0, level: "0" });
  Object.assign(ui, { muted: false, theirVideo: false, callSmall: false });
  setTimeout(rest, 1500);
}
function quiet() {
  ring("");
  release();
}
function heard(kind, bytes) {
  if (kind === 1) return void kit.ear?.port.postMessage(bytes.slice());
  const reader = kit.reader;
  if (kit.decoding) return;
  kit.decoding = true;
  createImageBitmap(new Blob([bytes], { type: "image/jpeg" })).then((img) => {
    const c = kit.theirs;
    if (kit.reader === reader && img.width <= 1920 && img.height <= 1920) {
      if (c.width !== img.width || c.height !== img.height) Object.assign(c, { width: img.width, height: img.height });
      c.getContext("2d").drawImage(img, 0, 0);
      kit.seen = Date.now();
      if (!ui.theirVideo) { ui.theirVideo = true; render(); }
    }
    img.close();
  }).catch(() => {}).finally(() => { kit.decoding = false; });
}
async function openMedia() {
  let reader = (kit.reader = true);
  try {
    const r = await call("call-media", {});
    if (!r.ok || kit.reader !== true) { r.body?.cancel().catch(() => {}); if (!r.ok) { release(); render(); } return; }
    reader = kit.reader = r.body.getReader();
    for (let rest = new Uint8Array(0); ;) {
      const { value, done } = await reader.read();
      if (done) break;
      let all = value, at = 0;
      if (rest.length) { all = new Uint8Array(rest.length + value.length); all.set(rest); all.set(value, rest.length); }
      for (let size; all.length - at >= 5 && all.length - at - 5 >= (size = new DataView(all.buffer, all.byteOffset + at + 1, 4).getUint32(0)); at += 5 + size) heard(all[at], all.subarray(at + 5, at + 5 + size));
      rest = all.slice(at);
    }
  } catch {} finally { if (kit.reader === reader) kit.reader = null; }
}
async function speak() {
  try { await wake(); await (kit.module ??= kit.ctx.audioWorklet.addModule("/voice.js")); } catch { kit.module = null; return; }
  if (s?.call?.state !== "on" || kit.micNode || !kit.mic) return;
  const still = kit.ctx.createGain();
  still.gain.value = 0;
  kit.ear = new AudioWorkletNode(kit.ctx, "ear", { numberOfInputs: 0, outputChannelCount: [1] });
  kit.ear.port.onmessage = ({ data }) => { kit.level = Math.min(1, data * 6).toFixed(2); document.querySelector(".callview .who .av")?.style.setProperty("--level", kit.level); };
  kit.ear.connect(kit.ctx.destination);
  kit.micNode = new AudioWorkletNode(kit.ctx, "mic");
  kit.micNode.port.onmessage = ({ data }) => { if (!ui.muted) send("call-audio", data); kit.shoot?.(); };
  kit.micNode.connect(still).connect(kit.ctx.destination);
  kit.source = kit.ctx.createMediaStreamSource(kit.mic);
  kit.source.connect(kit.micNode);
  kit.tick = setInterval(() => { if (ui.theirVideo && Date.now() - kit.seen > 2500) { ui.theirVideo = false; render(); } }, 1000);
}
async function camera(on) {
  cameraOff();
  const turn = kit.camTurn;
  if (!on) return render();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, frameRate: 15 } }); } catch { if (turn === kit.camTurn) { ui.note = "Allow the camera to show video"; render(); } return; }
  if (turn !== kit.camTurn || s?.call?.state !== "on") return stream.getTracks().forEach((t) => t.stop());
  const v = (kit.video = h("video", { class: "unseen", muted: true, playsInline: true }));
  kit.cam = v.srcObject = stream;
  document.body.append(v);
  await v.play().catch(() => {});
  if (turn !== kit.camTurn) return;
  ui.camOn = true;
  kit.shoot = () => {
    if (!v.videoWidth || Date.now() - kit.shot < 85) return;
    kit.shot = Date.now();
    const c = kit.mine, k = Math.min(1, 480 / v.videoWidth), w = Math.round(v.videoWidth * k), tall = Math.round(v.videoHeight * k);
    if (c.width !== w || c.height !== tall) Object.assign(c, { width: w, height: tall });
    c.getContext("2d").drawImage(v, 0, 0, w, tall);
    if (s?.call?.state === "on" && !outbox["call-video"].busy) c.toBlob((blob) => blob && turn === kit.camTurn && send("call-video", blob), "image/jpeg", 0.6);
  };
  kit.camTimer = setInterval(kit.shoot, 90);
  render();
}
function syncCall() {
  const c = s.call, same = c?.id === kit.id, was = same ? kit.was : null;
  if (kit.id && !same) {
    quiet();
    if (!kit.ended && kit.was !== "in") ui.note = kit.was === "out" ? "No answer" : "Call ended";
  }
  kit.id = c?.id ?? null;
  kit.was = c?.state ?? null;
  if (!c || s.phone) return;
  if (c.state !== was) ring(c.state === "in" ? "in" : c.state === "out" && kit.mic ? "out" : "");
  if (c.state === "in" && was !== "in" && ui.alerts && document.hidden && "Notification" in window && Notification.permission === "granted") alertNow("call", c.id, `${nameOf(s.people.find((p) => p.key === c.key) ?? {})} is calling`);
  if (c.state !== "in" && kit.mic && !kit.reader) openMedia();
  if (c.state === "on" && was !== "on" && kit.mic) speak();
}
const accounts = accountsOn({ h, btn, round, avatar, ico, call, ring, nameOf, ui, state: () => (gate ? null : s), render: () => render(), tell: (...what) => { if (ui.alerts && "Notification" in window && Notification.permission === "granted") alertNow(...what); } });
async function hold(start) {
  if (kit.busy) return;
  Object.assign(kit, { busy: true, ended: false });
  try { await listen(); } catch { ui.note = "Allow the microphone to call"; }
  if (!kit.mic || !(await start().catch(() => false))) release();
  kit.busy = false;
  render();
}
const ringThem = (key) => hold(async () => !s.call && act("call-start", { key }));
const pickUp = (id = s.call?.id) => hold(async () => s.call?.id === id && act("call-answer", { call: id }));
const hangUp = () => { kit.ended = true; act("call-end", { call: s.call?.id }).catch(() => {}); };
function showCall() {
  const c = !gate && s?.call, home = document.querySelector("dialog[open]") ?? document.body;
  for (const e of [kit.stage, toast]) if (e.parentNode !== home) home.append(e);
  const now = c ? JSON.stringify([c.key, c.id, c.state, s.phone, Boolean(kit.mic), ui.callSmall, ui.muted, ui.camOn, ui.theirVideo, nameOf(s.people.find((p) => p.key === c.key) ?? {})]) : gate ? "" : accounts.callId();
  if (now === kit.drawn) return;
  kit.drawn = now;
  kit.stage.replaceChildren(...[c ? callView() : gate ? null : accounts.bar()].filter(Boolean));
}
document.addEventListener("close", showCall, true);
setInterval(() => { if (s?.call?.state === "on") for (const e of document.querySelectorAll("[data-clock]")) e.textContent = span(s.call.since); }, 1000);
function callView() {
  const c = s.call, p = s.people.find((x) => x.key === c.key) ?? { key: c.key, name: "" }, name = nameOf(p), mine = !s.phone && kit.mic;
  const end = round("call", c.state === "in" ? "Decline" : "End call", hangUp, "red end"), face = avatar(p);
  const line = (cls) => { const e = h("span", { class: cls, text: c.state === "on" ? span(c.since) : c.state === "in" ? "Calling you" : "Calling" }); if (c.state === "on") e.dataset.clock = ""; return e; };
  const who = () => h("span", { class: "grow" }, h("strong", { text: name }), line("small soft one"));
  if (c.state === "in") return h("div", { class: "callbar", role: "alert" }, avatar(p, true), who(), s.phone ? null : round("call", "Answer", () => pickUp(), "go"), end);
  if (!mine || ui.callSmall) return h("div", { class: "callbar" }, avatar(p, true), who(), mine ? round("open", "Open call", () => { ui.callSmall = false; render(); }) : null, end);
  face.style.setProperty("--level", kit.level ?? "0");
  return h("div", { class: "callview" },
    ui.theirVideo ? kit.theirs : h("div", { class: "who" }, face, h("strong", { text: name }), line("soft")),
    ui.theirVideo ? h("span", { class: "over" }, `${name} · `, line("")) : null,
    ui.camOn ? kit.mine : null,
    h("div", { class: "callkeys" }, round("shrink", "Back to Moonlight", () => { ui.callSmall = true; render(); }),
      c.state === "on" ? round(ui.muted ? "micoff" : "mic", ui.muted ? "Unmute" : "Mute", () => { ui.muted = !ui.muted; render(); }, ui.muted ? "lit" : "") : null,
      c.state === "on" ? round(ui.camOn ? "video" : "videooff", ui.camOn ? "Turn camera off" : "Turn camera on", () => camera(!ui.camOn), ui.camOn ? "lit" : "") : null, end));
}
function render() {
  const app = document.getElementById("app");
  if (leave.over() || (!gate && !s)) return;
  showCall();
  tell();
  tip.draw();
  subscribe.draw();
  shop.notice();
  ai.draw();
  accounts.draw();
  const first = !gate && !s.name && !s.phone, name = gate ? "gate" : first ? "welcome" : SCREENS[route.name] ? route.name : "feed";
  if (name === "theirs" && person() && !ui.theirs[route.key]) return loadTheirs(route.key);
  drawUpdate();
  drawGetting();
  if (playing && s?.call) viewer.close();
  playing?.look?.();
  const now = JSON.stringify([s && { ...s, getting: 0, update: Boolean(s.update) }, route, ui, lost, gate]);
  if (now === last || app.querySelector("[data-picking]")) return;
  const video = [...app.querySelectorAll("video")].find((v) => !v.paused && !v.ended);
  if (video) return void video.addEventListener("pause", render, { once: true });
  last = now;
  const kept = new Map([...app.querySelectorAll("[data-keep]")].map((e) => [e.dataset.keep, e.value]));
  const active = document.activeElement?.dataset?.keep, at = active ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const thread = app.querySelector(".thread"), atEnd = !thread || thread.scrollHeight - thread.scrollTop - thread.clientHeight < 40, same = thread?.dataset.thread === route.key, top = thread?.scrollTop;
  const scrolled = app.querySelector(".main")?.scrollTop, wasRoute = app.dataset.route;
  const split = !gate && !first && SPLIT.includes(name);
  app.toggleAttribute("data-bare", Boolean(gate) || first);
  app.toggleAttribute("data-split", split);
  app.setAttribute("data-route", name);
  app.replaceChildren(...[...(gate ? [signIn()] : first ? [welcome()] : [ai.pill, behind, nav(), listPane(), SCREENS[name](), split ? h("div", { class: "aside" }, h("div", { class: "pad" }, myPage(), shared())) : null]), lost && updating !== "restart" ? warn() : null].filter(Boolean));
  for (const e of app.querySelectorAll("[data-keep]")) {
    if (kept.has(e.dataset.keep)) e.value = kept.get(e.dataset.keep);
    if (e.dataset.keep === active) { e.focus(); try { e.setSelectionRange(...at); } catch {} }
  }
  const t = app.querySelector(".thread");
  if (t) t.scrollTop = same && !atEnd ? top : t.scrollHeight;
  else if (wasRoute === name && scrolled) app.querySelector(".main").scrollTop = scrolled;
  const p = name === "chat" && person(), g = name === "chat" && group();
  if (p?.unread && !document.hidden) call("read", { key: p.key });
  if (g?.unread && !document.hidden) call("group-read", { group: g.id });
  if (name === "followers" && s?.joined.count && !document.hidden && !gate) call("followers-read", {});
  redraw();
}
addEventListener("visibilitychange", () => { last = ""; render(); });

let before = null;
function alertNew() {
  const all = [...s.people, ...s.groups], counts = Object.fromEntries(all.map((p) => [p.id ?? p.key, p.unread]));
  if (before && ui.alerts && "Notification" in window && Notification.permission === "granted") {
    for (const p of all) if (p.unread > (before[p.id ?? p.key] ?? 0) && (document.hidden || route.key !== (p.id ?? p.key))) alertNow(p.id ?? p.key, p.messages.at(-1)?.at ?? Date.now(), `New message from ${p.id ? p.name : nameOf(p)}`);
  }
  if (before && s.joined.count > before[""] && route.name !== "followers") {
    ui.note = followed(s.joined);
    if (ui.alerts && document.hidden && "Notification" in window && Notification.permission === "granted") alertNow("followers", Date.now(), ui.note);
  }
  before = { ...counts, "": s.joined.count };
  const met = referrals.hear(ui.alerts && "Notification" in window && Notification.permission === "granted");
  if (met && route.name === "referrals" && !ui.referring) go("chat", met);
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
      if (lines.length) { const now = JSON.parse(lines.at(-1)); if (lost && ui.reload && now.update?.version !== ui.reload) location.reload(); s = now; lost = ""; alertNew(); saveReady(); syncCall(); accounts.hear(); render(); if (aside && s[aside.awaits] && route.name === "settings") { go("feed"); openMaker(); } }
    }
  } catch {}
  if (leave.over() || accounts.moving()) break;
  if (leave.busy()) { await new Promise((r) => setTimeout(r, 500)); continue; }
  if (s?.call) { s.call = null; syncCall(); }
  lost = HERE ? "Moonlight isn't running on this computer." : "Can't reach your computer. Trying again. If it has just come back on, close your Tor browser and open it again.";
  if (s) render(); else document.getElementById("app").replaceChildren(h("p", { class: "pad", role: "status", text: lost }));
  await new Promise((r) => setTimeout(r, 2000));
}
