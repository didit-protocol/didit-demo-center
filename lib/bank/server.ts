/**
 * Bank Verification demo (/bank): the server half. Every call that carries
 * the API key goes through `callDidit`; nothing a visitor sends becomes part
 * of an API path (ids must be UUIDs and paths are built with `apiPath`).
 *
 * The routes are public and anonymous, so the server decides whose data a
 * read may return: only links and connections whose `vendor_data` starts with
 * this demo's prefix, which the server itself sets on every link it creates.
 *
 * No `@/` imports: `npm test` loads it straight from Node.
 */

import { randomUUID } from "node:crypto";

import {
  apiPath,
  callDidit,
  diditMessage,
  type DiditEnv,
  isUuid,
  serverEnv,
} from "../didit/server.ts";

import { FRAME_ID, hostedOrigin, type LinkRequest } from "./config.ts";
import { vendorPrefix } from "./visitor.ts";

export interface Answer {
  status: number;
  body: Record<string, unknown>;
}

type Json = Record<string, unknown>;

const obj = (value: unknown): Json =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};
/** The items of a list answer, or null when the answer is not a list. */
const list = (value: unknown): Json[] | null => {
  const page = obj(value);
  const items = Array.isArray(value)
    ? value
    : Array.isArray(page.items)
      ? page.items
      : Array.isArray(page.results)
        ? page.results
        : null;

  return items ? items.map(obj) : null;
};
const str = (value: unknown): string | null =>
  typeof value === "string" && value ? value : null;

/**
 * The last four characters of the account's IBAN. The account list carries the
 * identifiers, the connection summary `iban_last4`; the full IBAN never leaves
 * the server.
 */
function ibanLast4(account: Json): string | null {
  const iban = str(obj(account.identifiers).iban);

  if (iban) return iban.replace(/\s+/g, "").slice(-4);

  return str(account.iban_last4);
}

/** Whether a record's `vendor_data` is this visitor's. */
function owns(vendorData: unknown, visitor: string | null): boolean {
  return (
    visitor !== null && String(vendorData ?? "").startsWith(vendorPrefix(visitor))
  );
}

function failure(status: number, error: string): Answer {
  return { status, body: { error } };
}

/**
 * `POST /v3/bank/links/`, then the frame id the embedded route needs.
 * Returns what the browser needs to build the frame address, never the
 * API key.
 */
export async function createBankLink(
  request: LinkRequest,
  origin: string,
  visitor: string,
  env: DiditEnv = serverEnv(),
  newId: () => string = randomUUID,
): Promise<Answer> {
  const body = {
    access: request.access,
    ...(request.alpha3 ? { country: request.alpha3 } : {}),
    // Without `data` a link grants account data only: ask for what the page shows.
    data: ["accounts", "balances", "transactions"],
    ...(request.language ? { language: request.language } : {}),
    // The visitor id is the end user's reference, so a returning visitor is
    // recognised across links.
    end_user: {
      reference: visitor,
      ...(request.email ? { email: request.email } : {}),
    },
    redirect_url: `${origin}/bank`,
    allowed_origins: [origin],
    // Didit refuses sandbox options on a live application, so a live
    // application can never issue a link here, before any consent.
    sandbox: { switches: [] },
    vendor_data: `${vendorPrefix(visitor)}${newId()}`,
  };
  const created = await callDidit<Json>("POST", "/v3/bank/links/", body, env);

  if (!created.ok) {
    return failure(
      created.status || 502,
      diditMessage(created, "The bank link could not be created."),
    );
  }
  if (!created.data) return failure(502, "Didit answered without a bank link.");

  const link = created.data;
  const token = str(link.client_token);
  const hosted = hostedOrigin(link.url);

  if (!str(link.id) || !token || !hosted) {
    return failure(502, "Didit answered without a usable bank link.");
  }

  // Public and non-consuming: it names who may embed the frame and mints the
  // id of the frame's path.
  let frameId: string | null = null;

  try {
    const response = await env.fetch(
      `${env.apiBase}/v3/bank/link-session/frame-policy/`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        cache: "no-store",
        signal: AbortSignal.timeout(env.timeoutMs ?? 30_000),
      },
    );
    const policy = obj(await response.json().catch(() => null));

    frameId = str(policy.frame_id);
    if (policy.valid !== true || !frameId || !FRAME_ID.test(frameId)) {
      frameId = null;
    }
  } catch {
    frameId = null;
  }

  if (!frameId) return failure(502, "The bank frame is not available.");

  return {
    status: 200,
    body: {
      link_id: link.id,
      origin: hosted,
      frame_id: frameId,
      client_token: token,
      parent_origin: origin,
      hosted_url: link.url,
      expires_at: link.expires_at ?? null,
    },
  };
}

/** The money text of one balance or transaction, as Didit formats it. */
function money(amount: unknown, currency: unknown) {
  return { amount: str(amount) ?? String(amount ?? ""), currency: str(currency) };
}

