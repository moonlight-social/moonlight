import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const hasClaude = spawnSync("claude", ["--version"], { stdio: "ignore", shell: process.platform === "win32" }).status === 0;

export async function standIn(t, turns) {
  const heard = [];
  let next = 0;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    if (!req.url.startsWith("/v1/messages") || req.url.includes("count_tokens")) return res.writeHead(req.url.includes("count_tokens") ? 200 : 404, { "content-type": "application/json" }).end(JSON.stringify({ input_tokens: 10 }));
    const asked = JSON.parse(body), main = asked.tools?.length > 0;
    if (main) heard.push(asked);
    const turn = main ? turns[Math.min(next++, turns.length - 1)] : { say: "ok" };
    const block = turn.use ? { type: "tool_use", id: `toolu_${next}`, name: turn.use, input: {} } : { type: "text", text: "" };
    const delta = turn.use ? { type: "input_json_delta", partial_json: JSON.stringify(turn.with ?? {}) } : { type: "text_delta", text: turn.say };
    const message = { id: `msg_${next}`, type: "message", role: "assistant", model: asked.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } };
    if (!asked.stream) return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ...message, content: [turn.use ? { ...block, input: turn.with ?? {} } : { type: "text", text: turn.say }], stop_reason: turn.use ? "tool_use" : "end_turn" }));
    res.writeHead(200, { "content-type": "text/event-stream" });
    for (const event of [{ type: "message_start", message }, { type: "content_block_start", index: 0, content_block: block }, { type: "content_block_delta", index: 0, delta }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: turn.use ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } }, { type: "message_stop" }]) res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    res.end();
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { heard, url: `http://127.0.0.1:${server.address().port}` };
}

export async function openInClaude({ root, home, url, say }) {
  const config = join(home, "claude");
  mkdirSync(config, { recursive: true });
  if (!existsSync(join(config, ".claude.json"))) writeFileSync(join(config, ".claude.json"), JSON.stringify({ hasCompletedOnboarding: true, projects: { [realpathSync(root)]: { hasTrustDialogAccepted: true } } }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CLAUDE|ANTHROPIC)/.test(name)));
  const child = spawn("claude", ["-p", say, "--output-format", "stream-json", "--verbose"], { cwd: root, shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"], env: { ...env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: config, ANTHROPIC_BASE_URL: url, ANTHROPIC_API_KEY: "made-up", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" } });
  let out = "", wrong = "";
  child.stdout.on("data", (part) => { out += part; });
  child.stderr.on("data", (part) => { wrong += part; });
  const code = await new Promise((done) => child.once("exit", done));
  return { code, wrong, lines: out.split("\n").filter(Boolean).map((line) => JSON.parse(line)) };
}
