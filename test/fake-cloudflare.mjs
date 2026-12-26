import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { blake3 } from "../src/blake3.js";

export const TOKEN = "made-up-token-for-this-test-0001", NO_PAGES = "made-up-token-without-pages-0002", ACCOUNT = "0123456789abcdef0123456789abcdef";
export const OTHER_TOKEN = "made-up-token-of-another-account", OTHER_ACCOUNT = "fedcba9876543210fedcba9876543210";
const PROJECT = /^\/accounts\/([^/]+)\/pages\/projects(?:\/([^/]+)(?:\/(.+))?)?$/;

export async function fakeCloudflare(t) {
  const projects = new Map(), assets = new Map(), calls = [], passes = new Map();
  const idOf = (account, name) => (account === ACCOUNT ? name : `${account}/${name}`);
  const fake = {
    projects, assets, calls, tokens: new Map([[TOKEN, "edit"], [NO_PAGES, "none"], [OTHER_TOKEN, "edit"]]), accounts: [ACCOUNT], lost: null, down: false, shut: false, stale: false, slow: false, silent: false, sent: "", domains: new Map(), swaps: new Map(), reads: [],
    uploads: () => calls.filter((c) => c.method === "POST" && c.path.endsWith("/deployments") && c.status === 200),
    files: (name) => projects.get(name)?.deployments[0]?.manifest ?? {},
    at: (host) => [...projects].find(([, one]) => one.subdomain === host)?.[0],
    get(name, path) {
      const manifest = fake.files(name), at = path === "/" ? "/index.html" : path, found = manifest[at] ?? manifest["/404.html"];
      return { status: manifest[at] ? 200 : 404, bytes: assets.get(found)?.bytes ?? Buffer.alloc(0), type: assets.get(found)?.type };
    },
    everything: () => [...assets.values()].map((one) => one.bytes.toString("latin1")).join("\n") + fake.sent,
  };
  function serve(request, response) {
    const [, , host, ...rest] = request.url.split("/"), path = `/${rest.join("/")}`, name = fake.domains.get(host) ?? fake.at(host), swap = fake.swaps.get(`${host}${path}`) ?? fake.swaps.get(path);
    fake.reads.push({ host, path, at: Date.now(), headers: request.headers });
    if (fake.down || !projects.has(name)) return response.writeHead(fake.down ? 503 : 404).end();
    if (swap) return swap(response, fake.get(name, path));
    const { status, bytes, type } = fake.get(name, path);
    response.writeHead(status, type && { "content-type": type }).end(bytes);
  }
  const server = createServer(async (request, response) => {
    if (request.url.startsWith("/site/")) return serve(request, response);
    const parts = []; for await (const part of request) parts.push(part);
    const body = Buffer.concat(parts), { pathname, searchParams } = new URL(request.url, "http://fake"), key = request.headers.authorization?.slice(7), type = request.headers["content-type"] ?? "";
    const entry = { method: request.method, path: pathname, at: Date.now(), agent: request.headers["user-agent"] };
    calls.push(entry);
    const say = (status, value) => { entry.status = status; response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value)); };
    const give = (result) => say(200, { success: true, errors: [], messages: [], result }), refuse = (status, code, message) => say(status, { success: false, errors: [{ code, message }], messages: [], result: null });
    if (fake.down) return request.socket.destroy();
    if (!pathname.startsWith("/pages/assets/upload")) fake.sent += body.toString("latin1");
    if (pathname.startsWith("/pages/assets/")) {
      const pass = passes.get(key), ask = JSON.parse(body);
      if (!pass || fake.stale) { fake.stale = false; passes.delete(key); return refuse(401, 8000013, "Authorization failed"); }
      if (pathname.endsWith("/check-missing")) return give(ask.hashes.filter((hash) => !assets.has(hash)));
      if (pathname.endsWith("/upsert-hashes")) return say(200, { success: true, errors: [], messages: [] });
      if (!pathname.endsWith("/upload")) return refuse(404, 7003, "No route for the URI");
      entry.keys = ask.map((one) => one.key);
      for (const one of ask) {
        if (one.base64 !== true || !one.metadata?.contentType) return refuse(400, 8000000, "unexpected asset");
        assets.set(one.key, { bytes: Buffer.from(one.value, "base64"), type: one.metadata.contentType });
      }
      return give({ successful_key_count: ask.length, unsuccessful_keys: [] });
    }
    const right = fake.tokens.get(key);
    if (!right) return refuse(403, 9109, "Invalid access token");
    if (pathname === "/accounts") return give((key === OTHER_TOKEN ? [OTHER_ACCOUNT] : fake.accounts).map((id) => ({ id, name: id === ACCOUNT ? "Made up" : "Made up too" })));
    const [, account, name, rest] = PROJECT.exec(pathname) ?? [];
    if (!account) return refuse(404, 7003, "No route for the URI");
    if (!(key === OTHER_TOKEN ? [OTHER_ACCOUNT] : [ACCOUNT, ...fake.accounts]).includes(account) || right === "none" || (right === "read" && request.method !== "GET")) return refuse(403, 10000, "Authentication error");
    if (!name) {
      if (request.method === "GET") return give([...projects.values()].filter((one) => one.account === account).map((one) => ({ name: one.name })));
      const made = JSON.parse(body);
      if (!/^[a-z0-9][a-z0-9-]*$/.test(made.name) || !made.production_branch) return refuse(400, 8000001, "Invalid project");
      if (projects.has(idOf(account, made.name))) return refuse(409, 8000002, "A project with this name already exists. Choose a different project name.");
      const taken = fake.at(`${made.name}.pages.dev`) !== undefined, one = { name: made.name, account, branch: made.production_branch, subdomain: `${made.name}${taken ? `-${randomUUID().slice(0, 3)}` : ""}.pages.dev`, deployments: [] };
      projects.set(idOf(account, made.name), one);
      if (fake.lost === "create") { fake.lost = null; return request.socket.destroy(); }
      return give({ id: randomUUID(), name: one.name, subdomain: one.subdomain, production_branch: one.branch });
    }
    const held = idOf(account, name), project = projects.get(held);
    if (!project) return refuse(404, 8000007, "Project not found. The specified project name does not match any of your existing projects.");
    if (!rest && request.method === "GET") return give({ name, subdomain: project.subdomain });
    if (!rest && request.method === "DELETE") { if (fake.lost === "delete") return refuse(503, 10001, "Service unavailable"); projects.delete(held); return give({}); }
    if (rest === "upload-token") { const jwt = randomUUID(); passes.set(jwt, name); return give({ jwt }); }
    if (rest === "deployments" && request.method === "GET") {
      const page = Number(searchParams.get("page")), each = Number(searchParams.get("per_page"));
      return each >= 1 && each <= 25 ? give(project.deployments.slice((page - 1) * each, page * each)) : refuse(400, 8000024, "Invalid list options");
    }
    if (rest === "deployments" && request.method === "POST") {
      if (fake.shut) return refuse(503, 10001, "Service unavailable");
      const form = await new Response(body, { headers: { "content-type": type } }).formData(), manifest = form.get("manifest");
      if (typeof manifest !== "string") return refuse(400, 8000096, "A manifest field was expected");
      const files = JSON.parse(manifest);
      if (!Object.values(files).every((hash) => /^[0-9a-f]{32}$/.test(hash))) return refuse(400, 8000144, "Invalid hash");
      if (!Object.entries(files).every(([path, hash]) => path.startsWith("/") && hash === blake3(Buffer.from(assets.get(hash).bytes.toString("base64") + (/\.([^.]+)$/.exec(path)?.[1] ?? ""))).slice(0, 32))) return refuse(400, 8000000, "unexpected manifest");
      const headers = form.get("_headers"), made = { id: randomUUID(), environment: form.get("branch") === project.branch ? "production" : "preview", latest_stage: { name: "deploy", status: "success" }, manifest: files, headers: headers instanceof File ? await headers.text() : null };
      project.deployments.unshift(made);
      if (fake.silent) return request.socket.destroy();
      return give(fake.slow ? { ...made, latest_stage: { name: "deploy", status: "active" } } : made);
    }
    const id = rest?.split("/")[1], one = project.deployments.find((x) => x.id === id);
    if (!one) return refuse(404, 8000009, "Deployment not found");
    if (request.method === "GET") return give(one);
    if (fake.lost === "old") return refuse(503, 10001, "Service unavailable");
    if (fake.lost === "right") return refuse(403, 10000, "Authentication error");
    if (one === project.deployments[0]) return refuse(400, 8000034, "The active production deployment can't be deleted");
    project.deployments = project.deployments.filter((x) => x !== one);
    give({});
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  t?.after(() => { server.closeAllConnections(); server.close(); });
  return Object.assign(fake, { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } });
}
