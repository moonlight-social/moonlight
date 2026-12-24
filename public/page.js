const HERE = ["localhost", "127.0.0.1"].includes(location.hostname);
const COMPUTER = HERE ? "this computer" : "your computer";
for (const e of document.querySelectorAll(".computer")) e.textContent = COMPUTER;
let hadCode = false;
const $ = (id) => document.getElementById(id);
const given = new URLSearchParams(location.hash.slice(1)).get("key");
if (given) { localStorage.setItem("key", given); history.replaceState(null, "", "/"); }
const call = (action, body, type) => fetch(`/api/${action}`, {
  method: body === undefined ? "GET" : "POST",
  headers: { authorization: `Bearer ${localStorage.getItem("key")}`, ...(type && { "content-type": type }) },
  body: body === undefined ? undefined : type ? body : JSON.stringify(body),
});
async function act(action, body, type) {
  const r = await call(action, body, type);
  noteText = r.ok ? "" : (await r.json()).error;
  draw();
  return r.ok;
}
let noteText = "", last = "", s = null;
// Text from other people is only ever set as text, never as HTML.
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
const button = (label, run) => el("button", { type: "button", textContent: label, onclick: run });
const photos = {};
let blocking = null; // the person the owner is being asked about

async function theirPhoto(key) {
  photos[key] = { refused: "Opening their photo…" }; draw();
  const r = await call("their-photo", { key });
  photos[key] = r.ok ? { src: URL.createObjectURL(await r.blob()) } : { refused: (await r.json()).error };
  last = ""; draw();
}

function status() {
  if (s.state === "offline") return "Offline. Nobody can find or reach you.";
  if (s.state === "connecting") return `Going online…${s.trouble ? ` ${s.trouble}. Trying again.` : ""}`;
  return (s.looking ? `Online. Anyone looking under "${s.looking.words}" can see your outline.` : "Online to people you've met. New people can't see you until you start looking.");
}

