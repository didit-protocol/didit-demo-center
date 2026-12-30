import { addressShape, clientAddress } from "./client-address";

import { ageDemoKey, diditUrls } from "@/lib/didit/config";
import { callDidit, serverEnv } from "@/lib/didit/server";

const MAX_BYTES = 2 * 1024 * 1024;
const WINDOW_MS = 60_000;

const attempts = new Map<string, number[]>();

function json(status: number, body: Record<string, unknown>) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Wrong or missing input, refused before any check is started. */
function refused(request: Request, status: number, code: string) {
  const response = json(status, { code });

  response.headers.set("x-address-shape", addressShape(request));

  return response;
}

function throttled(request: Request) {
  const key = clientAddress(request);
  const now = Date.now();
  const hits = (attempts.get(key) ?? []).filter((t) => now - t < WINDOW_MS);

  if (hits.length >= 10) return true;
  hits.push(now);
  attempts.set(key, hits);
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) {
      if (v.every((t) => now - t >= WINDOW_MS)) attempts.delete(k);
    }
  }

  return false;
}

export function GET() {
  const ready = Boolean(ageDemoKey());

  return json(ready ? 200 : 503, { ready });
}

export async function POST(request: Request) {
  const key = ageDemoKey();

  if (!key) return json(503, { code: "ERR_NOT_CONFIGURED" });

  // Next normalizes loopback IPs to localhost in request.url. Retain the
  // browser's exact local host and port, without trusting arbitrary hosts.
  const url = new URL(request.url);
  const host = request.headers.get("host");

  if (url.hostname === "localhost" && host === `127.0.0.1:${url.port}`) {
    url.hostname = "127.0.0.1";
  }
  const origin = request.headers.get("origin");

  if (
    (origin !== url.origin && origin !== diditUrls.site) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return json(403, { code: "ERR_ORIGIN" });
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
    "image/jpeg"
  )
    return refused(request, 415, "ERR_MEDIA_TYPE");
  const length = request.headers.get("content-length");

  if (length && Number(length) > MAX_BYTES)
    return refused(request, 413, "ERR_TOO_LARGE");
  if (throttled(request)) return json(429, { code: "ERR_RATE_LIMITED" });

  const reader = request.body?.getReader();

  if (!reader) return refused(request, 422, "ERR_SELFIE");
  const chunks: ArrayBuffer[] = [];
  let size = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();

      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();

        return refused(request, 413, "ERR_TOO_LARGE");
      }
      chunks.push(new Uint8Array(value).buffer);
    }
  } catch {
    return refused(request, 422, "ERR_SELFIE");
  }
  const image = new Blob(chunks, { type: "image/jpeg" });
  const signature = new Uint8Array(await image.slice(0, 3).arrayBuffer());

  if (signature[0] !== 0xff || signature[1] !== 0xd8 || signature[2] !== 0xff)
    return refused(request, 422, "ERR_SELFIE");

  const form = new FormData();

  form.set("user_image", image, "selfie.jpg");
  form.set("age_estimation_decline_threshold", "0");
  form.set("face_liveness_score_decline_threshold", "30");
  form.set("save_api_request", "false");
  const res = await callDidit<{
    age_estimation?: {
      status?: string;
      score?: number;
      age_estimation?: number;
    };
  }>("POST", "/v3/age-estimation/", form, {
    ...serverEnv(),
    apiKey: key,
    timeoutMs: 15000,
  });

  if (res.status === 429) return json(429, { code: "ERR_RATE_LIMITED" });
  if (res.status === 400 || res.status === 422)
    return json(422, { code: "ERR_SELFIE" });
  if (!res.ok) return json(502, { code: "ERR_UPSTREAM" });
  const result = res.data?.age_estimation;
  const age = result?.age_estimation;

  if (
    result?.status !== "Approved" ||
    typeof result?.score !== "number" ||
    !Number.isFinite(result.score) ||
    result.score <= 30 ||
    typeof age !== "number" ||
    !Number.isFinite(age) ||
    age < 0 ||
    age > 120
  )
    return json(422, { code: "ERR_SELFIE" });

  return json(200, { age: Math.round(age) });
}
