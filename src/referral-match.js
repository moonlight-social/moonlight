const MOST = 5, SHOWN = 160, COUNTED = 4, WHOLE = 5, SHARED = 6, LEFT = 3, READ_MOST = 10_000;
const IGNORED = new Set(`a about after again all also am an and any anybody anyone are as ask at away back be because been before being best better between both but by can cannot could
did didn do doe doing don done each either else even ever every few find for from get getting give go going good got great ha had happy has hasn have haven having he hear help helped helpful helping her here him his how
i if im in into is isn it its ive just keep kind know known last let like little ll local long look looking lot made make many may maybe me might mine more most much must my myself need needed needing never new next nice no not now
of off ok on once one only or other our out over own people per perhaps person please quite rather re really recommend recommendation recommended right s said same say see seek seeking shall she should so some somebody someone something soon still such sure
t take than thank thanks that the their them then there these they thing this those through to together too try trying two under until up upon us use used using ve very want wanted wanting was way we well went were what when where which while who whom whose why will wish with within without won work working would yet you your yours`.split(/\s+/));

const singular = (word) => {
  if (word.length < 4 || !word.endsWith("s") || /(ss|us|is)$/.test(word)) return word;
  if (word.endsWith("ies")) return word.length > 4 ? `${word.slice(0, -3)}y` : word.slice(0, -1);
  return /(sse|xe|che|she|zze)s$/.test(word) ? word.slice(0, -2) : word.slice(0, -1);
};
export const wordsIn = (text) => [...new Set((text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !IGNORED.has(word)).map(singular).filter((word) => word.length > 1 && !IGNORED.has(word)))];

export function alike(one, other) {
  if (one === other) return true;
  const [short, long] = one.length <= other.length ? [one, other] : [other, one];
  let shared = 0;
  while (shared < short.length && short[shared] === long[shared]) shared++;
  if (shared === short.length) return short.length >= WHOLE && long.length - shared <= LEFT;
  return shared >= SHARED && long.length - shared <= LEFT;
}

const read = new Map();
function wordsOf(line) {
  const had = read.get(line);
  if (had) return had;
  if (read.size >= READ_MOST) read.clear();
  const words = wordsIn(line);
  read.set(line, words);
  return words;
}
const linesOf = (text) => (text ?? "").split(/\n+|(?<=[.!?])\s+/).map((line) => line.trim()).filter(Boolean);
function shortened(line, wanted) {
  if (line.length <= SHOWN) return line;
  const first = [...line.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].find(([word]) => wordsIn(word).some((one) => wanted.some((want) => alike(want, one)))), at = first?.index ?? 0;
  if (at < SHOWN / 2) return `${line.slice(0, SHOWN - 1).trimEnd()}…`;
  const from = line.indexOf(" ", at - SHOWN / 4) + 1, part = line.slice(from, from + SHOWN - 2).trimEnd();
  return `…${part}${from + SHOWN - 2 < line.length ? "…" : ""}`;
}
function matchIn(text, wanted) {
  const found = new Set();
  let best = "", most = 0;
  for (const line of linesOf(text)) {
    const words = wordsOf(line), here = wanted.filter((want) => words.some((word) => alike(want, word)));
    here.forEach((want) => found.add(want));
    if (here.length > most) { most = here.length; best = line; }
  }
  return { found, line: shortened(best, wanted) };
}

const matches = new WeakMap();
function matchOf(wanted, { key, note, title, about }, had) {
  const before = had?.get(key);
  if (before && before.about === about && before.note === note && before.title === title) return before;
  return { note, title, about, inNote: matchIn(note, wanted), inPage: matchIn(`${title ?? ""}\n${about ?? ""}`, wanted) };
}
export function suggest({ text, people, request }) {
  const wanted = wordsIn(text), had = matches.get(request), now = new Map(people.map((person) => [person.key, matchOf(wanted, person, had)]));
  if (request) matches.set(request, now);
  return people.map((person) => {
    const { inNote: note, inPage: page } = now.get(person.key);
    const words = new Set([...note.found, ...page.found]).size, past = (Math.min(person.helpful ?? 0, COUNTED) - Math.min(person.declined ?? 0, COUNTED)) / 2;
    return { key: person.key, name: person.name ?? "", says: page.line, note: note.line, words, score: words + past };
  }).filter((one) => one.words).sort((a, b) => Number(Boolean(b.note)) - Number(Boolean(a.note)) || b.score - a.score || a.name.localeCompare(b.name)).slice(0, MOST).map(({ key, says, note }) => ({ key, says, note }));
}
