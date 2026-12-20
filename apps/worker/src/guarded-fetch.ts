import { lookup } from "node:dns";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Readable } from "node:stream";

/*
 * fetch() for scheme sources and for addresses found on our own pages: refuses anything inside a private network.
 * Node's fetch cannot check the address it connects to, so this uses node:http(s), where the
 * check runs on the very addresses the socket will use (no gap between checking and connecting).
 */

const notPublic4 = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
] as const) notPublic4.addSubnet(net, bits, "ipv4");

const global6 = new BlockList(); // the public IPv6 range; loopback, link-local, private and IPv4-in-IPv6 forms are outside it
global6.addSubnet("2000::", 3, "ipv6");
const tunnel6 = new BlockList(); // Teredo and 6to4 carry an IPv4 address inside
tunnel6.addSubnet("2001::", 32, "ipv6");
tunnel6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return !notPublic4.check(ip, "ipv4");
  return version === 6 && global6.check(ip, "ipv6") && !tunnel6.check(ip, "ipv6");
}

const refuse = () => new Error("private or local network address, not checked");

const publicLookup: LookupFunction = (host, options, callback) =>
  lookup(host, { ...options, all: true }, (err, found) => {
    if (err) return callback(err, "", 0);
    if (!found.length || !found.every((a) => isPublicAddress(a.address))) return callback(refuse(), "", 0);
    if (options.all) callback(null, found);
    else callback(null, found[0]!.address, found[0]!.family);
  });

type Init = { headers: Record<string, string>; signal: AbortSignal };

function once(url: URL, trusted: boolean, { headers, signal }: Init): Promise<Response> {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    // A literal address never reaches the lookup. URL has already turned forms like 0x7f.1 into 127.0.0.1.
    if (!trusted && isIP(host) && !isPublicAddress(host)) return reject(refuse());
    const req = (url.protocol === "https:" ? httpsRequest : httpRequest)(url, { headers: { "accept-encoding": "identity", ...headers }, signal, ...(trusted ? {} : { lookup: publicLookup }) }, (res) => {
      const status = res.statusCode ?? 0;
      const empty = [204, 205, 304].includes(status);
      if (empty) res.resume();
      // Some sites answer bots with a made-up code (LinkedIn: 999), which Response does not accept; it is a refusal.
      resolve(new Response(empty ? null : (Readable.toWeb(res) as ReadableStream), {
        status: status >= 200 && status <= 599 ? status : 403,
        headers: Object.entries(res.headers).map(([k, v]): [string, string] => [k, String(v)]),
      }));
    });
    req.on("error", reject);
    req.end();
  });
}

/** A fetch that checks every hop of a redirect. Only `trustedOrigin` (our own site, set by the operator) may be private. */
export function guardedFetch(trustedOrigin: string) {
  return async (address: string, init: Init): Promise<Response> => {
    let url = new URL(address);
    for (let hop = 0; hop <= 10; hop++) {
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("redirects to something that is not a web address");
      const res = await once(url, url.origin === trustedOrigin, init);
      const to = [301, 302, 303, 307, 308].includes(res.status) ? res.headers.get("location") : null;
      if (!to) return res;
      await res.body?.cancel();
      url = new URL(to, url);
    }
    throw new Error("too many redirects");
  };
}
