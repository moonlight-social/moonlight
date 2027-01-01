const DRAWINGS = {
  feed: "h M2.8 11.8 Q8 8.6 12 3.2 | h M21.2 11.8 Q16 8.6 12 3.2 | M5.2 10.4 Q5.6 15 5.2 20 | M18.8 10.4 Q18.4 15 18.8 20 | s M4.6 20 Q12 21 19.4 20 | * 12 14.4 3.2",
  messages: "c M8.2 18.6 C1.6 15.6 1.8 4.6 12 4.2 C22.4 3.8 23.4 17.6 12.6 18.9 | h M8.2 18.6 Q7 20.8 3.8 21.4 | M12.6 18.9 Q8.4 20.8 3.8 21.4 | * 12 11.4 3",
  find: "o 10.2 10.6 7.2 | h M21.2 21.4 Q18.4 18 15.6 15.8 | * 10.2 10.6 3",
  back: "h M7.6 12 Q10.6 8.8 15.4 4.4 | h M7.6 12 Q10.6 15.2 15.4 19.6", next: "h M16.4 12 Q13.4 8.8 8.6 4.4 | h M16.4 12 Q13.4 15.2 8.6 19.6",
  shrink: "h M12 16 Q8.8 13 4.6 8.4 | h M12 16 Q15.2 13 19.4 8.4", open: "h M12 8 Q8.8 11 4.6 15.6 | h M12 8 Q15.2 11 19.4 15.6",
  send: "h M21.4 2.8 Q12 7.4 2.8 10.8 | M2.8 10.8 Q6.6 11.8 10 14 | M10 14 Q12.2 17.2 13.4 21.2 | h M21.4 2.8 Q17.4 12.6 13.4 21.2 | M21.4 2.8 Q15 8 10 14",
  plus: "s M12 3.8 Q12.5 12 12 20.2 | s M3.8 12 Q12 11.5 20.2 12", more: "+ 4.6 12 2.9 | + 12 12 2.9 | + 19.4 12 2.9",
  close: "s M5.4 5.4 Q12.6 11.4 18.6 18.6 | s M18.6 5.4 Q11.4 11.4 5.4 18.6", ticks: "h M6.4 18.4 Q9.8 11.8 15.8 5.6 | h M6.4 18.4 Q4.8 15.2 2 13.2 | h M12.6 18.4 Q16 11.8 22 5.6 | M12.6 18.4 Q11.9 17 11 15.8", clock: "o 12 12 9 | h M12 12.4 Q12.4 9.4 12 6.6 | h M12 12.4 Q14 13.2 16.2 14.8", tick: "h M9.4 18.8 Q13 11.4 20.4 4.8 | h M9.4 18.8 Q7.6 15 3.8 12.6",
  photo: "s M2.8 5 Q12 4.2 21.2 5 | M20.8 5 Q20.4 12 20.8 19.2 | s M2.8 19.2 Q12 20 21.2 19.2 | M3.2 19.2 Q3.6 12 3.2 5 | s M4.4 17.4 Q8.6 8.6 12.4 15.6 | s M11.4 14.6 Q15.4 10.4 19.6 17 | * 15.8 8.8 2.4",
  camera: "M3.4 8.4 Q3.8 14 3.4 19.4 | s M2.8 19.4 Q12 20.2 21.2 19.4 | M20.6 8.4 Q20.2 14 20.6 19.4 | M2.8 8.4 Q6.6 8.8 7.6 6.6 Q8.4 4.4 12 4.4 Q15.6 4.4 16.4 6.6 Q17.4 8.8 21.2 8.4 | o 12 13.4 4 | * 12 13.4 1.9",
  group: "o 9 8.6 3.7 | s M2.4 20 C2.8 12.2 15.2 12.2 15.6 20 | o 17.4 10 2.7 | s M16.4 14.8 C19.8 14.4 21.8 16.6 21.8 19.6 | * 19.8 4 2.4",
  handshake: "o 5.6 8 2.9 | o 18.4 8 2.9 | s M1.8 18.6 C2.2 11.6 9 11.6 9.4 18.6 | s M14.6 18.6 C15 11.6 21.8 11.6 22.2 18.6 | s M9.6 8 Q12 6.8 14.4 8 | * 12 3.4 2.6",
  person: "o 11 8.4 4.5 | s M3 20.8 C3.4 11.6 18.6 11.6 19 20.8 | * 19 4.8 2.8",
  smile: "o 12 12 9 | s M7.4 13.8 Q12 19.4 16.6 13.8 | + 9 9.4 1.9 | + 15 9.4 1.9",
  dice: "s M4 4.4 Q12 3.6 20 4.4 | M19.8 4 Q19.2 12 19.8 20 | s M4 19.6 Q12 20.4 20 19.6 | M4.2 20 Q4.8 12 4.2 4 | * 8.2 8.2 2.1 | * 12 12 2.1 | * 15.8 15.8 2.1",
  call: "h M5.6 3.4 C3.2 11 13 20.8 20.6 18.4 | M9.6 8.4 Q11 12.4 15.6 14.6 | s M5.2 3.6 Q7 2.6 8.4 3.2 | M8.4 3.2 Q9.8 5.4 10.2 7.4 | M10.2 7.4 Q9.8 8.6 8.4 9.6 | M14.4 15.6 Q15.4 14 16.6 13.8 | M16.6 13.8 Q18.8 14.4 20.8 15.6 | s M20.8 15.6 Q21.6 17 20.4 18.8",
  mic: "c M14.8 11 C14.4 15.4 9.4 15.2 9.2 11 L9.2 6.4 C9.4 2 14.6 2 14.8 6.4 L14.8 10.4 | s M4.8 11 C5.2 20.4 18.8 20.4 19.2 11 | M12 18 Q12.4 20 12 22",
  micoff: "c M14.8 11 C14.4 15.4 9.4 15.2 9.2 11 L9.2 6.4 C9.4 2 14.6 2 14.8 6.4 L14.8 10.4 | s M4.8 11 C5.2 20.4 18.8 20.4 19.2 11 | M12 18 Q12.4 20 12 22 | s M3.4 3.4 Q12.4 11.6 20.6 20.6",
  video: "s M2.6 6.2 Q9 5.4 15.6 6.2 | M15.2 5.8 Q14.8 12 15.2 18.2 | s M2.6 17.8 Q9 18.6 15.6 17.8 | M3 18.2 Q3.4 12 3 5.8 | h M21.4 6.6 Q18.6 9 15.4 10.4 | M21.4 6.6 Q20.8 12 21.4 17.4 | h M21.4 17.4 Q18.6 15 15.4 13.6",
  videooff: "s M2.6 6.2 Q9 5.4 15.6 6.2 | M15.2 5.8 Q14.8 12 15.2 18.2 | s M2.6 17.8 Q9 18.6 15.6 17.8 | M3 18.2 Q3.4 12 3 5.8 | h M21.4 6.6 Q18.6 9 15.4 10.4 | M21.4 6.6 Q20.8 12 21.4 17.4 | h M21.4 17.4 Q18.6 15 15.4 13.6 | s M2.8 2.8 Q12.4 11.6 21.2 21.2",
  copy: "s M8.6 9 Q14.5 8.4 20.4 9 | M20 8.6 Q19.6 14.5 20 20.4 | s M8.6 20 Q14.5 20.6 20.4 20 | M9 20.4 Q9.4 14.5 9 8.6 | h M4.4 3.8 Q4.8 10 4.4 15.8 | h M3.8 4.4 Q10 4.8 15.6 4.4",
  edit: "h M3.6 20.4 Q4.4 17.6 5.8 15 | M5.8 15 Q10.6 9 16.2 4 | s M16.2 4 Q18.8 4.8 20 7.8 | M9 18.2 Q15 13.4 20 7.8 | h M3.6 20.4 Q6.6 19.8 9 18.2 | s M13.4 6.8 Q16 7.6 17.2 10.6",
  play: "h M20.6 12 Q13.8 8.6 7.2 4 | h M20.6 12 Q13.8 15.4 7.2 20 | s M7.4 3.8 Q8 12 7.4 20.2", pause: "M8.4 4.4 Q8.9 12 8.4 19.6 | M15.6 4.4 Q16.1 12 15.6 19.6",
  clip: "c M20.4 11.2 L12 19.6 C8.8 22.6 2.4 17.6 5.4 13 L14 4.4 C17 1.8 21.4 5.8 18.6 9 L10.2 17.2 C8.4 18.8 6 16.6 7.6 14.8 L15 7.4",
  file: "M5.8 2.8 Q6.2 12 5.8 21.2 | s M5.4 21 Q12 21.6 18.6 21 | M18.2 7.6 Q17.8 14 18.2 21.2 | h M18.2 7.6 Q15.8 5.6 13.6 2.8 | s M5.4 3 Q9.6 2.6 13.8 3 | s M13.6 3 Q13 7.6 18.2 7.6",
  down: "M12 3 Q12.5 9 12 16 | h M12 16.4 Q9.4 14.2 6.2 10.2 | h M12 16.4 Q14.6 14.2 17.8 10.2 | s M4 20.4 Q12 21.4 20 20.4",
  reply: "h M3.4 12 Q6.6 9.2 9.8 5.6 | h M3.4 12 Q6.6 14.8 9.8 18.4 | M3.8 12 C13.6 10.8 19.6 12.4 20.6 19.4",
  basket: "s M3 10 Q12 9 21 10 | M4.4 10 Q5 15.4 6.8 20.4 | s M6.4 20.2 Q12 21.2 17.6 20.2 | M19.6 10 Q19 15.4 17.2 20.4 | h M7.4 9.8 Q8.6 6.4 11 3.2 | h M16.6 9.8 Q15.4 6.4 13 3.2 | * 12 15 3",
  eye: "s M2.4 12.2 Q12 1.8 21.6 12.2 | s M2.4 12.2 Q12 22.4 21.6 12.2 | * 12 12.1 3.6", hide: "s M2.4 12.2 Q12 1.8 21.6 12.2 | s M2.4 12.2 Q12 22.4 21.6 12.2 | * 12 12.1 3.6 | s M4.2 3.4 Q12.6 11.6 20 20.8",
  minus: "s M3.8 12 Q12 11.5 20.2 12",
  trash: "s M3.8 7 Q12 6 20.2 7 | s M9 6.4 Q9 3.4 12 3.4 Q15 3.4 15 6.4 | M6.2 7.4 Q6.6 14 7.6 20.8 | s M7.2 20.6 Q12 21.4 16.8 20.6 | M17.8 7.4 Q17.4 14 16.4 20.8 | M10.4 10.8 L10.7 17 | M13.6 10.8 L13.3 17",
  share: "M5.4 7.2 C15.6 5.8 19.4 7 19.4 12.6 | h M5.4 7.2 Q7.8 5.6 9.6 2.8 | h M5.4 7.2 Q7.8 8.8 9.6 11.4 | M18.6 16.8 C8.4 18.2 4.6 17 4.6 11.4 | h M18.6 16.8 Q16.2 15.2 14.4 12.6 | h M18.6 16.8 Q16.2 18.4 14.4 21.2",
  block: "o 12 12 9 | s M5.6 5.8 Q12.6 11.4 18.4 18.2",
  once: "s M8 3.8 C15 .6 21.8 6.6 20.8 13.6 | s M19.4 17 C15.4 22.6 7.6 22 4.6 17 | s M3.2 13.6 C2.6 9.8 3.6 7.4 5.4 5.6 | M9.8 9.6 Q11.8 9 12.6 7.2 | M12.6 7.2 Q12.9 12 12.6 16.6",
  timer: "o 12 13.2 8.2 | h M12 13.6 Q12.4 11 12 8.2 | h M12 13.6 Q13.6 14.4 15.4 16 | s M8.6 2.6 Q12 2 15.4 2.6",
  at: "o 12 12 4 | c M16 8 L16 13 C16.4 17 21.2 16.4 21 11.6 C20.6 5.6 16.6 3 12 3 C6.6 3 3 7 3 12 C3 19.4 11.4 23.2 17.6 19",
  topic: "s M3.6 4 Q7.6 3.6 11.4 4 | M11.4 4 Q16.4 8 20.8 13 | h M20.8 13 Q17.4 17.6 13 20.8 | M13 20.8 Q8 16.4 4 11.6 | M4 11.6 Q4.4 7.6 4 3.6 | * 8.4 8.4 2.4",
  key: "o 8 15.6 4.9 | h M11.4 12.4 Q15.6 8.8 20.6 3.4 | M16.4 7.6 Q18.4 9 19.6 11",
  globe: "o 12 12 9 | s M3.2 12 Q12 13.6 20.8 12 | s M12 3 C6.4 8 6.4 16 12 21 | s M12 3 C17.6 8 17.6 16 12 21",
  alert: "h M12 2.8 Q8.4 12 2.8 20.2 | h M12 2.8 Q15.6 12 21.2 20.2 | s M2.6 20.2 Q12 21.4 21.4 20.2 | M12 8.8 Q12.4 12 12 14.4 | * 12 17.2 1.9",
  lock: "s M4.4 11 Q12 10.2 19.6 11 | M19.2 10.8 Q18.8 16 19.2 21 | s M4.4 20.8 Q12 21.6 19.6 20.8 | M4.8 21 Q5.2 16 4.8 10.8 | s M7.8 10.6 C7.2 1.6 16.8 1.6 16.2 10.6 | * 12 15.8 2.7",
  heart: "f M12 20.6C5.2 15 3 12.2 3.2 8.6C3.6 3.8 9.8 2.8 12 7.6C13.6 3 20.4 3.4 20.8 8.4C21 12 18.8 15 12 20.6z",
  tip: "o 12 12 9 | f M12 16.8C8.6 14 7.4 12.6 7.5 10.8C7.8 8.4 10.8 8 12 10.3C12.9 8 16.2 8.2 16.5 10.7C16.6 12.6 15.4 14 12 16.8z",
  gear: "o 12 12 5.4 | * 12 12 2.6 | h M12 5.4 L12 2 | h M12 18.6 L12 22 | h M5.4 12 L2 12 | h M18.6 12 L22 12 | h M7.3 7.3 L4.8 4.8 | h M16.7 16.7 L19.2 19.2 | h M7.3 16.7 L4.8 19.2 | h M16.7 7.3 L19.2 4.8",
  "moon-open": "f M12 2.8C17.4 2.8 21.2 6.8 21.2 12C21.2 17.2 17.2 21.2 12 21.2C6.8 21.2 2.8 17.2 2.8 12C2.8 6.8 6.8 2.8 12 2.8z",
  "moon-met": "o 12 12 9 | f M12.2 3.2C17.4 3.4 20.8 7.2 20.8 12C20.8 16.8 17.4 20.6 12.2 20.8C13 15 13 9 12.2 3.2z",
  "moon-hidden": "o 12 12 9",
};
export const NAMES = Object.keys(DRAWINGS);