function draw() {
  if (!s) return;
  $("status").textContent = noteText || status();
  $("broadcast").checked = s.broadcast;
  const now = JSON.stringify([s.looking, s.hasPhoto, s.seen, s.asking, s.people, s.blocked, s.phonesOn, s.link, s.hasPassphrase, s.phones, s.code, blocking, photos]);
  if (now === last || document.activeElement?.closest?.("form.say")?.querySelector("input").value) return;
  last = now;
  $("stop").hidden = !s.looking;
  $("photo-note").textContent = s.hasPhoto ? `Your photo is on ${COMPUTER}. Nobody can open it until you share it with them.` : `No photo yet. It stays on ${COMPUTER}.`;
  const rows = (list, make, empty) => (list.length ? list.map(make) : [el("p", { className: "soft", textContent: empty })]);
  $("seen").replaceChildren(...rows(s.seen, (o) => el("div", { className: "row" }, el("p", { textContent: o.text }), o.asked ? el("span", { className: "soft", textContent: "Asked, waiting" }) : button("Ask to meet", () => act("ask", { pub: o.pub }))), s.looking ? "No one else is online under these words." : ""));
  $("asking").replaceChildren(...rows(s.asking, (o) => el("div", { className: "row" }, el("p", { textContent: o.text }), button("Accept", () => act("accept", { pub: o.pub }))), "No requests."));
  $("people").replaceChildren(...rows(s.people, (p) => {
    const box = el("div", { className: "row" }), inner = el("div", { style: "flex:1 1 100%" });
    inner.append(el("p", { textContent: p.text }), el("p", { className: "soft", textContent: p.online ? "Online now" : "Offline" }),
      el("div", { className: "acts" }, button(p.mayPhoto ? "Withdraw my photo" : "Share my photo", () => act("share", { key: p.key, on: !p.mayPhoto })), button("Open their photo", () => theirPhoto(p.key)), button("Block", () => { blocking = p.key; draw(); })));
    if (blocking === p.key) {
      const block = (forget) => { blocking = null; delete photos[p.key]; act("block", { key: p.key, forget }); };
      inner.append(el("p", { textContent: "Block them? You'll look offline to them, and they won't be told. They keep anything they've already seen. If you start looking again, they can still find your new outline under the same words." }),
        el("div", { className: "acts" }, button("Block and keep messages", () => block(false)), button("Block and delete messages", () => block(true)), button("Cancel", () => { blocking = null; draw(); })));
    }
    const photo = photos[p.key];
    if (photo?.src) inner.append(el("img", { src: photo.src, alt: "Their photo" }));
    if (photo?.refused) inner.append(el("p", { className: "soft", textContent: photo.refused }));
    for (const m of p.messages) inner.append(el("p", { textContent: `${m.mine ? "You" : "Them"}: ${m.text}` }, ...(m.waiting ? [el("span", { className: "soft", textContent: p.online ? " (sending)" : ` (on ${COMPUTER} until you're both online)` })] : [])));
    const input = el("input", { type: "text", maxLength: 2000, ariaLabel: "Message" });
    inner.append(el("form", { className: "say", onsubmit: async (e) => { e.preventDefault(); const text = input.value; input.value = ""; if (!(await act("message", { key: p.key, text }))) input.value = text; } }, input, el("button", { textContent: "Send" })));
    box.append(inner); return box;
  }, "No one yet."));
  $("phone-part").hidden = s.phone;
  $("phones-on").checked = s.phonesOn;
  $("link").textContent = !s.phonesOn ? "" : s.link?.trouble ?? (s.link?.state === "on" ? "Connected to Tor. A new address can take a minute or two to work." : "Connecting to Tor.");
  $("phones-ready").hidden = !s.link?.address;
  $("phone-address").textContent = s.link?.address ? `http://${s.link.address}` : "";
  if (s.link?.qr) {
    $("qr").setAttribute("viewBox", `0 0 ${s.link.qr.size} ${s.link.qr.size}`);
    $("qr").querySelector("path").setAttribute("d", s.link.qr.path);
  }
  $("code").textContent = s.code ? `In your phone's Tor browser, open the address above and enter ${s.code.slice(0, 4)} ${s.code.slice(4)}. The code works once, for 5 minutes.` : hadCode ? "That code has been used or has ended. Get another if you need one." : "";
  hadCode ||= Boolean(s.code);
  $("phones").replaceChildren(...s.phones.map((p) => el("div", { className: "row" }, el("p", { textContent: p.byPassphrase ? `Phone signed in with your passphrase ${new Date(p.at).toLocaleString()}` : `Phone added ${new Date(p.at).toLocaleString()}` }), button("Remove", () => act("phone-remove", { id: p.id })))));
  $("passphrase-note").textContent = s.hasPassphrase ? "You have a passphrase. Phones that used it stay signed in until you remove them. Changing or removing the passphrase signs them all out." : "Tor browsers often forget your phone when they close. A passphrase lets you back in without a code. Use four or five unrelated words.";
  $("no-passphrase").hidden = !s.hasPassphrase;
  $("blocked-part").hidden = !s.blocked.length;
  $("blocked").replaceChildren(...s.blocked.map((p) => el("div", { className: "row" }, el("p", { textContent: p.text }), button("Unblock", () => act("unblock", { key: p.key })))));
}
$("look").onsubmit = (e) => { e.preventDefault(); act("look", Object.fromEntries(new FormData(e.target))); };
$("stop").onclick = () => act("stop", {});
$("photo").onchange = (e) => e.target.files[0] && act("photo", e.target.files[0], e.target.files[0].type);
$("phones-on").onchange = (e) => act("phone-switch", { on: e.target.checked });
$("passphrase").onsubmit = (e) => { e.preventDefault(); act("phone-passphrase", { passphrase: e.target.passphrase.value }); e.target.reset(); };
$("no-passphrase").onclick = () => act("phone-passphrase", {});
$("add-phone").onclick = () => act("phone-code", {});
$("pair").onsubmit = async (e) => {
  e.preventDefault();
  const r = await call("pair", { code: e.target.code.value }), answer = await r.json();
  if (!r.ok) return ($("status").textContent = answer.error);
  localStorage.setItem("key", answer.key);
  location.reload();
};
$("broadcast").onchange = (e) => act("broadcast", { on: e.target.checked });

// This call stays open as long as the page does. Closing the page ends it, and the site goes offline.
for (;;) {
  try {
    const r = await call("live");
    if (r.status === 401 || r.status === 403) {
      $("status").textContent = (await r.json()).error;
      $("pair").hidden = HERE; $("site").hidden = true;
      break;
    }
    if (!r.ok) throw new Error();
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ""; ;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop();
      if (lines.length) { s = JSON.parse(lines.at(-1)); draw(); }
    }
  } catch {}
  $("status").textContent = HERE ? "Your site isn't running on this computer." : "Can't reach your computer. Trying again. If it has just come back on, close your Tor browser and open it again.";
  await new Promise((r) => setTimeout(r, 2000));
}
