import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { nodeNow } from "./ai.js";

const MADE = join(import.meta.dirname, "agent"), AGENT = "moonlight", DOCS = "WebFetch(domain:developers.cloudflare.com)";
const held = (path) => { if (!existsSync(path)) return {}; const value = JSON.parse(readFileSync(path, "utf8")); if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`${path} doesn't hold an object`); return value; };
const put = (path, text) => { if (existsSync(path) && readFileSync(path, "utf8") === text) return; mkdirSync(dirname(path), { recursive: true }); writeFileSync(`${path}.new`, text); renameSync(`${path}.new`, path); };
const putJson = (path, value) => put(path, `${JSON.stringify(value, null, 2)}\n`);
const withAll = (list, ...more) => [...new Set([...(Array.isArray(list) ? list : []), ...more])];
export const rulePath = (path) => `//${path.replaceAll("\\", "/").replace(/^([a-z]):/i, (_, drive) => drive.toLowerCase()).replace(/^\/+/, "").replace(/[[\]*?!]/g, "\\$&")}`;

export function guardLine(node, script, platform = process.platform) {
  if (platform !== "win32") return { shell: "bash", command: `${[node, script].map((word) => `'${word.replaceAll("'", "'\\''")}'`).join(" ")} || exit 2` };
  return { shell: "powershell", command: `[Console]::InputEncoding = $OutputEncoding = New-Object System.Text.UTF8Encoding $false; [Console]::In.ReadToEnd() | & ${[node, script].map((word) => `'${word.replaceAll("'", "''")}'`).join(" ")}; if ($LASTEXITCODE -ne 0) { exit 2 }` };
}

export function makeAgentFolder({ root, folder, account = folder }) {
  const own = join(root, ".claude"), servers = join(root, ".mcp.json"), settings = join(own, "settings.json"), list = join(own, "moonlight.json"), data = resolve(folder), served = resolve(account);
  const joined = held(servers), kept = held(settings), before = held(list), serves = joined.mcpServers?.[AGENT]?.args?.[1];
  const allow = kept.permissions?.allow, shut = [...new Set([data, realpathSync(data)])].flatMap((path) => [`Read(${rulePath(path)}/**)`, `Edit(${rulePath(path)}/**)`]);
  const deny = withAll(kept.permissions?.deny, ...shut);
  if (serves && resolve(serves) !== served && existsSync(serves) && (resolve(serves) !== data || existsSync(join(data, "data.json")))) { putJson(settings, { ...kept, permissions: { ...kept.permissions, deny } }); return false; }

  const sources = [join(MADE, "skills"), join(MADE, "cloudflare", "skills")].flatMap((from) => readdirSync(from).map((name) => ({ name, from: join(from, name) })));
  const mine = Array.isArray(before.skills) ? before.skills.filter((name) => /^[a-z0-9-]+$/.test(name)) : [], placed = [];
  for (const name of mine) rmSync(join(own, "skills", name), { recursive: true, force: true });
  for (const { name, from } of sources) {
    const to = join(own, "skills", name);
    if (existsSync(to)) continue;
    cpSync(from, to, { recursive: true });
    placed.push(name);
  }
  putJson(list, { skills: placed });
  const guard = guardLine(nodeNow(), join(root, "src", "chrome-guard.mjs"));
  put(join(own, "agents", `${AGENT}.md`), readFileSync(join(MADE, "moonlight.md"), "utf8").replaceAll("shell: SHELL", () => `shell: ${guard.shell}`).replaceAll("command: GUARD", () => `command: ${JSON.stringify(guard.command)}`));
  put(join(own, "CLAUDE.md"), readFileSync(join(MADE, "CLAUDE.md"), "utf8"));
  putJson(settings, {
    ...kept, agent: kept.agent ?? AGENT, enabledMcpjsonServers: withAll(kept.enabledMcpjsonServers, AGENT),
    permissions: { ...kept.permissions, allow: withAll(allow, `mcp__${AGENT}__*`, DOCS), deny },
  });
  putJson(servers, { ...joined, mcpServers: { ...joined.mcpServers, [AGENT]: { command: nodeNow(), args: [join(root, "src", "ai-mcp.mjs"), served] } } });
  return true;
}
