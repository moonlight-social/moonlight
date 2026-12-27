import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const PAGE = /^https:\/\/(dashboard\.stripe\.com|dash\.cloudflare\.com)(\/[\x21-\x5b\x5d-\x7e]*)?$/, FREE = ["tabs_context_mcp", "tabs_create_mcp", "tabs_close_mcp"], ACTS = ["computer", "find", "read_page", "form_input"];
const no = (why) => { process.stderr.write(why); process.exit(2); };
const plain = (name) => name.replace(/^mcp__claude-in-chrome__/, "");
const isPage = (url) => typeof url === "string" && PAGE.test(url);
const words = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(words) : []);
const steps = (name, input) => (name === "browser_batch" ? input.actions.map((step) => ({ name: plain(step.name), input: step.input })) : [{ name, input }]);

try {
  let said = "";
  for await (const part of process.stdin) said += part;
  const { session_id: session, hook_event_name: event, tool_name: tool, tool_input: input, tool_response: answer } = JSON.parse(said);
  if (typeof session !== "string" || !session) no("Moonlight couldn't check that step.");
  const folder = join(import.meta.dirname, "..", ".claude", "chrome"), file = join(folder, createHash("sha256").update(session).digest("hex"));
  let kept = [];
  try { kept = JSON.parse(readFileSync(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const opened = new Set(kept);
  for (const { name, input: with_ } of steps(plain(tool), input)) {
    if (FREE.includes(name)) continue;
    if (name === "navigate") {
      if (!isPage(with_.url)) no("Moonlight's agent opens only Stripe's and Cloudflare's dashboards in Chrome.");
      if (!Number.isInteger(with_.tabId) || with_.newTab) no("Make a tab with tabs_create_mcp first, and give its tabId.");
      opened.add(with_.tabId);
    } else if (!ACTS.includes(name)) no(`Moonlight's agent doesn't use ${name} in Chrome.`);
    else if (!opened.has(with_.tabId)) no("Moonlight's agent works only in a tab where it opened Stripe or Cloudflare itself.");
  }
  for (const [, id, url] of words(answer).join("\n").matchAll(/tabId (\d+): .*\("([^"]*)"\)/g)) if (!isPage(url)) opened.delete(Number(id));
  if (event === "PostToolUse") { mkdirSync(folder, { recursive: true, mode: 0o700 }); writeFileSync(file, JSON.stringify([...opened]), { mode: 0o600 }); }
} catch { no("Moonlight couldn't check that step."); }