async function readAccount(account: Json, env: DiditEnv) {
  const id = str(account.id);

  if (!isUuid(id)) {
    return {
      balances: [] as Json[],
      transactions: [] as Json[],
      balancesFailed: true,
      transactionsFailed: true,
    };
  }

  const [balances, transactions] = await Promise.all([
    callDidit<Json>(
      "GET",
      apiPath`/v3/bank/accounts/${id}/balances/`,
      undefined,
      env,
    ),
    callDidit<Json>(
      "GET",
      apiPath`/v3/bank/accounts/${id}/transactions/` + "?limit=6",
      undefined,
      env,
    ),
  ]);

  const balanceRows = balances.ok ? list(obj(balances.data).balances) : null;
  const transactionRows = transactions.ok ? list(transactions.data) : null;

  return {
    balances: balanceRows ?? [],
    transactions: transactionRows ?? [],
    balancesFailed: balanceRows === null,
    transactionsFailed: transactionRows === null,
  };
}

/**
 * One connection as the demo shows it: the institution, the holder, each
 * account with its masked IBAN, balances and recent transactions. Only fields
 * the page renders are passed on.
 */
export async function readConnection(
  id: string,
  visitor: string | null,
  env: DiditEnv = serverEnv(),
): Promise<Answer> {
  if (!isUuid(id)) return failure(400, "That is not a connection id.");
  if (!visitor) return failure(404, "Connection not found.");

  const connection = await callDidit<Json>(
    "GET",
    apiPath`/v3/bank/connections/${id}/`,
    undefined,
    env,
  );

  if (!connection.ok) {
    return failure(
      connection.status === 404 ? 404 : connection.status || 502,
      diditMessage(connection, "The connection could not be read."),
    );
  }
  if (!connection.data) return failure(502, "Didit answered without a connection.");

  const data = connection.data;

  // Only this visitor's own connections: an id alone never reads.
  if (!owns(data.vendor_data, visitor)) {
    return failure(404, "Connection not found.");
  }
  // The demo shows sandbox data only.
  if (data.environment !== "sandbox") {
    return failure(403, "This demo only shows sandbox bank data.");
  }

  const accountsAnswer = await callDidit<Json>(
    "GET",
    apiPath`/v3/bank/connections/${id}/accounts/`,
    undefined,
    env,
  );
  if (!accountsAnswer.ok) {
    return failure(
      accountsAnswer.status || 502,
      diditMessage(accountsAnswer, "The accounts could not be read."),
    );
  }

  const accountRows = list(accountsAnswer.data);

  if (!accountRows) return failure(502, "Didit answered with a malformed account list.");

  const accounts = await Promise.all(
    accountRows.map(async (account) => {
      const detail = await readAccount(account, env);

      return {
        id: account.id,
        name: str(account.name),
        type: str(account.type),
        usage: str(account.usage),
        currency: str(account.currency),
        iban_last4: ibanLast4(account),
        holder_name: str(account.holder_name),
        balances_unavailable: detail.balancesFailed,
        transactions_unavailable: detail.transactionsFailed,
        balances: detail.balances.map((balance) => ({
          type: str(balance.type),
          ...money(balance.amount, balance.currency),
        })),
        transactions: detail.transactions.map((row) => ({
          id: row.id,
          date: str(row.effective_date) ?? str(row.booking_date),
          description:
            str(row.description) ?? str(obj(row.counterparty).name) ?? "Transaction",
          direction: row.direction === "debit" ? "debit" : "credit",
          status: str(row.status),
          ...money(row.amount, row.currency),
        })),
      };
    }),
  );
  const institution = obj(data.institution);

  return {
    status: 200,
    body: {
      id: data.id,
      access: str(data.access),
      status: str(data.status),
      institution: {
        name: str(institution.name) ?? "Bank",
        country: str(institution.country),
        logo_url: str(institution.logo_url),
      },
      consent_expires_at: str(obj(data.consent).expires_at),
      accounts,
    },
  };
}

/**
 * `GET /v3/bank/links/{id}/`: where the link stands, and the connection it
 * produced once it completed.
 */
export async function readBankLink(
  id: string,
  visitor: string | null,
  env: DiditEnv = serverEnv(),
): Promise<Answer> {
  if (!isUuid(id)) return failure(400, "That is not a link id.");
  if (!visitor) return failure(404, "Link not found.");

  const link = await callDidit<Json>(
    "GET",
    apiPath`/v3/bank/links/${id}/`,
    undefined,
    env,
  );

  if (!link.ok) {
    return failure(
      link.status === 404 ? 404 : link.status || 502,
      diditMessage(link, "The link could not be read."),
    );
  }
  if (!link.data) return failure(502, "Didit answered without a link.");
  if (!owns(link.data.vendor_data, visitor)) {
    return failure(404, "Link not found.");
  }

  const connectionId = str(link.data.connection_id);
  const error = obj(link.data.error);

  return {
    status: 200,
    body: {
      id: link.data.id,
      status: str(link.data.status),
      connection_id: connectionId,
      error: str(error.code),
    },
  };
}

