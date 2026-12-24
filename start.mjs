// Starts one person's site. Their details stay in the folder named here.
//   node start.mjs [folder] [port]
import { homedir } from "node:os";
import { join } from "node:path";
import { startSite } from "./src/site.js";

const site = await startSite({ folder: process.argv[2] ?? join(homedir(), ".p2p_host"), port: Number(process.argv[3] ?? 8871) });
console.log(`Your page: ${site.url}/#key=${site.key}`);
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await site.stop(); process.exit(0); });
