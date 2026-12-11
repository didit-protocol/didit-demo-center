import { Banknote, Building2, ListChecks, ShieldCheck } from "lucide-react";

export interface BankTransaction {
  id: string;
  date: string | null;
  description: string;
  direction: "debit" | "credit";
  amount: string;
  currency: string | null;
}

export interface BankAccount {
  id: string;
  name: string | null;
  type: string | null;
  currency: string | null;
  iban_last4: string | null;
  holder_name: string | null;
  balances_unavailable: boolean;
  transactions_unavailable: boolean;
  balances: { type: string | null; amount: string; currency: string | null }[];
  transactions: BankTransaction[];
}

export interface WorkflowStep {
  status: string | null;
  method: string | null;
  ownership_result: string | null;
  institution: string | null;
  account: string | null;
  collected: string[];
  not_collected: string[];
}

export interface WorkflowResult {
  status: string | null;
  steps: WorkflowStep[];
}

const METHOD_LABEL: Record<string, string> = {
  open_banking: "Bank sign-in",
  account_lookup: "Account check",
  microdeposits: "Micro-deposits",
  statement: "Statement upload",
  none: "Continued without a bank",
};

function StepRows({ step }: { step: WorkflowStep }) {
  const rows: [string, string][] = [
    ["Decision", step.status ?? "Unknown"],
    ["Method", METHOD_LABEL[step.method ?? ""] ?? step.method ?? "Not evaluated"],
    ["Ownership", step.ownership_result ?? "Not available"],
    [
      "Account",
      [step.institution, step.account].filter(Boolean).join(" · ") || "Not shared",
    ],
    [
      "Financial data",
      [
        step.collected.length ? `Collected: ${step.collected.join(", ")}` : null,
        step.not_collected.length ? `Not collected: ${step.not_collected.join(", ")}` : null,
      ]
        .filter(Boolean)
        .join(" · ") || "None returned",
    ],
  ];

  return (
    <dl className="bk-wf">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The decision of one workflow run: every Bank Verification step that ran. */
export function BankWorkflowResult({ result }: { result: WorkflowResult }) {
  return (
    <div className="bk-result" data-testid="bank-workflow-result">
      <p className="bk-notice">
        Session status: <b>{result.status ?? "Unknown"}</b>
      </p>
      {result.steps.length === 0 ? (
        <p className="bk-none">Bank verification did not run.</p>
      ) : (
        result.steps.map((step, index) => (
          <section key={index} className="bk-inst">
            {result.steps.length > 1 ? <b>Bank verification {index + 1}</b> : null}
            <StepRows step={step} />
          </section>
        ))
      )}
    </div>
  );
}

export interface BankConnection {
  id: string;
  access: string | null;
  institution: { name: string; country: string | null; logo_url: string | null };
  accounts: BankAccount[];
}

const WILL_SHOW = [
  { icon: ShieldCheck, title: "Verified holder", body: "The name the bank holds for the account." },
  { icon: Building2, title: "Connected institutions", body: "One or several banks, each with its own accounts." },
  { icon: Banknote, title: "Accounts and balances", body: "Masked IBANs, types and current balances." },
  { icon: ListChecks, title: "Recent transactions", body: "The latest movements on every account." },
];

export function BankEmpty() {
  return (
    <div className="bk-empty" data-testid="bank-empty">
      <b>Nothing connected yet</b>
      <p>Connect a bank account and this is what Didit returns:</p>
      <ul>
        {WILL_SHOW.map(({ icon: Icon, title, body }) => (
          <li key={title}>
            <span className="bk-ico">
              <Icon aria-hidden size={18} />
            </span>
            <span>
              <b>{title}</b>
              <small>{body}</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BankSyncing() {
  return (
    <div aria-busy="true" className="bk-sync" data-testid="bank-syncing">
      <b>Syncing your bank data</b>
      {[0, 1, 2].map((row) => (
        <div key={row} className="bk-sync-row">
          <i className="bk-skel-ring is-sm" />
          <span>
            <i className="bk-skel-line is-w60" />
            <i className="bk-skel-line is-w40" />
          </span>
        </div>
      ))}
    </div>
  );
}

function amount(value: string, currency: string | null) {
  return `${value}${currency ? ` ${currency}` : ""}`;
}

function accountLabel(account: BankAccount) {
  const type = (account.type ?? "account").replace(/_/g, " ");

  return `${account.name ?? type}${account.iban_last4 ? ` · •••• ${account.iban_last4}` : ""}`;
}

export function BankConnected({ connections }: { connections: BankConnection[] }) {
  const accounts = connections.flatMap((item) => item.accounts);
  const names = new Set(accounts.map((account) => account.holder_name));
  // One shared heading only when every account names the same holder.
  const holder =
    accounts.length > 0 && names.size === 1 && accounts[0].holder_name
      ? accounts[0].holder_name
      : null;
  const shared = holder !== null;

  return (
    <div className="bk-result" data-testid="bank-result">
      <div className="bk-holder">
        <ShieldCheck aria-hidden size={18} />
        <span>
          <small>{shared ? "Verified holder" : "Holders"}</small>
          <b>{holder ?? "Shown on each account"}</b>
        </span>
        <em>
          {connections.length} {connections.length === 1 ? "connection" : "connections"}
        </em>
      </div>
      {connections.map((connection) => (
        <section key={connection.id} className="bk-inst">
          <header>
            <span className="bk-logo">
              {connection.institution.logo_url ? (
                <img alt="" src={connection.institution.logo_url} />
              ) : (
                connection.institution.name.slice(0, 1)
              )}
            </span>
            <span>
              <b>{connection.institution.name}</b>
              <small>
                {[connection.institution.country, connection.access === "ongoing" ? "Ongoing access" : "One-time"]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
          </header>
          {connection.accounts.length === 0 ? (
            <p className="bk-none">No accounts were shared.</p>
          ) : null}
          {connection.accounts.map((account) => (
            <div key={account.id} className="bk-acct">
              <div className="bk-acct-h">
                <span>
                  <b>{accountLabel(account)}</b>
                  <small>
                    {(account.type ?? "account").replace(/_/g, " ")}
                    {shared ? "" : ` · ${account.holder_name ?? "Holder not shared"}`}
                  </small>
                </span>
                <strong>
                  {account.balances_unavailable ? (
                    <span className="bk-unavail">Balance unavailable</span>
                  ) : account.balances[0] ? (
                    amount(account.balances[0].amount, account.balances[0].currency)
                  ) : (
                    "No balance"
                  )}
                </strong>
              </div>
              {account.transactions_unavailable ? (
                <p className="bk-none bk-unavail">Transactions could not be loaded.</p>
              ) : account.transactions.length ? (
                <ul className="bk-tx">
                  {account.transactions.map((row) => (
                    <li key={row.id}>
                      <span>
                        <b>{row.description}</b>
                        <small>{row.date ?? ""}</small>
                      </span>
                      <span className={row.direction === "credit" ? "is-in" : undefined}>
                        {amount(row.amount, row.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="bk-none">No transactions yet.</p>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
