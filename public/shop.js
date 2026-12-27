import { byCountry, COUNTRIES, countryName, EUROPE, listed } from "/countries.js";

const SHOTS = 4, OPTIONS = 20, RATES = 5, EACH = 10, STATES = { "": "All", paid: "To send", sent: "Sent", cancelled: "Cancelled", refunded: "Refunded" }, STANDS = { paid: "Paid", sent: "Sent", cancelled: "Cancelled", refunded: "Refunded" };
const WHO = { anyone: "Anyone", followers: "Followers", subscribers: "Subscribers" };
const DETAILS = [["name", "Trading name", 80], ["address", "Address", 300], ["contact", "Email or phone", 120], ["returns", "Returns policy", 1000]];
const PLACE = [["name", "Full name", 80, "name", true], ["line1", "Address", 120, "address-line1", true], ["line2", "Address line 2", 120, "address-line2"], ["city", "Town or city", 80, "address-level2", true], ["region", "County or state", 80, "address-level1"], ["postcode", "Postcode", 20, "postal-code", true]];

export function shopOn({ token, steps, h, ico, btn, round, field, two, seek, money, symbolOf, priceOf, many, when, dayOf, avatar, nameOf, personOf, call, act, copyKey, mediaOf, plain, kinds, tidyKind, go, ui, state, route, render, opened }) {
  const inside = h("div"), sheet = h("dialog", { class: "tip shopping", tabIndex: -1 }, inside);
  let now = null, tab = null, offers = null, looked = 0, rates = null, busy = "";
  const book = { side: "sold", state: "", query: "", list: null, more: false, for: "" }, page = { id: null, order: null, for: "" };
  document.body.append(sheet);
  sheet.addEventListener("cancel", (e) => { if (now?.busy) e.preventDefault(); });
  sheet.addEventListener("close", () => { if (!sheet.open) finish(); });
  const shop = () => state().shop, mine = () => shop().mine, again = () => render();
  const priced = (amount, currency) => money({ amount, currency });
  const ask = async (action, body) => { try { const r = await call(action, body); return { ok: r.ok, ...(await r.json()) }; } catch { return { ok: false, error: "Moonlight didn't answer" }; } };
  const outside = (href, text, cls = "btn") => h("a", { class: cls, href, target: "_blank", rel: "noopener noreferrer", text });
  const from = (product, currency) => { const all = product.options.map((one) => one.amount), least = Math.min(...all); return `${least === Math.max(...all) ? "" : "From "}${priced(least, currency)}`; };

  function finish() {
    if (!now) return;
    for (const one of now.shots ?? []) if (one.url) URL.revokeObjectURL(one.url);
    now = null;
    inside.replaceChildren();
  }
  const close = () => { sheet.close(); finish(); };
  function open(made, label) {
    if (now) finish();
    now = { wrong: "", busy: false, drawn: "", ...made };
    sheet.setAttribute("aria-label", label);
    draw(true);
    if (now && !sheet.open) { sheet.showModal(); sheet.focus(); }
    opened();
  }
  function draw(fresh) {
    if (!now) return;
    const made = now.watch?.(), drawn = JSON.stringify([made ?? null, now.wrong, now.busy, ui.loaded]);
    if (made === null) return close();
    if (!fresh && drawn === now.drawn) return;
    now.drawn = drawn;
    const at = document.activeElement?.dataset?.at, caret = at && document.activeElement.selectionStart, top = sheet.scrollTop;
    inside.replaceChildren(...[now.body()].flat().filter(Boolean));
    const back = at && inside.querySelector(`[data-at="${at}"]`);
    if (back) { back.focus(); try { back.setSelectionRange(caret, caret); } catch {} }
    sheet.scrollTop = top;
  }
  const redraw = () => draw(true);
  const head = (title) => h("header", {}, h("h2", { text: title }), round("close", "Close", () => now?.busy || close(), "bare"));
  const wrong = () => (now.wrong ? h("p", { class: "wrong", role: "alert", text: now.wrong }) : null);

  const basketOf = (key) => shop().baskets[key] ?? [];
  const optionsOf = (person) => new Map((person?.shop?.products ?? []).flatMap((product) => product.options.map((option) => [option.id, { product, option, name: product.options.length > 1 ? `${product.name}, ${option.label}` : product.name }])));
  const counted = () => Object.values(shop().baskets).flat().reduce((sum, line) => sum + line.count, 0) + Object.values(shop().paying).length;
  const setLine = (key, id, count) => act("basket-line", { key, id, count });
  const chosen = new Map();
  function shelf(product, person) {
    const { currency } = person.shop, several = product.options.length > 1, open = product.options.find((one) => one.id === chosen.get(product.id)) ?? (several ? null : product.options[0]);
    const held = open && basketOf(person.key).find((line) => line.id === open.id), out = product.options.every((one) => one.out);
    return [
      several ? h("div", { class: "seg", role: "group", "aria-label": "Options" }, product.options.map((one) => h("button", { type: "button", disabled: one.out, "aria-pressed": String(open?.id === one.id), onclick: () => { chosen.set(product.id, one.id); ui.shelf = `${one.id} ${Date.now()}`; again(); }, text: `${one.label}${one.out ? " · Sold out" : ` · ${priced(one.amount, currency)}`}` }))) : null,
      h("div", { class: "buys" }, h("span", { class: "grow" }, h("strong", { text: open ? priced(open.amount, currency) : from(product, currency) }), product.delivery ? h("span", { class: "small soft", text: `Delivery: ${product.delivery}` }) : null),
        held ? h("button", { type: "button", class: "btn", onclick: () => basket(person.key) }, ico("basket", 18), `${held.count} in basket`)
          : h("button", { type: "button", class: "btn red", disabled: out || !open || open.out, onclick: () => setLine(person.key, open.id, 1) }, ico("basket", 18), out || open?.out ? "Sold out" : "Add to basket")),
    ];
  }
  function card(product, person) {
    const own = !person, by = person ?? { key: "me", name: state().name || "You" }, { currency } = person?.shop ?? mine();
    return h("article", { class: "post goods" },
      h("div", { class: "by" }, h("button", { type: "button", class: "who", title: own ? undefined : "About this shop", onclick: () => (own ? go("shop") : about(person)) }, avatar(by, true), h("span", {}, h("strong", { text: person?.shop.details.name || nameOf(by) }), h("br"), h("span", { class: "tiny soft", text: `${when(product.at)}${{ followers: " · Followers", subscribers: " · Subscribers" }[product.who] ?? ""}` }))),
        own ? round("edit", "Edit", () => edit(product.id), "bare") : null),
      product.media.length ? h("div", { class: `shots n${product.media.length}` }, product.media.map((m) => mediaOf(person?.key, m))) : null,
      h("h2", { class: "any", text: product.name }), product.text ? h("p", { class: "body", text: product.text }) : null,
      own ? h("p", { class: "small soft", text: `${from(product, currency)} · ${stock(product)}` }) : shelf(product, person));
  }
  const onSale = () => (mine()?.live ? mine().products.filter((product) => product.on && product.options.some((one) => !one.gone)) : []);
  const inFeed = () => [...onSale().map((p) => [p, null]), ...state().people.flatMap((who) => (who.shop?.products ?? []).map((p) => [p, who]))];
  const inTheirs = (who) => (who.shop?.products ?? []).map((p) => [p, who]);

  function about(person) {
    const read = () => personOf(person.key)?.shop ?? null;
    open({ watch: read, body: () => { const { details, rates: posts, currency } = read(); return [head(details.name), h("div", { class: "paying told" }, sellerLines(details), h("strong", { text: "Delivery" }), h("ul", { class: "prices" }, posts.map((rate) => h("li", {}, h("span", { class: "grow any", text: `${rate.name}: ${listed(rate.countries)}` }), h("span", { text: rate.amount ? priced(rate.amount, currency) : "Free" })))))]; } }, "About this shop");
  }
  const sellerLines = (details) => [h("p", { class: "body small", text: details.address }), h("p", { class: "body small", text: details.contact }), h("strong", { text: "Returns" }), h("p", { class: "body small", text: details.returns })];

  const basketKey = () => { const n = counted(); return n ? h("button", { type: "button", class: "round has", "aria-label": `Basket, ${n}`, title: "Basket", onclick: () => basket() }, ico("basket"), h("span", { class: "badge", text: String(n) })) : null; };
  function basket(only) {
    const keys = () => [...new Set([...Object.keys(shop().baskets), ...Object.keys(shop().paying)])].filter((key) => personOf(key));
    open({
      key: only ?? (keys().length === 1 ? keys()[0] : null), place: null,
      watch: () => { const person = now.key && personOf(now.key); return now.key ? (person ? [person.shop, person.online, basketOf(now.key), shop().paying[now.key], shop().bought] : null) : keys().map((key) => [key, basketOf(key)]); },
      body: () => (now.key ? oneBasket(personOf(now.key)) : [head("Baskets"), h("div", { class: "paying told" }, keys().map((key) => { const person = personOf(key), n = basketOf(key).reduce((sum, line) => sum + line.count, 0); return h("button", { type: "button", class: "plain", onclick: () => { now.key = key; redraw(); fillPlace(); } }, avatar(person, true), h("span", { class: "grow any", text: person.shop?.details.name ?? nameOf(person) }), h("span", { class: "small soft", text: shop().paying[key] ? "Waiting for payment" : many(n, "item") })); }))]),
    }, "Basket");
    fillPlace();
  }
  async function fillPlace() {
    const asked = now;
    if (!asked?.key || asked.place) return;
    const { address } = await ask("shop-address", {}), countries = personOf(asked.key)?.shop?.rates.flatMap((rate) => rate.countries) ?? [];
    if (now !== asked) return;
    asked.place = { ...Object.fromEntries(PLACE.map(([name]) => [name, address?.[name] ?? ""])), country: countries.includes(address?.country) ? address.country : countries.length === 1 ? countries[0] : "" };
    redraw();
  }
  function oneBasket(person) {
    const title = head(person.shop?.details.name ?? nameOf(person)), paying = shop().paying[person.key], met = optionsOf(person), lines = basketOf(person.key).map((line) => ({ ...line, ...met.get(line.id) }));
    if (paying) return [title, h("div", { class: "paying" }, ico("basket", 40), h("strong", { text: priced(paying.total, paying.currency) }), h("span", { class: "small soft", role: "status", text: "Waiting for payment" }), wrong(), outside(paying.url, "Open Stripe", "btn red"), btn("Change basket", async () => { now.wrong = (await ask("shop-unbuy", { order: paying.order })).error ?? ""; redraw(); }))];
    if (now.paid) return [title, h("div", { class: "paying" }, ico("tick", 40), h("strong", { text: "Order placed" }), btn("View order", () => { const { order } = now; close(); go("order", order); }, "red"))];
    if (!lines.length) return [title, h("div", { class: "paying" }, h("span", { class: "soft", text: "Your basket is empty" }))];
    const { currency, rates: posts } = person.shop ?? { currency: "gbp", rates: [] }, sum = lines.reduce((all, line) => all + (line.option?.amount ?? 0) * line.count, 0), post = posts.find((rate) => rate.countries.includes(now.place?.country)), blocked = lines.some((line) => !line.option || line.option.out);
    const row = (line) => h("div", { class: "line" }, h("span", { class: "grow" }, h("span", { class: "any", text: line.name ?? "No longer for sale" }), h("span", { class: "small soft", text: !line.option ? "Remove it to pay" : line.option.out ? "Sold out" : priced(line.option.amount * line.count, currency) })),
      line.count > 1 ? round("minus", "One fewer", () => setLine(person.key, line.id, line.count - 1), "bare") : round("trash", "Remove", () => setLine(person.key, line.id, 0), "bare"), h("span", { class: "count", text: String(line.count) }), h("button", { type: "button", class: "round bare", "aria-label": "One more", title: "One more", disabled: line.count >= EACH || !line.option || line.option.out, onclick: () => setLine(person.key, line.id, line.count + 1) }, ico("plus")));
    const put = (name) => (e) => { now.place[name] = e.target.value; };
    return [title, h("form", { onsubmit: (e) => { e.preventDefault(); pay(person); } },
      h("div", { class: "lines" }, lines.map(row)),
      now.place ? [...PLACE.map(([name, label, most, fill, must]) => field(label, h("input", { type: "text", "data-at": name, maxLength: most, autocomplete: fill, required: must === true, disabled: now.busy, value: now.place[name], oninput: put(name) }))),
        field("Country", h("select", { "data-at": "country", required: true, disabled: now.busy, onchange: (e) => { now.place.country = e.target.value; redraw(); } }, now.place.country ? null : h("option", { value: "", text: "Choose" }), byCountry(posts.flatMap((rate) => rate.countries)).map((code) => h("option", { value: code, selected: code === now.place.country, text: countryName(code) }))))] : null,
      h("div", { class: "sum" }, post ? [h("span", { text: `Delivery, ${post.name}` }), h("span", { text: post.amount ? priced(post.amount, currency) : "Free" })] : null, h("strong", { text: "Total" }), h("strong", { text: priced(sum + (post?.amount ?? 0), currency) })),
      wrong(), h("button", { class: "btn red big", disabled: now.busy || !person.online || !person.shop || !now.place || blocked, text: now.busy ? "Opening Stripe…" : !person.shop ? "This shop is closed" : person.online ? `Pay ${priced(sum + (post?.amount ?? 0), currency)}` : "Pay when they're online" }),
      person.shop ? h("button", { type: "button", class: "link", "aria-expanded": String(now.seller === true), text: "Seller and returns", onclick: () => { now.seller = !now.seller; redraw(); } }) : null, now.seller && person.shop ? h("div", { class: "told" }, sellerLines(person.shop.details)) : null)];
  }
  async function pay(person) {
    const asked = now, blank = window.open("", "_blank"), before = shop().bought;
    Object.assign(asked, { busy: true, wrong: "" });
    redraw();
    const { url, error } = await ask("shop-buy", { key: person.key, address: asked.place });
    if (url && blank) { blank.opener = null; blank.location.replace(url); } else blank?.close();
    Object.assign(asked, { busy: false, wrong: error ?? "", was: url ? before : undefined });
    if (now === asked) redraw();
  }
  function notice() {
    if (!now || !state()) return;
    if (now.key) now.order = shop().paying[now.key]?.order ?? now.order;
    if (now.key && now.was !== undefined && shop().bought > now.was && !shop().paying[now.key]) Object.assign(now, { paid: true, was: undefined, drawn: "" });
    draw();
  }

  const stock = (product) => { const left = product.options.filter((one) => !one.gone); return left.every((one) => one.room === 0) ? "Sold out" : left.every((one) => one.room === null) ? "Made to order" : `${left.reduce((sum, one) => sum + one.room, 0).toLocaleString()} in stock`; };
  function edit(id) {
    const had = id && mine().products.find((one) => one.id === id), { currency } = mine(), typed = (amount) => (amount === undefined ? "" : amount % 100 ? (amount / 100).toFixed(2) : String(amount / 100));
    const line = (one = {}) => ({ id: one.id, label: one.label ?? "", price: typed(one.amount), made: one.room === null, room: one.room === null || one.room === undefined ? "" : String(one.room) });
    open({
      id, name: had?.name ?? "", text: had?.text ?? "", delivery: had?.delivery ?? "", who: had?.who ?? "anyone", on: had ? had.on || !had.delivery : true, shots: (had?.media ?? []).map((m) => ({ id: m.id, m })), options: had ? had.options.filter((one) => !one.gone).map(line) : [line()], leaving: false, currency,
      body: () => {
        const put = (at, name) => (e) => { at[name] = e.target.value; }, box = (at, name, slot, more) => h("input", { type: "text", "data-at": slot, value: at[name], disabled: now.busy, autocomplete: "off", oninput: put(at, name), ...more }), several = now.options.length > 1;
        const option = (one, i) => h("fieldset", { class: "option", disabled: now.busy },
          several ? h("div", { class: "head" }, h("span", { class: "grow" }, field("Option", box(one, "label", `label ${i}`, { maxLength: 40, required: true, placeholder: "Large" }))), round("trash", "Remove option", () => { now.options.splice(i, 1); redraw(); }, "bare")) : null,
          h("div", { class: "pair" }, field(`Price (${symbolOf(now.currency)})`, box(one, "price", `price ${i}`, { inputMode: "decimal", maxLength: 9, required: true, placeholder: "25.00" })),
            one.made ? null : field("In stock", box(one, "room", `room ${i}`, { inputMode: "numeric", maxLength: 6, required: true, placeholder: "10" }))),
          h("label", { class: "check" }, h("input", { type: "checkbox", checked: one.made, onchange: (e) => { one.made = e.target.checked; redraw(); } }), "Made to order"));
        return [head(id ? "Edit product" : "New product"), h("form", { onsubmit: (e) => { e.preventDefault(); save(); } }, shots(),
          field("Name", box(now, "name", "name", { maxLength: 80, required: true })), field("Description", h("textarea", { "data-at": "text", rows: 3, maxLength: 1000, value: now.text, disabled: now.busy, oninput: put(now, "text") })),
          now.options.map(option), now.options.length < OPTIONS ? btn(several ? "Add another option" : "Add sizes or colours", () => { now.options.push(line()); redraw(); inside.querySelector(`[data-at="label ${several ? now.options.length - 1 : 0}"]`)?.focus(); }) : null,
          field("Delivery time", box(now, "delivery", "delivery", { maxLength: 60, required: true, placeholder: "3 to 5 days" })),
          h("div", { class: "audience" }, h("span", { class: "small soft", text: "Who can buy" }), h("div", { class: "seg", role: "group", "aria-label": "Who can buy" }, Object.entries(WHO).filter(([who]) => who !== "subscribers" || state().canPostToSubscribers || now.who === who).map(([who, label]) => h("button", { type: "button", disabled: now.busy, "aria-pressed": String(now.who === who), text: label, onclick: () => { now.who = who; redraw(); } })))),
          wrong(), h("button", { class: "btn red big", disabled: now.busy, text: now.busy ? "Saving…" : "Save" }),
          !id ? null : now.leaving ? h("div", { class: "acts" }, btn("Delete", async () => { now.busy = true; redraw(); const { ok, error } = await ask("product-delete", { id }); if (ok) return close(); Object.assign(now, { busy: false, wrong: error }); redraw(); }, "red"), btn("Keep", () => { now.leaving = false; redraw(); })) : h("button", { type: "button", class: "link", text: "Delete product", onclick: () => { now.leaving = true; redraw(); } }))];
      },
    }, id ? "Edit product" : "New product");
  }
  function shots() {
    const add = h("label", { class: "one add", title: "Add photos or videos" }, ico("photo"), h("input", { type: "file", multiple: true, disabled: now.busy, accept: kinds.join(","), "aria-label": "Add photos or videos", onchange: async (e) => {
      const files = [...e.target.files].slice(0, SHOTS - now.shots.length), asked = now;
      for (const file of files) {
        const video = file.type.startsWith("video/"), clean = video ? file : await plain(file);
        if (now !== asked) return;
        if (!clean) { now.wrong = "That photo can't be opened"; continue; }
        now.shots.push({ file: clean, video, url: URL.createObjectURL(clean) });
      }
      redraw();
    } }));
    return h("div", { class: "set", role: "group", "aria-label": "Photos and videos" }, now.shots.map((one, i) => h("span", { class: "one" }, one.url ? (one.video ? h("video", { src: `${one.url}#t=0.1`, muted: true, playsInline: true, preload: "metadata" }) : h("img", { src: one.url, alt: `Photo ${i + 1}` })) : mediaOf(undefined, one.m), round("close", "Remove", () => { if (now.busy) return; now.shots.splice(i, 1); if (one.url) URL.revokeObjectURL(one.url); redraw(); }, "small"))), now.shots.length < SHOTS ? add : null);
  }
  async function save() {
    const asked = now, fail = (text) => { Object.assign(asked, { busy: false, wrong: text }); if (now === asked) redraw(); };
    const options = asked.options.map((one) => ({ id: one.id, label: one.label, amount: priceOf(one.price.trim()), room: one.made ? null : /^\d{1,6}$/.test(one.room.trim()) ? Number(one.room) : NaN }));
    if (options.some((one) => one.amount === null)) return fail("Enter a price like 25 or 25.50");
    if (options.some((one) => Number.isNaN(one.room))) return fail("Enter how many are in stock");
    Object.assign(asked, { busy: true, wrong: "" });
    redraw();
    try {
      for (const one of asked.shots) {
        if (one.id) continue;
        const r = await call("media", one.file, tidyKind(one.file));
        if (!r.ok) return fail(r.status === 413 ? "Over the 50MB limit" : (await r.json()).error);
        one.id = (await r.json()).id;
      }
    } catch { return fail("Moonlight didn't answer"); }
    const { ok, error } = await ask("product-save", { id: asked.id, name: asked.name, text: asked.text, delivery: asked.delivery, who: asked.who, on: asked.on, media: asked.shots.map((one) => one.id), options });
    if (!ok) return fail(error);
    if (now === asked) close();
  }

  async function look() {
    if (!mine() || state().phone || Date.now() - looked < 30_000) return;
    looked = Date.now();
    const found = await ask("shop-look", {});
    if (found.offers) { offers = found.offers; ui.offers = JSON.stringify(offers); again(); }
  }
  function bringIn() {
    open({ picked: new Set(), body: () => [head("Add from Stripe"), h("form", { onsubmit: async (e) => { e.preventDefault(); now.busy = true; redraw(); const { ok, error } = await ask("shop-import", { ids: [...now.picked] }); if (!ok) { Object.assign(now, { busy: false, wrong: error }); return redraw(); } offers = offers.filter((one) => !now.picked.has(one.id)); ui.offers = JSON.stringify(offers); close(); again(); } },
      h("div", { class: "lines" }, offers.map((one) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: now.picked.has(one.id), disabled: now.busy, onchange: (e) => { now.picked[e.target.checked ? "add" : "delete"](one.id); redraw(); } }), h("span", { class: "grow any", text: one.name }), h("span", { class: "small soft", text: one.options > 1 ? many(one.options, "option") : priced(one.amount, one.currency) })))),
      wrong(), h("button", { class: "btn red big", disabled: now.busy || !now.picked.size, text: now.busy ? "Adding…" : "Add" }))] }, "Add from Stripe");
  }
  function productRows() {
    const { products, currency } = mine() ?? { products: [] }, pay = state().pay;
    if (!pay) return h("div", { class: "box" }, h("div", {}, h("span", { class: "grow", text: "Add your Stripe key first" }), btn("Settings", () => { go("settings"); document.querySelector("[data-keep=stripe]")?.focus(); }, "red")));
    const row = (product) => h("div", { class: "good" }, product.media[0] ? h("span", { class: "pic" }, mediaOf(undefined, product.media[0])) : h("span", { class: "pic" }, ico("photo", 24)),
      two(product.name, `${from(product, currency)} · ${product.options.every((one) => one.gone) ? "Archived in Stripe" : product.delivery ? stock(product) : "Needs a delivery time"}`), h("input", { type: "checkbox", checked: product.on, "aria-label": `Sell ${product.name}`, title: "For sale", onchange: async (e) => { if (!(await act("product-on", { id: product.id, on: e.target.checked }))) e.target.checked = product.on; } }), round("edit", "Edit", () => edit(product.id), "bare"));
    return [h("div", { class: "acts" }, h("button", { type: "button", class: "btn red", onclick: () => edit() }, ico("plus", 18), "New product"), offers?.length ? btn(`Add from Stripe (${offers.length})`, bringIn) : null),
      products.length ? h("div", { class: "box" }, products.map(row)) : h("p", { class: "small soft", text: "No products yet" })];
  }

  async function readBook(more) {
    const last = more && book.list?.at(-1), mark = book.for, found = await ask("shop-orders", { side: book.side, state: book.state, query: book.query, before: last ? { at: last.at, id: last.id } : null });
    if (mark !== book.for || !found.orders) return;
    Object.assign(book, { list: more ? [...book.list, ...found.orders] : found.orders, more: found.more });
    ui.book = `${mark} ${book.list.length} ${Date.now()}`;
    again();
  }
  function orderRows(side) {
    if (book.side !== side) Object.assign(book, { side, state: "", query: "", list: null, for: "" });
    const mark = JSON.stringify([side, book.state, book.query, shop().moves]);
    if (mark !== book.for) { book.for = mark; readBook(); }
    const some = side === "sold" ? mine()?.sold : shop().bought;
    const row = (order) => h("button", { type: "button", class: "good", onclick: () => go("order", order.id) }, h("span", { class: "grow" }, h("strong", { class: "any", text: order.with }), h("br"), h("span", { class: "small soft any", text: order.items.map((line) => (line.count > 1 ? `${line.count} × ${line.name}` : line.name)).join(", ") })), h("span", { class: "cost small" }, h("span", { text: priced(order.total, order.currency) }), h("span", { class: "soft", text: `${side === "sold" && order.state === "paid" ? "To send" : STANDS[order.state]} · ${dayOf(order.at)}` })), order.unread ? h("i", { class: "fresh", role: "img", "aria-label": "New" }) : null);
    if (!some) return h("p", { class: "small soft", text: "No orders yet" });
    return [seek({ "data-keep": "orders", placeholder: "Search orders", "aria-label": "Search orders", value: book.query, oninput: (e) => { book.query = e.target.value; ui.book = book.query; again(); } }),
      h("div", { class: "seg", role: "group", "aria-label": "Orders" }, Object.entries(STATES).map(([name, label]) => h("button", { type: "button", "aria-pressed": String(book.state === name), text: side === "bought" && name === "paid" ? "Paid" : label, onclick: () => { book.state = name; ui.book = name; again(); } }))),
      book.list?.length ? h("div", { class: "box" }, book.list.map(row)) : h("p", { class: "small soft", text: book.list ? "Nothing matches" : "Loading…" }), book.more ? h("div", { class: "acts" }, btn("Show more", () => readBook(true))) : null];
  }

  async function readPage(id) {
    const mark = page.for, found = await ask("shop-order", { id });
    if (mark !== page.for) return;
    page.order = found.ok === false ? { gone: true } : found;
    ui.order = `${id} ${Date.now()}`;
    again();
  }
  function order() {
    const id = route().key, mark = `${id} ${shop().moves}`;
    if (page.id !== id) Object.assign(page, { id, order: null, for: "", sending: false, leaving: false });
    if (mark !== page.for) { page.for = mark; readPage(id); }
    const one = page.order, top = h("div", { class: "head left" }, round("back", "Back", () => history.back(), "bare"), h("h1", { class: "grow", text: one?.number ? `Order ${one.number}` : "Order", style: "font-size:26px" }));
    if (!one || one.gone) return h("div", { class: "main" }, h("div", { class: "pad" }, top, h("p", { class: "small soft", role: "status", text: one ? "No such order" : "Loading…" })));
    const sold = one.side === "sold", address = one.address && [...PLACE.map(([name]) => one.address[name]), countryName(one.address.country)].filter(Boolean).join("\n"), email = one.address?.email;
    const sheetRow = (label, amount, soft) => h("div", {}, h("span", { class: `grow any ${soft ? "soft" : ""}`, text: label }), h("span", { class: soft ? "soft" : "", text: priced(amount, one.currency) }));
    const happened = { paid: "Paid", sent: "Sent", cancelled: "Cancelled", refunded: "Refunded" };
    return h("div", { class: "main" }, h("div", { class: "pad" }, top,
      h("div", { class: "head" }, h("span", { class: "grow" }, h("strong", { class: "any", text: one.with }), h("br"), h("span", { class: "small soft", text: `${STANDS[one.state]} · ${dayOf(one.at)}` })), !sold ? null : one.key ? round("person", "Open contact", () => go("contacts", one.key)) : email ? h("a", { class: "btn", href: `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Order ${one.number}`)}`, text: "Email" }) : null),
      h("div", { class: "box" }, one.items.map((line) => sheetRow(line.count > 1 ? `${line.count} × ${line.name}` : line.name, line.amount * line.count)), sheetRow(`Delivery${one.delivery?.name && one.delivery.name !== "Delivery" ? `, ${one.delivery.name}` : ""}`, one.delivery?.amount ?? 0, true), sheetRow("Total", one.total)),
      sold ? h("section", { class: "sec" }, h("h2", { class: "soft", text: "Send to" }), h("div", { class: "box" }, address ? h("div", {}, h("span", { class: "grow body", text: email ? `${address}\n${email}` : address }), copyKey(address)) : h("div", {}, h("span", { class: "soft", text: one.waiting ? "Waiting for the buyer's address" : "Deleted" })))) : null,
      one.track ? h("section", { class: "sec" }, h("h2", { class: "soft", text: "Tracking" }), h("div", { class: "box" }, h("div", {}, /^https?:\/\//.test(one.track) ? h("a", { class: "grow any", href: one.track, target: "_blank", rel: "noopener noreferrer", text: one.track }) : h("span", { class: "grow any", text: one.track }), copyKey(one.track)))) : null,
      sold && ["paid", "sent"].includes(one.state) ? sending(one) : null,
      sold && one.state === "cancelled" ? h("div", { class: "acts" }, outside(`https://dashboard.stripe.com/${state().pay?.test ? "test/" : ""}payments`, "Refund in Stripe", "btn red")) : null,
      one.talks ? h("section", { class: "sec" }, h("h2", { class: "soft", text: "Messages" }), h("div", { class: "thread flat", "data-thread": one.id }, one.messages.map((m) => (m.kind === "text" ? h("div", { class: `bub ${m.mine ? "mine" : ""}`, title: when(m.at), text: m.text }) : h("span", { class: "day", text: `${happened[m.kind]} · ${when(m.at)}` }))), one.messages.some((m) => m.mine && !m.told) ? h("span", { class: "held", text: "Waiting for them" }) : null),
        h("form", { class: "composer flat", onsubmit: async (e) => { e.preventDefault(); const box = e.target.elements.text, text = box.value.trim(); if (!text) return; box.value = ""; if (!(await act("order-say", { id: one.id, text }))) box.value = text; } }, h("input", { type: "text", name: "text", "data-keep": `order ${one.id}`, maxLength: 2000, placeholder: "Message", "aria-label": "Message", autocomplete: "off" }), h("button", { class: "round red", "aria-label": "Send" }, ico("send", 20)))) : null));
  }
  function sending(one) {
    const turn = (what, on) => { page[what] = on; ui.order = `${what} ${on} ${Date.now()}`; again(); };
    if (page.leaving) return h("div", { class: "ask" }, h("span", { class: "grow", text: "Cancel this order?" }), btn("Cancel order", async () => { if (await act("order-cancel", { id: one.id })) turn("leaving", false); }, "red"), btn("Keep", () => turn("leaving", false)));
    if (one.state === "sent" && !page.sending) return h("div", { class: "acts" }, btn(one.track ? "Change tracking" : "Add tracking", () => turn("sending", true)));
    return h("form", { class: "sendit", onsubmit: async (e) => { e.preventDefault(); if (await act("order-sent", { id: one.id, track: e.target.track.value })) turn("sending", false); } }, field("Tracking number or link", h("input", { type: "text", name: "track", "data-keep": `track ${one.id}`, maxLength: 200, autocomplete: "off", value: one.track })),
      h("div", { class: "acts" }, h("button", { class: "btn red", text: one.state === "sent" ? "Save" : "Mark as sent" }), one.state === "paid" ? btn("Cancel order", () => turn("leaving", true)) : btn("Cancel", () => turn("sending", false))));
  }

  const getKey = steps({ title: "Get a checkout key", site: "Stripe", page: "https://dashboard.stripe.com/apikeys/create?name=Moonlight%20checkout&permissions%5B%5D=rak_checkout_session_write", label: "Get a key", paste: "Paste key", field: "checkout", list: [["Press ", "Create key"], ["Copy the key"], ["Come back here and paste it"]] });
  const working = async (name, run) => { busy = ui.shopBusy = name; again(); const done = await run(); busy = ui.shopBusy = ""; again(); return done; };
  const sec = (title, ...rows) => h("section", { class: "sec" }, h("h2", { class: "soft", text: title }), h("div", { class: "box" }, rows.flat().filter(Boolean)));
  async function start(e) {
    e.preventDefault();
    const given = e.target.token?.value, asked = now;
    Object.assign(asked, { busy: true, wrong: "" });
    redraw();
    const met = given ? await ask("web-token", { token: given }) : { ok: true }, { ok, error } = met.ok ? await ask("shop-open", { on: true }) : met;
    if (now !== asked) return;
    if (ok) return close();
    Object.assign(asked, { busy: false, wrong: error, renew: asked.renew || error.includes("Cloudflare token") });
    redraw();
  }
  function askOpen() {
    open({ body: () => [head("Open your shop"), h("div", { class: "paying told" }, h("ul", { class: "points" },
      h("li", {}, ico("globe"), h("span", { text: "Anyone can see your trading name, address and contact details" })), h("li", {}, ico("photo"), h("span", { text: "Anyone can see your profile photo and cover" })), h("li", {}, ico("key"), h("span", { text: "Your checkout key is kept in your Cloudflare account" })), h("li", {}, ico("person"), h("span", { text: "Stripe keeps web buyers' names and addresses" }))),
      wrong(), h("form", { onsubmit: start }, now.renew ? token() : null, h("button", { class: "btn red big", disabled: now.busy, text: now.busy ? "Opening…" : "Open shop" })))] }, "Open your shop");
  }
  function picking({ target }) {
    target.dataset.picking = "1";
    const done = () => { if (!target.dataset.picking) return; delete target.dataset.picking; again(); };
    for (const end of ["change", "blur"]) target.addEventListener(end, done, { once: true });
    setTimeout(done, 60_000);
  }
  function status() {
    const m = mine(), missing = m.missing;
    return sec("Shop", h("div", {}, two(m.live ? "Open" : m.on ? "Opening…" : "Closed", m.trouble || (!m.on && missing.length ? `Still to add: ${missing.join(", ")}` : null)), m.on ? btn(busy === "closing" ? "Closing…" : "Close shop", () => busy || working("closing", () => act("shop-open", { on: false }))) : h("button", { type: "button", class: "btn red", disabled: missing.length > 0, onclick: askOpen, text: "Open shop" })),
      m.address ? h("div", {}, h("a", { class: "grow any", href: m.address, target: "_blank", rel: "noopener noreferrer", text: m.address.slice(8) }), copyKey(m.address)) : null,
      m.on ? h("label", {}, two("Sell on the web"), h("input", { type: "checkbox", checked: m.web, onchange: (e) => act("shop-web", { on: e.target.checked }) })) : null,
      m.web ? h("div", {}, h("label", { class: "grow", for: "shop-colour" }, two("Web shop colour")), m.ownColour ? btn("Reset", () => act("shop-colour", { colour: null })) : null, h("input", { type: "color", id: "shop-colour", value: m.colour, onclick: picking, onchange: (e) => act("shop-colour", { colour: e.target.value }) })) : null);
  }
  function details() {
    const held = mine().details;
    return sec("Your details", h("form", { class: "col", onsubmit: (e) => { e.preventDefault(); const form = e.target; act("shop-details", Object.fromEntries(DETAILS.map(([name]) => [name, form.elements[`own-${name}`].value]))); } },
      DETAILS.map(([name, label, most]) => field(label, h(most > 200 ? "textarea" : "input", { ...(most > 200 ? { rows: 3 } : { type: "text" }), name: `own-${name}`, "data-keep": `own-${name}`, maxLength: most, required: true, value: held[name] ?? "" }))), h("div", { class: "acts" }, h("button", { class: "btn red", text: "Save" }))));
  }
  function delivery() {
    const { currency } = mine(), show = () => { ui.rates = JSON.stringify(rates); again(); }, used = () => new Set((rates ?? []).flatMap((rate) => rate.countries));
    if (!currency) return null;
    if (!rates) return sec("Delivery prices", mine().rates.map((rate) => h("div", {}, two(rate.name, listed(rate.countries)), h("span", { text: rate.amount ? priced(rate.amount, currency) : "Free" }))),
      h("div", {}, btn(mine().rates.length ? "Change" : "Add a delivery price", () => { rates = mine().rates.length ? mine().rates.map((rate) => ({ ...rate, countries: [...rate.countries], price: (rate.amount / 100).toFixed(2) })) : [{ name: "", price: "", countries: [] }]; show(); }, mine().rates.length ? "" : "red")));
    const one = (rate, i) => {
      const free = COUNTRIES.filter((code) => !used().has(code)), eu = EUROPE.filter((code) => free.includes(code)), whole = EUROPE.every((code) => rate.countries.includes(code)), rest = rate.countries.length > 60;
      const drop = (codes) => { rate.countries = rate.countries.filter((code) => !codes.includes(code)); show(); }, chip = (label, codes) => h("span", { class: "word" }, label, round("close", `Remove ${label}`, () => drop(codes), "bare small"));
      return h("div", { class: "col rate" }, h("div", { class: "pair" }, field("Name", h("input", { type: "text", maxLength: 40, required: true, "data-keep": `rate-name ${i}`, placeholder: "UK", value: rate.name, oninput: (e) => { rate.name = e.target.value; } })), field(`Price (${symbolOf(currency)})`, h("input", { type: "text", inputMode: "decimal", maxLength: 9, required: true, "data-keep": `rate-price ${i}`, placeholder: "3.50", value: rate.price, oninput: (e) => { rate.price = e.target.value; } })), rates.length > 1 ? round("trash", "Remove delivery price", () => { rates.splice(i, 1); for (const box of document.querySelectorAll("[data-keep^='rate-']")) box.removeAttribute("data-keep"); show(); }, "bare") : null),
        h("div", { class: "words" }, rest ? chip(`${rate.countries.length} countries`, rate.countries) : [whole ? chip("EU", EUROPE) : null, ...byCountry(rate.countries.filter((code) => !(whole && EUROPE.includes(code)))).map((code) => chip(countryName(code), [code]))]),
        free.length ? h("select", { "aria-label": "Add a country", onchange: (e) => { const { value } = e.target; if (!value) return; rate.countries.push(...(value === "eu" ? eu : value === "all" ? free : [value])); show(); } }, h("option", { value: "", text: "Add a country" }), eu.length > 1 ? h("option", { value: "eu", text: "EU countries" }) : null, h("option", { value: "all", text: "Everywhere else" }), byCountry(free).map((code) => h("option", { value: code, text: countryName(code) }))) : null);
    };
    return sec("Delivery prices", h("form", { class: "col", onsubmit: async (e) => { e.preventDefault(); if (await act("shop-rates", { rates: rates.map(({ id, name, price, countries }) => ({ id, name, amount: priceOf(price.trim()), countries })) })) { rates = null; show(); } } }, rates.map(one),
      h("div", { class: "acts" }, h("button", { class: "btn red", text: "Save" }), rates.length < RATES ? btn("Add another", () => { rates.push({ name: "", price: "", countries: [] }); show(); }) : null, btn("Cancel", () => { rates = null; show(); }))));
  }
  function keys() {
    const m = mine(), { pay, web, phone } = state();
    if (phone) return sec("Payments", h("div", {}, h("span", { class: "soft", text: "Set up payments on your computer" })));
    return sec("Payments", pay ? null : h("div", {}, two("Stripe key"), btn("Add", () => { go("settings"); document.querySelector("[data-keep=stripe]")?.focus(); }, "red")), web ? null : h("div", {}, two("Public page"), btn("Turn on", () => { ui.web.adding = true; go("settings"); document.querySelector("[data-keep=cloud]")?.focus(); }, "red")),
      m.hasKey && !ui.rekey ? h("div", {}, two("Checkout key", "Added"), btn("Change", () => { ui.rekey = true; again(); })) : h("form", { class: "col", onsubmit: (e) => { e.preventDefault(); const box = e.target.checkout; working("key", async () => { if (await act("shop-key", { key: box.value })) { box.removeAttribute("data-keep"); document.querySelector("[data-keep=checkout]")?.removeAttribute("data-keep"); ui.rekey = false; } }); } },
        field("Stripe checkout key", h("input", { type: "password", name: "checkout", "data-keep": "checkout", autocomplete: "off", maxLength: 300, required: true, placeholder: "rk_live_…" }), "A second key. Checkout Sessions: write."), h("div", { class: "acts" }, h("button", { class: "btn red", disabled: busy === "key" || !pay, text: busy === "key" ? "Checking…" : "Save key" }), getKey())));
  }
  function records() {
    const m = mine(), phone = state().phone;
    const saved = (name, action, body, label) => working(name, async () => { const { saved: file, error } = await ask(action, body); ui.note = error ?? ""; if (file) ui.savedTo = { ...ui.savedTo, [name]: file }; return !error; });
    return sec("Orders", h("label", {}, two("Delete addresses after", "Days after sending. Stripe keeps its own copy of web orders."), h("input", { type: "number", min: 1, max: 3650, step: 1, required: true, "data-keep": "shop-keep", value: String(m.keep), onchange: (e) => act("shop-keep", { days: e.target.valueAsNumber }) })),
      phone ? null : [m.sold ? h("div", {}, two("Orders for a spreadsheet", ui.savedTo?.csv), btn("Save", () => saved("csv", "shop-csv", {}))) : null,
        m.products.length || m.sold ? h("form", { class: "col", onsubmit: async (e) => { e.preventDefault(); const box = e.target.passphrase; if (await saved("backup", "shop-backup", { passphrase: box.value })) { box.value = ""; again(); } } }, field("Backup passphrase", h("input", { type: "password", name: "passphrase", "data-keep": "shop-pass", autocomplete: "new-password", minLength: 12, maxLength: 200, required: true }), ui.savedTo?.backup ?? (m.backup ? "Your last backup is out of date" : "At least 12 characters")), h("div", { class: "acts" }, h("button", { class: "btn", disabled: busy === "backup", text: busy === "backup" ? "Saving…" : "Save a backup" }))) : null,
        h("div", {}, two("Restore a backup"), btn("Choose", restore))]);
  }
  function restore() {
    open({ file: null, pass: "", body: () => [head("Restore a backup"), h("form", { onsubmit: async (e) => {
      e.preventDefault();
      const asked = now;
      Object.assign(asked, { busy: true, wrong: "" }); redraw();
      let error = "Moonlight didn't answer";
      try { const r = await call("media", asked.file, "application/octet-stream"), sent = await r.json(); error = r.ok ? (await ask("shop-restore", { file: sent.id, passphrase: asked.pass })).error : sent.error; } catch {}
      if (now !== asked) return;
      if (!error) return close();
      Object.assign(asked, { busy: false, wrong: error }); redraw();
    } }, h("label", { class: "btn pick" }, now.file?.name ?? "Choose the backup", h("input", { type: "file", accept: ".moonbackup", disabled: now.busy, onchange: (e) => { now.file = e.target.files[0] ?? null; redraw(); } })),
      field("Passphrase", h("input", { type: "password", "data-at": "pass", autocomplete: "off", maxLength: 200, required: true, disabled: now.busy, value: now.pass, oninput: (e) => { now.pass = e.target.value; } })), wrong(), h("button", { class: "btn red big", disabled: now.busy || !now.file, text: now.busy ? "Restoring…" : "Restore" }))] }, "Restore a backup");
  }

  const sells = () => Boolean(mine()?.on || mine()?.products.length || mine()?.sold);
  function screen() {
    const m = mine(), tabs = [["products", "Products"], ["sold", "Orders", m?.unread], ["bought", "Bought", shop().boughtNew], ["setup", "Settings"]];
    tab ??= m?.unread ? "sold" : shop().boughtNew || (!sells() && shop().bought) ? "bought" : "products";
    if (tab === "products" || tab === "setup") look();
    return h("div", { class: "main" }, h("div", { class: "pad" }, h("div", { class: "head left" }, round("back", "Back", () => go("profile"), "bare narrow"), h("h1", { class: "grow", text: "Shop" }), basketKey()),
      h("div", { class: "seg tabs", role: "group", "aria-label": "Shop" }, tabs.map(([name, label, n]) => h("button", { type: "button", "aria-pressed": String(tab === name), onclick: () => { tab = ui.shopTab = name; again(); } }, label, n ? h("span", { class: "badge", text: String(n) }) : null))),
      m?.backup && tab !== "setup" && !state().phone ? h("div", { class: "ask" }, h("span", { class: "grow", text: "Your orders need backing up" }), btn("Back up", () => { tab = ui.shopTab = "setup"; again(); document.querySelector("[data-keep=shop-pass]")?.focus(); })) : null,
      tab === "products" ? productRows() : tab === "setup" ? (m ? h("div", { class: "cols" }, status(), details(), delivery(), keys(), records()) : productRows()) : orderRows(tab)));
  }
  const news = () => (mine()?.unread ?? 0) + shop().boughtNew;
  return {
    screen, order, card, inFeed, inTheirs, basketKey, notice, news, active: () => sells() || shop().bought > 0, own: () => onSale().map((p) => [p, null]),
    row: () => h("div", {}, two("Shop", mine()?.live ? "Open" : null), btn("Open", () => go("shop"))),
    button: () => h("button", { type: "button", class: "btn", onclick: () => go("shop") }, ico("basket", 18), "Shop", news() ? h("span", { class: "badge", text: String(news()) }) : null),
  };
}