let sandboxProbe: { at: number; sandbox: boolean } | null = null;

/**
 * Whether the API key belongs to a sandbox application. Didit refuses sandbox
 * options on a live application, so a throwaway link with one answers it; the
 * link is cancelled at once and the answer is kept for five minutes.
 */
export async function isSandboxApplication(
  origin: string,
  env: DiditEnv = serverEnv(),
  now: () => number = Date.now,
): Promise<boolean> {
  if (sandboxProbe && now() - sandboxProbe.at < 5 * 60_000) {
    return sandboxProbe.sandbox;
  }

  const probe = await callDidit<Json>(
    "POST",
    "/v3/bank/links/",
    {
      access: "one_time",
      redirect_url: `${origin}/bank`,
      allowed_origins: [origin],
      sandbox: { switches: [] },
      vendor_data: `bank-demo-probe-${randomUUID()}`,
    },
    env,
  );
  const sandbox = probe.ok;
  const id = str(probe.data?.id);

  if (isUuid(id)) {
    await callDidit("POST", apiPath`/v3/bank/links/${id}/cancel/`, {}, env);
  }
  // Only a definite answer is kept: a timeout is asked again.
  if (probe.ok || probe.status === 400) {
    sandboxProbe = { at: now(), sandbox };
  }

  return sandbox;
}

/** `POST /v3/session/` for the Bank workflow, or null when none is set. */
export function bankWorkflowId(): string | null {
  const id = (
    process.env.DIDIT_BANK_WORKFLOW_ID ||
    process.env.NEXT_PUBLIC_DIDIT_BANK_WORKFLOW_ID ||
    ""
  ).trim();

  return isUuid(id) ? id : null;
}

export async function createBankSession(
  origin: string,
  workflowId: string,
  visitor: string,
  env: DiditEnv = serverEnv(),
  newId: () => string = randomUUID,
): Promise<Answer> {
  // The page promises Test Bank: a live application never opens a workflow.
  if (!(await isSandboxApplication(origin, env))) {
    return failure(
      403,
      "Workflow Bank Verification is only available on a sandbox application.",
    );
  }

  const created = await callDidit<Json>(
    "POST",
    "/v3/session/",
    {
      workflow_id: workflowId,
      vendor_data: `${vendorPrefix(visitor)}${newId()}`,
      callback: `${origin}/bank`,
      callback_method: "both",
    },
    env,
  );

  if (created.ok && (!created.data || !str(created.data.url))) {
    return failure(502, "Didit answered without a session.");
  }
  if (!created.ok || !created.data) {
    return failure(
      created.status || 502,
      diditMessage(created, "The verification session could not be created."),
    );
  }

  return {
    status: 200,
    body: { session_id: created.data.session_id, url: created.data.url },
  };
}

/** `GET /v3/session/{id}/decision/`: how this visitor's workflow session ended. */
export async function readBankSession(
  id: string,
  visitor: string | null,
  env: DiditEnv = serverEnv(),
): Promise<Answer> {
  if (!isUuid(id)) return failure(400, "That is not a session id.");
  if (!visitor) return failure(404, "Session not found.");

  const decision = await callDidit<Json>(
    "GET",
    apiPath`/v3/session/${id}/decision/`,
    undefined,
    env,
  );

  if (!decision.ok) {
    return failure(
      decision.status === 404 ? 404 : decision.status || 502,
      diditMessage(decision, "The session could not be read."),
    );
  }
  if (!decision.data) return failure(502, "Didit answered without a decision.");
  if (!owns(decision.data.vendor_data, visitor)) {
    return failure(404, "Session not found.");
  }

  const banks = Array.isArray(decision.data.bank_verifications)
    ? decision.data.bank_verifications.map(obj)
    : [];
  const bank = banks[0];

  if (!bank) return failure(502, "The decision has no bank verification yet.");

  const account = obj(bank.account);
  const iban = str(account.iban);
  const financial = obj(bank.financial_data);

  return {
    status: 200,
    body: {
      session_id: id,
      status: str(bank.status) ?? str(decision.data.status),
      method: str(bank.method),
      ownership_result: str(obj(bank.ownership).result),
      institution: str(account.institution_name) ?? str(account.bank_name),
      account_last4: iban
        ? iban.replace(/\s+/g, "").slice(-4)
        : str(account.iban_last4),
      balances: financial.balances != null,
      transactions: financial.transactions != null,
      not_collected: Array.isArray(financial.not_collected)
        ? financial.not_collected.filter((v) => typeof v === "string")
        : [],
    },
  };
}
