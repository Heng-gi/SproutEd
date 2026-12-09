import type { IncomingMessage } from "node:http";
import type { RequestOptions } from "node:http";
import type { LookupAddress } from "node:dns";

export type ModelFetcher = (url: string | URL, options: {method: string; headers: Record<string,string>; body?: string; signal: AbortSignal; redirect?: RequestRedirect}) => Promise<{ok: boolean; status: number; pageText?: () => string; contentType?: string; json?: () => Promise<unknown>}>;
import {lookup} from "node:dns/promises";
import {request as requestHTTP} from "node:http";
import {request as requestHTTPS} from "node:https";
import {BlockList, isIP} from "node:net";
import {ApiError} from "./values.ts";

function ranges(subnets: [string, number][]) {
  const list = new BlockList();
  for (const [address, bits] of subnets) list.addSubnet(address, bits, isIP(address) === 4 ? "ipv4" : "ipv6");
  return list;
}

const privateRanges = ranges([
  ["127.0.0.0", 8], ["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16],
  ["::1", 128], ["fc00::", 7],
]);
const tunFakeIp = ranges([["198.18.0.0", 15]]);
const nonPublic = ranges([
  ["0.0.0.0", 8], ["100.64.0.0", 10], ["169.254.0.0", 16], ["192.0.0.0", 24],
  ["192.0.2.0", 24], ["192.88.99.0", 24], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
  ["168.63.129.16", 32], ["fd00:ec2::254", 128],
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
]);
const globalIPv6 = ranges([["2000::", 3]]);
const proxyHeaders = ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "cf-connecting-ip"];
const responseLimit = 8 * 1024 * 1024;

function bareHost(host: string) {
  return host.replace(/^\[|\]$/g, "");
}

function addressKind(address: string): "blocked" | "private" | "public" {
  const family = isIP(address);
  if (!family) return "blocked";
  if (family === 6) {
    // Normalize IPv4-mapped IPv6 before checking IPv4-only ranges.
    const mapped = /^\[::ffff:([\da-f]+):([\da-f]+)\]$/i.exec(new URL("http://[" + address + "]").hostname);
    if (mapped) {
      const [hi, lo] = mapped.slice(1).map(part => parseInt(part, 16));
      return addressKind([hi >> 8, hi & 255, lo >> 8, lo & 255].join("."));
    }
  }
  const type = family === 4 ? "ipv4" : "ipv6";
  if (nonPublic.check(address, type)) return "blocked";
  if (privateRanges.check(address, type)) return "private";
  return family === 4 || globalIPv6.check(address, type) ? "public" : "blocked";
}

export function canUsePrivateModels(req: IncomingMessage, trustedDeployment = process.env.AILEARNER_AI_ALLOW_PRIVATE_NETWORK === "1") {
  if (trustedDeployment) return true;
  if (proxyHeaders.some(header => Object.hasOwn(req.headers, header)) ||
      addressKind(req.socket.remoteAddress || "") !== "private") return false;
  try {
    const host = bareHost(new URL("http://" + req.headers.host).hostname);
    return host === "localhost" || addressKind(host) === "private";
  } catch {
    return false;
  }
}

function isTunFakeIp(address: string) {
  const family = isIP(address);
  if (family === 4) return tunFakeIp.check(address, "ipv4");
  if (family === 6) {
    const mapped = /^\[::ffff:([\da-f]+):([\da-f]+)\]$/i.exec(new URL("http://[" + address + "]").hostname);
    if (mapped) {
      const [hi, lo] = mapped.slice(1).map(part => parseInt(part, 16));
      return tunFakeIp.check([hi >> 8, hi & 255, lo >> 8, lo & 255].join("."), "ipv4");
    }
  }
  return false;
}

export async function modelAddresses(url: URL, allowPrivate: boolean, resolve: (host: string, options: {all: true}) => Promise<LookupAddress[]> = lookup) {
  const hostname = bareHost(url.hostname);
  const family = isIP(hostname);
  const resolved = family ? [{address:hostname, family}] : await resolve(hostname, {all:true});
  const candidates = resolved.filter(({address}) => {
    const kind = addressKind(address);
    if (kind === "public" && url.protocol === "https:") return true;
    if (kind === "private" && allowPrivate) return true;
    // Local desktop TUN/Fake-IP proxies resolve HTTPS domains into 198.18.0.0/15.
    if (allowPrivate && !family && url.protocol === "https:" && isTunFakeIp(address)) return true;
    return false;
  });
  if (candidates.length) return candidates;
  if (resolved.some(({address}) => addressKind(address) === "private"))
    throw new ApiError(403, "Open AILearner on the local network to use a private model address.");
  if (resolved.some(({address}) => addressKind(address) === "public"))
    throw new ApiError(422, "Use HTTPS for a public model address.");
  throw new ApiError(403, "This model address points to a reserved network address.");
}

export function createModelFetcher(allowPrivate: boolean): ModelFetcher {
  return async function fetchModel(url, {method, headers, body, signal}) {
    const target = new URL(url);
    try {
      const addresses = await modelAddresses(target, allowPrivate);
      signal.throwIfAborted();
      const request = target.protocol === "https:" ? requestHTTPS : requestHTTP;
      const incoming = await new Promise<IncomingMessage>((resolve, reject) => {
        const options: RequestOptions & {autoSelectFamily: boolean} = {
          method, signal, agent:false, autoSelectFamily:true,
          headers:{...headers, "Accept-Encoding":"identity", ...(body && {"Content-Length":Buffer.byteLength(body)})},
          // Reuse the checked answers for this socket. The URL still supplies Host and TLS identity.
          lookup(_hostname, options, callback) {
            if (options.all) callback(null, addresses);
            else callback(null, addresses[0].address, addresses[0].family);
          },
        };
        const outgoing = request(target, options, resolve);
        outgoing.once("error", reject);
        outgoing.end(body);
      });
      const status = incoming.statusCode ?? 502;
      if (status >= 300 && status < 400) {
        incoming.destroy();
        throw new ApiError(422, "The model provider redirected the request. Enter its final API base URL.");
      }
      if (status < 200 || status >= 300) {
        incoming.destroy();
        return {ok:false, status};
      }
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of incoming) {
        bytes += chunk.length;
        if (bytes > responseLimit) throw new ApiError(502, "The model provider response was too large.");
        chunks.push(chunk);
      }
      const text = Buffer.concat(chunks).toString("utf8");
      return {ok:true, status, contentType:incoming.headers["content-type"], pageText:()=>text, json:async () => JSON.parse(text)};
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof ApiError) throw error;
      throw new TypeError("Unable to connect to the model provider", {cause:error});
    }
  };
}
