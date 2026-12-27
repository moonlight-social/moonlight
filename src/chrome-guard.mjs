import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const PAGE = /^https:\/\/(dashboard\.stripe\.com|dash\.cloudflare\.com)(\/[\x21-\x5b\x5d-\x7e]*)?$/, FREE = ["tabs_context_mcp", "tabs_create_mcp", "tabs_close_mcp"], ACTS = ["computer", "find", "read_page", "form_input"];
const no = (why) => { process.stderr.write(why); process.exit(2); };
const plain = (name) => name.replace(/^mcp__claude-in-chrome__/, "");
const isPage = (url) => typeof url === "string" && PAGE.test(url);
const words = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(words) : []);
const listed = (texts) => {
  const seen = new Map(), add = (id, url) => seen.set(id, [...(seen.get(id) ?? []), url]);
  for (const text of texts) {
    let told = null;
    try { told = JSON.parse(text); } catch {}
    if (Array.isArray(told?.availableTabs)) for (const { tabId, url } of told.availableTabs) add(tabId, url);
    else for (const part of text.split(/tabId (?=\d+: )/).slice(1)) add(Number.parseInt(part, 10), /^[^]*\("([^"]*)"\)/.exec(part)?.[1]);
  }
  return seen;
};
const steps = (name, input) => (name === "browser_batch" ? input.actions.map((step) => ({ name: plain(step.name), input: step.input })) : [{ name, input }]);

try {
  let said = "";
  for await (const part of process.stdin) said += part;
  const { session_id: session, hook_event_name: event, tool_name: tool, tool_input: input, tool_response: answer } = JSON.parse(said);
  if (typeof session !== "string" || !session) no("Moonlight couldn't check that step.");
  const folder = join(import.meta.dirname, "..", ".claude", "chrome"), file = join(folder, createHash("sha256").update(session).digest("hex"));
  let kept = { made: [], here: [] };
  try { kept = JSON.parse(readFileSync(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const made = new Set(kept.made), here = new Set(kept.here);
  for (const { name, input: with_ } of steps(plain(tool), input)) {
    if (FREE.includes(name)) continue;
    if (name === "navigate") {
      if (!isPage(with_.url)) no("Moonlight's agent opens only Stripe's and Cloudflare's dashboards in Chrome.");
      if (!Number.isInteger(with_.tabId) || with_.newTab) no("Make a tab with tabs_create_mcp first, and give its tabId.");
      for (const tabs of [made, here]) tabs.add(with_.tabId);
    } else if (!ACTS.includes(name)) no(`Moonlight's agent doesn't use ${name} in Chrome.`);
    else if (event !== "PostToolUse" && !here.has(with_.tabId)) no("Moonlight's agent works only in a tab where it opened Stripe or Cloudflare itself. Call tabs_context_mcp to see where each tab is, or open the page again.");
  }
  if (event === "PostToolUse") {
    const seen = listed(words(answer));
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    writeFileSync(file, JSON.stringify({ made: [...made], here: [...made].filter((id) => seen.get(id)?.every(isPage)) }), { mode: 0o600 });
  }
} catch { no("Moonlight couldn't check that step."); }
