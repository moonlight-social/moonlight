const AMOUNTS = [200, 500, 1000];

export function tipsOn({ h, ico, btn, round, field, money, symbolOf, priceOf, call, nameOf, personOf, opened }) {
  const inside = h("div"), sheet = h("dialog", { class: "tip", "aria-label": "Tip", tabIndex: -1 }, inside);
  let now = null;
  document.body.append(sheet);
  sheet.addEventListener("close", () => { if (!sheet.open) finish(); });
  function finish() {
    if (!now) return;
    const { key, done } = now;
    now = null;
    inside.replaceChildren();
    if (personOf(key)?.tipping?.paid) call("tip-clear", { key });
    done?.();
  }
  const close = () => { sheet.close(); finish(); };
  function open(key, done) {
    now = { key, done, amount: null, other: "", note: "", wrong: "", asking: false, drawn: "" };
    draw();
    if (now) { sheet.showModal(); sheet.focus(); opened(); }
  }
  async function pay(person) {
    const { currency, least, most } = person.tips, amount = now.amount ?? priceOf(now.other.trim()), asked = now;
    now.wrong = amount === null || amount < least || amount > most ? `Enter an amount from ${money({ amount: least, currency })} to ${money({ amount: most, currency })}` : "";
    if (now.wrong) return draw();
    const tab = window.open("", "_blank");
    now.asking = true;
    draw();
    let answer;
    try { answer = await (await call("tip", { key: person.key, amount, note: now.note })).json(); } catch { answer = { error: "Moonlight didn't answer" }; }
    if (answer.url && tab) { tab.opener = null; tab.location.replace(answer.url); } else tab?.close();
    Object.assign(asked, { asking: false, wrong: answer.error ?? "" });
    draw();
  }
  function form(person) {
    const { currency } = person.tips, chosen = now.amount ?? priceOf(now.other.trim());
    const go = h("button", { class: "btn red big" });
    const keys = AMOUNTS.map((amount) => h("button", { type: "button", text: money({ amount, currency }), disabled: now.asking, onclick: () => { now.amount = amount; now.other = other.value = ""; mark(); } }));
    const other = h("input", { type: "text", inputMode: "decimal", maxLength: 9, autocomplete: "off", value: now.other, disabled: now.asking, oninput: () => { now.other = other.value; now.amount = null; mark(); } });
    const note = h("input", { type: "text", maxLength: 200, autocomplete: "off", placeholder: "Add a note", "aria-label": "Note", value: now.note, disabled: now.asking, oninput: () => { now.note = note.value; } });
    function mark() {
      const amount = now.amount ?? priceOf(now.other.trim());
      keys.forEach((key, i) => key.setAttribute("aria-pressed", String(AMOUNTS[i] === now.amount)));
      go.textContent = now.asking ? "Opening Stripe…" : !person.online ? "Tip when online" : amount ? `Tip ${money({ amount, currency })}` : "Tip";
      go.disabled = now.asking || !person.online || (now.amount === null && !now.other.trim());
    }
    mark();
    return h("form", { onsubmit: (e) => { e.preventDefault(); pay(personOf(now.key)); } },
      h("div", { class: "seg", role: "group", "aria-label": "Amount" }, keys), field(`Other amount (${symbolOf(currency)})`, other), person.follower || person.following ? null : note,
      now.wrong ? h("p", { class: "wrong", role: "alert", text: now.wrong }) : null, go);
  }
  const paying = (person) => h("div", { class: "paying" }, ico("tip", 40), h("strong", { text: person.tipping.paid ? `Tipped ${money(person.tipping)}` : money(person.tipping) }),
    person.tipping.paid ? btn("Done", close, "red") : [h("span", { class: "small soft", role: "status", text: "Waiting for payment" }),
      h("a", { class: "btn red", href: person.tipping.url, target: "_blank", rel: "noopener noreferrer", text: "Open Stripe" }), btn("Change amount", () => call("tip-clear", { key: person.key }))]);
  function draw() {
    if (!now) return;
    const person = personOf(now.key);
    if (!person || (!person.tips && !person.tipping)) { if (sheet.open) return close(); now = null; return; }
    const drawn = JSON.stringify([person.tips, person.tipping, person.online, person.name, now.wrong, now.asking]);
    if (drawn === now.drawn) return;
    now.drawn = drawn;
    const at = [...inside.querySelectorAll("input")].indexOf(document.activeElement);
    inside.replaceChildren(h("header", {}, h("h2", { text: `Tip ${nameOf(person)}` }), round("close", "Close", close, "bare")), person.tipping && !now.asking ? paying(person) : form(person));
    inside.querySelectorAll("input")[at]?.focus();
  }
  return {
    open, draw,
    small: (person) => h("button", { type: "button", class: "rx", "aria-label": "Tip", title: "Tip", onclick: () => open(person.key) }, ico("tip", 18)),
    wide: (person) => h("button", { type: "button", class: "btn", onclick: () => open(person.key) }, ico("tip", 18), "Tip"),
  };
}