const SVG = "http://www.w3.org/2000/svg", DRAW = 460, LAST = 640, ready = new Map();
const still = matchMedia("(prefers-reduced-motion: reduce)");
const press = { even: (t) => .5 + .5 * Math.min(1, t * 6) * (1 - .55 * t * t), h: (t) => .3 + .7 * Math.min(1, .55 + t * 5) * (1 - t ** 1.4), s: (t) => .3 + .7 * Math.sin(Math.PI * t) ** .7, c: (t) => .34 + .66 * Math.sin(Math.PI * t) ** .8 };
const element = (tag, props) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); return e; };
const at = (n) => Number(n.toFixed(2));
const star = (x, y, r) => { const n = r * .1; return `M${x} ${y - r}Q${x + n} ${y - n} ${x + r} ${y}Q${x + n} ${y + n} ${x} ${y + r}Q${x - n} ${y + n} ${x - r} ${y}Q${x - n} ${y - n} ${x} ${y - r}z`; };

function crescent(cx, cy, r) {
  const from = -.95, turn = Math.PI * 1.9, steps = 5, part = turn / steps, reach = 4 / 3 * Math.tan(part / 4) * r;
  let line = `M${at(cx + r * Math.cos(from))} ${at(cy + r * Math.sin(from))}`;
  for (let i = 0; i < steps; i++) {
    const a = from - i * part, b = a - part;
    line += `C${at(cx + r * Math.cos(a) + reach * Math.sin(a))} ${at(cy + r * Math.sin(a) - reach * Math.cos(a))} ${at(cx + r * Math.cos(b) - reach * Math.sin(b))} ${at(cy + r * Math.sin(b) + reach * Math.cos(b))} ${at(cx + r * Math.cos(b))} ${at(cy + r * Math.sin(b))}`;
  }
  return line;
}

