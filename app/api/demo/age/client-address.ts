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

/**
 * The visitor address a limit may count against. A client can write any leading `x-forwarded-for`
 * entries; CloudFront appends the address it saw at the end. So read from the right and take the
 * first public address, skipping hops inside the platform. Undefined when no entry is usable.
 */
export function publicClientAddress(request: Request): string | undefined {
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

const MAX_DESCRIBED = 10;

/** One spelling per address, so IPv6 variants and IPv4-mapped addresses compare equal. */
function comparable(ip: string): string | undefined {
  return ipv6Bytes(isIP(ip) === 4 ? `::ffff:${ip}` : ip)?.join(".");
}

/** The address in a CloudFront-Viewer-Address value (`ip:port`), or undefined when malformed. */
function viewerIp(value: string): string | undefined {
  const match = /^(?:\[([^\]]+)\]|(.+)):([1-9]\d{0,4})$/.exec(value);

  if (!match || Number(match[3]) > 65535) return undefined;
  if (match[1]) return isIP(match[1]) === 6 ? match[1] : undefined;

  return isIP(match[2]!) ? match[2] : undefined;
}

/**
 * Temporary (DID-15225): describes the address headers this host delivers, to learn which one a
 * visitor cannot set. Only fixed words and counts leave this function, never an address, a part of
 * one or a hash. Of a long chain the last ten entries are described: the host appends on the right.
 * `same` lists the described entries equal to the viewer, counted from 1 at the left of the header.
 */
export function addressShape(request: Request): string {
  const header = request.headers.get("x-forwarded-for")?.trim();
  const hops = header ? header.split(",").map((hop) => hop.trim()) : [];
  const skipped = Math.max(0, hops.length - MAX_DESCRIBED);
  const described = hops.slice(skipped);
  const viewer = request.headers.get("cloudfront-viewer-address");
  const ip = viewer === null ? undefined : viewerIp(viewer);
  const target = ip && comparable(ip);

  const kinds = described.map((hop) => {
    if (!isIP(hop)) return "unreadable";

    return internalAddress(hop) ? "internal" : "public";
  });
  const same = described.flatMap((hop, i) =>
    target && isIP(hop) && comparable(hop) === target ? [skipped + i + 1] : [],
  );
  const state = viewer === null ? "missing" : ip ? "present" : "malformed";

  return `entries=${hops.length}; xff=${kinds.join(",") || "none"}; viewer=${state}; same=${same.join(",") || "none"}`;
}
