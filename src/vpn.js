import { createSocket } from "node:dgram";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";

const NOWHERE = "192.0.2.1", NONE = "00:00:00:00:00:00", TAP = "00:ff:";
const outward = () => new Promise((done) => {
  const socket = createSocket("udp4"), end = (address) => { socket.close(); done(address); };
  socket.on("error", () => end(null));
  socket.connect(9, NOWHERE, () => end(socket.address().address));
});
const tapOf = (name) => existsSync(`/sys/class/net/${name}/tun_flags`);

export function vpnAt(address, networks, isTap = () => false) {
  for (const [name, at] of Object.entries(networks)) {
    const one = at.find((x) => x.address === address);
    if (one) return one.internal ? null : one.mac === NONE || one.mac.startsWith(TAP) || isTap(name);
  }
  return null;
}
export const behindVpn = async () => vpnAt(await outward(), networkInterfaces(), tapOf);
