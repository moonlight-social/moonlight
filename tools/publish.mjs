import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { publish, releaseKey, RELEASE_KEY } from "../src/release.js";

process.umask(0o077);
const root = join(import.meta.dirname, ".."), store = process.env.MOONLIGHT_RELEASE_STORE ?? join(homedir(), ".moonlight-release");
if (process.argv[2] === "key") { console.log(await releaseKey(store)); process.exit(0); }
const key = await releaseKey(store);
if (key !== RELEASE_KEY) { console.error(`src/release.js holds another release key. This computer's is ${key}.`); process.exit(1); }
if (execFileSync("git", ["status", "--porcelain"], { cwd: root }).length) { console.error("Commit your changes first. A release is made from the last commit."); process.exit(1); }
const files = execFileSync("git", ["ls-files", "-z"], { cwd: root }).toString().split("\0").filter(Boolean);
const out = await publish({ store, root, files, notes: process.argv.slice(2).join(" ") });
console.log(`Published version ${out.version}. Leave this running so other copies can fetch it. Stop it with Ctrl+C.`);
let last = -1;
setInterval(() => { if (out.peers() !== last) console.log(`${(last = out.peers())} connected`); }, 2000);
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await out.close(); process.exit(0); });
