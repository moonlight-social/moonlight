export function subscribeOn({ steps, h, ico, btn, round, field, two, money, symbolOf, priceOf, many, call, act, nameOf, personOf, state, render, opened }) {
  const inside = h("div"), sheet = h("dialog", { class: "tip", "aria-label": "Subscription", tabIndex: -1 }, inside), form = { open: false, saving: false, wrong: "" };
  let now = null;
  document.body.append(sheet);
  sheet.addEventListener("close", () => { if (!sheet.open) finish(); });
  addEventListener("focus", () => { const person = now && personOf(now.key); if (person?.subscription && person.online) call("subscription-look", { key: person.key }).catch(() => {}); });
  const day = (at) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long", ...(new Date(at).getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
  const monthlyOf = (price) => `${money(price)} a month`;
  const stands = ({ state: at, until }) => ({ active: `Renews ${day(until)}`, ending: `Ends ${day(until)}`, late: `Payment missed. Ends ${day(until)}`, held: "On hold" })[at];
  const outside = (href, text, cls = "btn") => h("a", { class: cls, href, target: "_blank", rel: "noopener noreferrer", text });
  function finish() {
    if (!now) return;
    const { key } = now;
    now = null;
    inside.replaceChildren();
    if (personOf(key)?.subscribing?.paid) call("subscribe-clear", { key });
  }
  const close = () => { sheet.close(); finish(); };
  function open(key) {
    now = { key, wrong: "", asking: false, drawn: "" };
    draw();
    if (now) { sheet.showModal(); sheet.focus(); opened(); }
  }
  async function pay(person) {
    const asked = now, tab = window.open("", "_blank");
    Object.assign(now, { asking: true, wrong: "" });
    draw();
    let answer;
    try { answer = await (await call("subscribe", { key: person.key })).json(); } catch { answer = { error: "Moonlight didn't answer" }; }
    if (answer.url && tab) { tab.opener = null; tab.location.replace(answer.url); } else tab?.close();
    Object.assign(asked, { asking: false, wrong: answer.error ?? "" });
    draw();
  }
  function body(person) {
    const { monthly, subscription, subscribing } = person;
    if (subscription) return [h("strong", { text: monthlyOf(subscription) }), h("span", { class: "small soft", role: "status", text: subscribing?.paid ? "Subscribed" : stands(subscription) }),
      subscribing?.paid ? btn("Done", close, "red") : subscription.page ? outside(subscription.page, subscription.state === "active" ? "Cancel subscription" : "Open Stripe") : null];
    if (subscribing && !now.asking) return [h("strong", { text: monthlyOf(monthly) }), h("span", { class: "small soft", role: "status", text: "Waiting for payment" }), outside(subscribing.url, "Open Stripe", "btn red")];
    return [h("strong", { text: monthlyOf(monthly) }), now.wrong ? h("p", { class: "wrong", role: "alert", text: now.wrong }) : null,
      h("button", { type: "button", class: "btn red", disabled: now.asking || !person.online, onclick: () => pay(person), text: now.asking ? "Opening Stripe…" : person.online ? "Subscribe" : "Subscribe when online" })];
  }
  function draw() {
    if (!now) return;
    const person = personOf(now.key);
    if (!person || (!person.monthly && !person.subscription)) { if (sheet.open) return close(); now = null; return; }
    const drawn = JSON.stringify([person.monthly, person.subscription, person.subscribing, person.online, person.name, now.wrong, now.asking]);
    if (drawn === now.drawn) return;
    now.drawn = drawn;
    inside.replaceChildren(h("header", {}, h("h2", { text: person.subscription ? nameOf(person) : `Subscribe to ${nameOf(person)}` }), round("close", "Close", close, "bare")), h("div", { class: "paying" }, body(person)));
  }
  const button = (person) => {
    const { monthly, subscription } = person;
    if (!monthly && !subscription) return null;
    const text = !subscription ? `Subscribe ${monthlyOf(monthly)}` : { late: "Payment missed", held: "Subscription on hold" }[subscription.state] ?? "Subscribed";
    return h("button", { type: "button", class: subscription ? "btn" : "btn red", onclick: () => open(person.key) }, text);
  };

  async function save(e) {
    e.preventDefault();
    const s = state(), { price, page } = e.target.elements, amount = priceOf(price.value.trim()), { least, most, currency } = s.pay;
    form.wrong = amount === null || amount < least || amount > most ? `Set a price from ${money({ amount: least, currency })} to ${money({ amount: most, currency })}` : "";
    if (form.wrong) return render();
    form.saving = true;
    render();
    let answer;
    try { answer = await (await call("pay-monthly", { on: true, amount, page: page.value })).json(); } catch { answer = { error: "Moonlight didn't answer" }; }
    Object.assign(form, { saving: false, wrong: answer.error ?? "", open: Boolean(answer.error) });
    render();
  }
  const getLink = steps({ title: "Get the Stripe link", site: "Stripe", page: () => `https://dashboard.stripe.com/${state().pay?.test ? "test/" : ""}settings/billing/portal`, label: "Get the link", paste: "Paste link", field: "customer page", list: [["Sign in to Stripe"], ["Check this is on: ", "Cancel subscription"], ["Press ", "Activate link"], ["Copy the link"], ["Come back here and paste it"]] });
  function setting() {
    const s = state(), { monthly, pay } = s;
    if (!pay) return null;
    const { currency } = pay, on = monthly?.on === true, shown = on ? [monthlyOf({ amount: monthly.amount, currency }), many(s.subscribers, "subscriber")].join(" · ") : s.subscribers ? `Closed to new people · ${many(s.subscribers, "subscriber")}` : "Off";
    if (s.phone) return h("div", {}, two("Subscriptions", on ? shown : "Set up on your computer"));
    if (!form.open) return h("div", {}, two("Subscriptions", shown), h("span", { class: "acts" }, btn(on ? "Change" : "Set up", () => { form.open = true; render(); }), on ? btn("Turn off", () => act("pay-monthly", { on: false })) : null));
    return h("form", { class: "col", onsubmit: save },
      two("Subscriptions", s.keyNeeds.length ? `Key needs ${s.keyNeeds.join(", ")}` : null),
      field(`Monthly price (${symbolOf(currency)})`, h("input", { type: "text", name: "price", inputMode: "decimal", "data-keep": "monthly price", maxLength: 9, required: true, autocomplete: "off", placeholder: "5.00", value: monthly ? (monthly.amount / 100).toFixed(2) : "" }), on ? "For new subscribers" : undefined),
      field("Stripe customer page link", h("input", { type: "text", inputMode: "url", name: "page", "data-keep": "customer page", maxLength: 500, required: true, autocomplete: "off", placeholder: `https://billing.stripe.com/p/login/${pay.test ? "test_" : ""}…`, value: monthly?.page ?? "" }), "Where subscribers cancel"),
      form.wrong ? h("p", { class: "small wrong", role: "alert", text: form.wrong }) : null,
      h("div", { class: "acts" }, h("button", { class: "btn red", disabled: form.saving, text: form.saving ? "Checking…" : on ? "Save" : "Turn on" }), getLink(), btn("Close", () => { Object.assign(form, { open: false, wrong: "" }); render(); })));
  }
  const running = (removing) => { const s = state(); return s.subscriptions && (removing || !s.pay) ? h("div", {}, two(`${many(s.subscriptions, "subscription")} still running`, "End them in Stripe"), h("span", { class: "acts" }, outside("https://dashboard.stripe.com/subscriptions", "Open Stripe"))) : null; };
  const ending = (person) => (person.subscription?.page ? h("div", {}, two(person.name || "Someone", "Subscription still running"), h("span", { class: "acts" }, outside(person.subscription.page, "Cancel subscription"))) : null);
  return { open, draw, button, setting, running, ending };
}
