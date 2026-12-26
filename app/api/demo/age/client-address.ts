import { isIP } from "node:net";

/** The 16 bytes of an IPv6 address in any spelling (compressed, upper case, embedded dotted IPv4). */
function ipv6Bytes(ip: string): number[] | undefined {
  let text = ip.toLowerCase();
  const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);

  if (dotted) {
    const parts = dotted[1]!.split(".").map(Number);

    if (isIP(dotted[1]!) !== 4) return undefined;
    text = `${text.slice(0, dotted.index)}${((parts[0]! << 8) | parts[1]!).toString(16)}:${((parts[2]! << 8) | parts[3]!).toString(16)}`;
  }
  const [head, tail, extra] = text.split("::");

  if (extra !== undefined) return undefined;
  const groups = (part: string | undefined) => (part ? part.split(":") : []);
  const front = groups(head);
  const back = tail === undefined ? [] : groups(tail);
  const missing = 8 - front.length - back.length;

  if (tail === undefined ? missing !== 0 : missing < 1) return undefined;
  const words = [
    ...front,
    ...Array<string>(tail === undefined ? 0 : missing).fill("0"),
    ...back,
  ];
  const bytes: number[] = [];

  for (const word of words) {
    const value = parseInt(word, 16);

    if (Number.isNaN(value)) return undefined;
    bytes.push(value >> 8, value & 255);
  }

  return bytes.length === 16 ? bytes : undefined;
}

function internalIpv4(a: number, b: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

/** Loopback, private, link-local, CGNAT and unique-local addresses: hops inside the platform, never a visitor. */
function internalAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);

    return internalIpv4(a!, b!);
  }
  const bytes = ipv6Bytes(ip);

  if (!bytes) return true; // unparseable: never trust it as a visitor
  if (
    bytes.slice(0, 10).every((x) => x === 0) &&
    bytes[10] === 255 &&
    bytes[11] === 255
  ) {
    return internalIpv4(bytes[12]!, bytes[13]!); // IPv4-mapped, in any spelling
  }
  if (bytes.slice(0, 15).every((x) => x === 0) && bytes[15]! <= 1) return true; // :: and ::1

  return (
    (bytes[0]! & 0xfe) === 0xfc ||
    (bytes[0] === 0xfe && (bytes[1]! & 0xc0) === 0x80)
  );
}

/** Enable only when every origin request passes through a policy that
 * overwrites CloudFront-Viewer-Address with the viewer's IP and source port.
 */
export function publicClientAddress(request: Request): string | undefined {
  if (process.env.DIDIT_AGE_TRUST_CLOUDFRONT === "true") {
    const value = request.headers.get("cloudfront-viewer-address") ?? "";
    const match = /^\[([^\]]+)\]:(\d{1,5})$|^([a-fA-F0-9:.]+):(\d{1,5})$/.exec(
      value,
    );
    const ip = match?.[1] ?? match?.[3];
    const port = Number(match?.[2] ?? match?.[4]);

    if (
      !ip ||
      !isIP(ip) ||
      internalAddress(ip) ||
      !(port >= 1 && port <= 65535)
    ) {
      return undefined;
    }

    return ip.toLowerCase();
  }

  // Legacy deployments assume the last public hop is the visitor.
  const hops = (request.headers.get("x-forwarded-for") || "").split(",");

  for (let i = hops.length - 1; i >= 0; i--) {
    const hop = hops[i]!.trim();

    if (!isIP(hop)) return undefined;
    if (!internalAddress(hop)) return hop.toLowerCase();
  }

  return undefined;
}

/** The throttle key for a request: callers without a usable public address share one bucket. */
export function clientAddress(request: Request): string {
  return publicClientAddress(request) ?? "unknown";
}