function brushed(line, how, thick) {
  const path = element("path", { d: line }), long = path.getTotalLength(), steps = Math.max(6, Math.ceil(long / 1.4)), left = [], right = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, here = path.getPointAtLength(t * long), a = path.getPointAtLength(Math.max(0, t * long - .3)), b = path.getPointAtLength(Math.min(long, t * long + .3));
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, half = press[how](t) * thick / 2;
    left.push([here.x - dy / d * half, here.y + dx / d * half]);
    right.push([here.x + dy / d * half, here.y - dx / d * half]);
  }
  const ring = [...left, ...right.reverse()].map(([x, y]) => [at(x), at(y)]), mid = ([x, y], [z, w]) => `${at((x + z) / 2)} ${at((y + w) / 2)}`;
  return `M${mid(ring.at(-1), ring[0])}${ring.map((p, i) => `Q${p[0]} ${p[1]} ${mid(p, ring[(i + 1) % ring.length])}`).join("")}z`;
}

function strokesOf(name) {
  if (ready.has(name)) return ready.get(name);
  const strokes = DRAWINGS[name].split(" | ").map((said) => {
    const [kind, ...rest] = said.split(" "), numbers = rest.map(Number);
    if (kind === "*") return { star: true, shape: star(...numbers) };
    if (kind === "+") return { shape: star(...numbers) };
    if (kind === "f") return { shape: rest.join(" ") };
    if (kind === "o") { const line = crescent(...numbers), thick = 1.7 + numbers[2] * .13; return { line, thick, shape: brushed(line, "c", thick) }; }
    const how = kind in press ? kind : "even", line = how === "even" ? said : rest.join(" "), thick = how === "c" ? 2.5 : 2.4;
    return { line, thick, shape: brushed(line, how, thick) };
  });
  ready.set(name, strokes);
  const symbol = element("symbol", { id: `ico-${name}`, viewBox: "0 0 24 24" });
  symbol.innerHTML = strokes.map((x) => `<path${x.star ? ' fill="var(--star,#d81f4a)"' : ""} d="${x.shape}"/>`).join("");
  sheet().append(symbol);
  return strokes;
}
let held;
function sheet() {
  if (!held) { held = element("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position:absolute" }); document.body.append(held); }
  return held;
}

