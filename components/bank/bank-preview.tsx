import { ArrowUpRight } from "lucide-react";

import { BankScreen } from "./bank-screen";

import { BANK_COUNTRIES, type BankAccess } from "@/lib/bank/config";
import { diditUrls } from "@/lib/didit/config";
import { DOC_PATHS, docs } from "@/lib/docs";
import { CodeBlock } from "@/components/product-demos/code-block";
import { HowItWorks } from "@/components/product-demos/parts";
import { PreviewGallery } from "@/components/product-demos/verification-preview";

const screens = [
  [
    "picker",
    "Choose a bank",
    "Bank selection screen with a searchable list of banks",
  ],
  [
    "accounts",
    "Select an account",
    "Two accounts with masked IBANs and the current account selected",
  ],
  [
    "verified",
    "Verify ownership",
    "Account linked with a matching account holder",
  ],
] as const;

export function BankPreview() {
  return (
    <PreviewGallery
      slides={screens.map(([, title], index) => ({
        title,
        artwork: (
          <div className="bk-screens">
            {screens.map(([id, , alt], i) => (
              <BankScreen
                key={id}
                label={index === i ? alt : undefined}
                position={["center", "right", "left"][(i - index + 3) % 3]}
                screen={id}
              />
            ))}
          </div>
        ),
      }))}
    />
  );
}

export function BankDetails({
  linkMode,
  access,
  country,
}: {
  linkMode: boolean;
  access: BankAccess;
  country: string;
}) {
  const alpha3 = BANK_COUNTRIES.find((item) => item.id === country)?.alpha3;
  const path = linkMode ? "/v3/bank/links/" : "/v3/session/";
  const body = linkMode
    ? {
        access,
        ...(alpha3 ? { country: alpha3 } : {}),
        data: ["accounts", "balances", "transactions"],
        end_user: { reference: "demo-user" },
        redirect_url: "https://example.com/bank",
        allowed_origins: ["https://example.com"],
        sandbox: { switches: [] },
      }
    : {
        workflow_id: "YOUR_WORKFLOW_ID",
        callback: "https://example.com/bank",
        callback_method: "both",
      };
  const request = [
    `curl -X POST ${diditUrls.api}${path}`,
    '  -H "x-api-key: $DIDIT_API_KEY"',
    '  -H "Content-Type: application/json"',
    `  -d '${JSON.stringify(body, null, 2)}'`,
  ].join(" \\\n");

  return (
    <>
      <HowItWorks
        steps={[
          {
            title: linkMode ? "Open Bank Link" : "Start the workflow",
            body: linkMode
              ? "Use the default settings or choose how long the bank connection should last."
              : "Follow the verification steps until you reach the bank check.",
          },
          {
            title: "Choose Test Bank",
            body: "Follow the sandbox prompts and select the account you want to share.",
          },
          {
            title: linkMode ? "Review the account" : "Review the decision",
            body: linkMode
              ? "Check the holder’s name, masked account number, balance and recent transactions."
              : "See the workflow decision and the results of each bank verification step.",
          },
        ]}
      />
      <section
        aria-labelledby="api-heading"
        className="pd-section pd-api"
        id="api-call"
        tabIndex={-1}
      >
        <div>
          <h2 id="api-heading">API example</h2>
          <p>
            {linkMode
              ? "Create a sandbox bank link on your server. This example follows your access and country settings."
              : "Create a verification session using the ID of a workflow that includes Bank Verification."}
          </p>
          <a
            className="pd-guide"
            href={docs(DOC_PATHS.bankLink)}
            rel="noreferrer"
            target="_blank"
          >
            Bank Link integration guide <ArrowUpRight aria-hidden size={16} />
          </a>
        </div>
        <div className="pd-code">
          <CodeBlock
            code={request}
            title={
              linkMode ? "Create a bank link · cURL" : "Create a session · cURL"
            }
          />
        </div>
      </section>
    </>
  );
}
