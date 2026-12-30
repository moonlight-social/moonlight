import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const HELD = ["photo", "cover", "media", "kept", "said", "faces", "groups", "followers.json", "shop.db", "shop.db-journal", "restoring", "feed", "followed", "held", "pages", "shared", "updates", "staged", "asked", "ai.json.new", "ai.json", "tor", "open.html", "last", "data.json.new", "data.json"];
const SHARED = ["updates", "staged", "open.html", "last", "accounts"];
const STAYS = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 };
const BACK = `This is your copy of Moonlight. It holds your messages, posts, contacts and keys, so keep it private.

To come back:
1. Install Moonlight, but don't start it yet.
2. Rename this folder to .moonlight and move it into your home folder.
3. Start Moonlight.

If your home folder already has a .moonlight folder, keep it. Move this folder into the accounts folder inside it, and make that folder if it isn't there. Then start Moonlight again.
`;

export function putAway(folder, keep, within, others = false) {
  const held = HELD.filter((name) => !(others && SHARED.includes(name)) && existsSync(join(folder, name)));
  let copy = null;
  if (keep) {
    const base = within ?? [join(homedir(), "Downloads"), homedir()].find((one) => existsSync(one));
    copy = join(base, "Moonlight copy");
    for (let n = 2; existsSync(copy); n++) copy = join(base, `Moonlight copy ${n}`);
    mkdirSync(copy, { mode: 0o700 });
    if (statSync(folder).dev === statSync(copy).dev) for (const name of held) renameSync(join(folder, name), join(copy, name));
    else {
      try { for (const name of held) cpSync(join(folder, name), join(copy, name), { recursive: true }); } catch (e) { rmSync(copy, STAYS); throw e; }
    }
    writeFileSync(join(copy, "How to come back.txt"), BACK, { mode: 0o600 });
  }
  for (const name of held) rmSync(join(folder, name), STAYS);
  if (!readdirSync(folder).length) rmdirSync(folder);
  return { copy, rest: existsSync(folder) && !(others && readdirSync(folder).every((name) => SHARED.includes(name))) ? folder : null };
}

export function clearShared(folder) {
  if (!existsSync(folder) || ["data.json", "accounts"].some((name) => existsSync(join(folder, name)))) return;
  for (const name of SHARED) rmSync(join(folder, name), STAYS);
  if (!readdirSync(folder).length) rmdirSync(folder);
}

const PAGES = "https://dash.cloudflare.com", STRIPE = "https://dashboard.stripe.com";
export const leftOf = {
  mine: ({ name, subscription }) => ({ text: `Cancel your subscription to ${name || "Someone"}`, url: subscription.page ?? null }),
  site: ({ project }) => ({ text: `Delete ${project} in Cloudflare`, url: PAGES }),
  database: () => ({ text: "Delete your shop's database in Cloudflare", url: PAGES }),
  subscribers: (count) => ({ text: count === 1 ? "End 1 subscription in Stripe" : `End ${count} subscriptions in Stripe`, url: `${STRIPE}/subscriptions` }),
  links: () => ({ text: "Turn off your payment links in Stripe", url: `${STRIPE}/payment-links` }),
};
