import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { step } from "./help.mjs";

export async function aiApp(t, folder) {
  const child = spawn(process.execPath, [join(import.meta.dirname, "../src/ai-mcp.mjs"), folder], { stdio: ["pipe", "pipe", "inherit"] }), waiting = new Map();
  let ids = 0, heard = "";
  t.after(() => child.kill());
  createInterface({ input: child.stdout }).on("line", (line) => { heard += line; const answer = JSON.parse(line); waiting.get(answer.id)?.(answer); waiting.delete(answer.id); });
  const ask = (method, params) => new Promise((done) => { const id = ++ids; waiting.set(id, done); child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`); });
  const hello = await ask("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "made-up app", version: "1" } });
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  const raw = async (name, args = {}) => {
    const { result } = await ask("tools/call", { name, arguments: args });
    step(`${name} ${JSON.stringify(args)} -> ${result.isError ? "refused: " : ""}${result.content.map((one) => one.text ?? `a ${one.type} of ${one.data.length} characters`).join(" ").slice(0, 900)}`);
    return result;
  };
  return {
    ask, hello: hello.result, raw, heard: () => heard,
    use: async (name, args) => { const { isError, content } = await raw(name, args); if (isError) throw new Error(content[0].text); return JSON.parse(content.at(-1).text); },
    refused: async (name, args) => { const { isError, content } = await raw(name, args); if (!isError) throw new Error(`${name} was allowed: ${content[0].text}`); return content[0].text; },
  };
}