export function ico(name, size = 22) {
  strokesOf(name);
  const e = document.createElement("span");
  e.className = "ico";
  e.dataset.drawing = name;
  e.setAttribute("aria-hidden", "true");
  e.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor"><use href="#ico-${name}"/></svg>`;
  return e;
}
export const moon = (kind, size) => ico(`moon-${kind}`, size);

let last = null, count = 0;
function draw(icon, gone, pace = 1) {
  if (icon.dataset.wet || gone > DRAW) return;
  icon.dataset.wet = "1";
  const svg = icon.firstElementChild, rest = svg.innerHTML, strokes = strokesOf(icon.dataset.drawing), each = DRAW * pace / (strokes.length + 1);
  svg.innerHTML = strokes.map((x, i) => {
    const begin = `animation-delay:${Math.round(i * each - gone)}ms;animation-duration:${Math.round(each * 2)}ms`;
    if (!x.line) return `<path class="lit" style="${begin}"${x.star ? ' fill="var(--star,#d81f4a)"' : ""} d="${x.shape}"/>`;
    const id = `wet-${++count}`;
    return `<mask id="${id}" maskUnits="userSpaceOnUse" x="-2" y="-2" width="28" height="28"><path class="wet" style="${begin}" pathLength="1" fill="none" stroke="#fff" stroke-width="${x.thick + 1.6}" d="${x.line}"/></mask><path mask="url(#${id})" d="${x.shape}"/>`;
  }).join("");
  setTimeout(() => { svg.innerHTML = rest; delete icon.dataset.wet; }, LAST * pace - gone);
}
export const paint = (icon, pace) => { if (!still.matches) draw(icon, 0, pace); };
function spark({ x, y, size, pale }) {
  const e = document.createElement("span");
  e.className = "spark";
  e.setAttribute("aria-hidden", "true");
  e.style.cssText = `left:${x + size * .42}px;top:${y - size * .42}px;--big:${Math.max(14, size * .8)}px${pale ? ";color:#fff" : ""}`;
  e.innerHTML = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="${star(12, 12, 12)}"/></svg>`;
  ([...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body).append(e);
  setTimeout(() => e.remove(), LAST);
}

export function redraw() {
  const gone = last ? performance.now() - last.at : Infinity;
  if (gone > DRAW) return;
  const icon = document.elementFromPoint(last.x, last.y)?.closest(".ico[data-drawing]");
  if (icon) draw(icon, gone);
}
addEventListener("click", (e) => {
  if (still.matches || !(e.target instanceof Element)) return;
  const pressed = e.target.closest("button,a,label,summary"), icons = pressed ? [...pressed.querySelectorAll(".ico[data-drawing]")] : [];
  if (!icons.length || pressed.matches(".hunt")) return;
  const box = icons[0].getBoundingClientRect();
  last = { at: performance.now(), x: box.x + box.width / 2, y: box.y + box.height / 2, size: box.width, pale: pressed.matches(".red") };
  spark(last);
  requestAnimationFrame(redraw);
}, true);
