import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function websites(t, sites) {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-web-")), key = join(folder, "key.pem"), cert = join(folder, "cert.pem"), asked = [];
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=made-up websites", "-addext", `subjectAltName=${Object.keys(sites).map((host) => `DNS:${host}`).join(",")}`, "-keyout", key, "-out", cert], { stdio: "ignore" });
  const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (request, response) => {
    asked.push({ host: request.headers.host, path: request.url, headers: request.headers });
    sites[request.headers.host].answer(request, response);
  });
  await new Promise((up) => server.listen(0, "127.0.0.1", up));
  const ca = readFileSync(cert);
  rmSync(folder, { recursive: true });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const resolve = (host, options, done) => (sites[host] ? done(null, sites[host].at.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }))) : done(Object.assign(new Error("no such host"), { code: "ENOTFOUND" })));
  return { asked, web: { resolve, dial: "127.0.0.1", ca, port: server.address().port } };
}
export const page = (body, type = "text/html; charset=utf-8") => (_, response) => response.writeHead(200, { "content-type": type }).end(typeof body === "function" ? body() : body);
