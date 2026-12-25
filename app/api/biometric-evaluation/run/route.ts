import { randomUUID } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";

import { apiKey, diditUrls } from "@/lib/didit/config";
import { diditMessage, didit } from "@/lib/didit/server";
import {
  EVALUATION_WORKFLOW_ID,
  MAX_PHOTO_BYTES,
} from "@/lib/biometric-evaluation";
import { callbackOrigin } from "@/lib/biometric-evaluation-callback";
import { signReadToken, signingKeyFor } from "@/lib/biometric-evaluation-token";
import { tooManyStarts } from "@/lib/visitor-limit";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** Decoded size of a base64 string, without decoding it. */
function base64Bytes(value: string) {
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;

  return Math.floor((value.length * 3) / 4) - padding;
}

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

/**
 * Creates one evaluation run: the server picks the workflow, the random
 * `vendor_data` and the callback, so a run is always an evaluation session.
 * The answer carries a read token that the decision route requires.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const photo =
    body && typeof body.portrait_image === "string" ? body.portrait_image : "";

  if (!photo || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo)) {
    return fail(400, "A reference photo is required.");
  }
  if (base64Bytes(photo) > MAX_PHOTO_BYTES) {
    return fail(400, "File too large. Max size is 2MB.");
  }

  const limited = tooManyStarts(request);

  if (limited) return limited;

  const result = await didit.sessions.create({
    workflowId: EVALUATION_WORKFLOW_ID,
    vendorData: randomUUID(),
    callback: `${callbackOrigin({
      nodeEnv: process.env.NODE_ENV,
      hostHeader: request.headers.get("host"),
      siteOrigin: diditUrls.site,
    })}/biometric-evaluation/result`,
    portraitImage: photo,
  });

  if (!result.ok || !result.data?.session_id || !result.data.url) {
    return fail(
      result.status === 400 ? 400 : 502,
      diditMessage(result, "Failed to create session"),
    );
  }

  const sessionId = result.data.session_id;
  const sessionNumber =
    typeof result.data.session_number === "number"
      ? result.data.session_number
      : null;

  return NextResponse.json(
    {
      session_id: sessionId,
      session_number: sessionNumber,
      url: result.data.url,
      read_token: signReadToken(sessionId, signingKeyFor(apiKey())),
    },
    { headers: NO_STORE },
  );
}
