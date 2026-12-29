import type { StepId } from "@/lib/didit/config";

import { ChevronDown } from "lucide-react";

import { WebsiteDots } from "@/components/hub/website-dots";
import { STEPS } from "@/lib/didit/config";

type Guide = {
  steps: Record<StepId, [string, string]>;
  rules: string[];
};

const consoleStep: [string, string] = [
  "Review the decisions",
  "Open the console to follow the checks and review the rules behind each decision.",
];

const guides: Record<string, Guide> = {
  alder: {
    steps: {
      signup: [
        "Open a bank account",
        "Fill in the Alder form. Didit checks the device at sign-up and verifies your identity before payments are enabled.",
      ],
      verify: [
        "Verify your identity",
        "Use an ID and a selfie to complete the identity and AML checks for your Alder account.",
      ],
      transact: [
        "Send a payment",
        "Try a transfer to a new payee for €5,000 or more to trigger an extra identity check.",
      ],
      fraud: [
        "Test a suspicious sign-in",
        "Try signing in without the account’s passkey to see how Alder handles a takeover attempt.",
      ],
      console: consoleStep,
    },
    rules: [
      "Payments require an approved identity check.",
      "Sending €5,000 or more to a new payee requires a selfie.",
      "A sign-in without the passkey is blocked.",
    ],
  },
  aurora: {
    steps: {
      signup: [
        "Join Aurora Play",
        "Select Sign up in the lobby. Didit checks your device and verifies your age before your first bet.",
      ],
      verify: [
        "Check your age",
        "Complete the age check with a selfie to unlock play. Your result will appear in the live feed.",
      ],
      transact: [
        "Try a deposit",
        "Open the cashier and bring your deposits to €2,000 to see the ID check.",
      ],
      fraud: [
        "Test the bonus limit",
        "Claim the welcome offer, then open a second account on the same device to test the bonus rule.",
      ],
      console: consoleStep,
    },
    rules: [
      "Players must pass an age check before betting.",
      "Deposits totaling €2,000 in 30 days require an ID check.",
      "Only one welcome bonus is allowed per device.",
    ],
  },
  northmarket: {
    steps: {
      signup: [
        "Open your shop",
        "Choose a shop name and seller type. Didit checks the device when you register as a seller.",
      ],
      verify: [
        "Verify the business",
        "Start the business check in the seller hub. See what Northmarket needs before it releases a payout.",
      ],
      transact: [
        "Place an order",
        "Switch to the buyer’s checkout and place an order over €1,000 to trigger an age check.",
      ],
      fraud: [
        "Try a second shop",
        "Open another shop on this device to see why Northmarket pauses the second registration.",
      ],
      console: consoleStep,
    },
    rules: [
      "Business verification comes before the first payout.",
      "Orders over €1,000 require a buyer age check.",
      "A second shop on the same device is paused for review.",
    ],
  },
  kestrel: {
    steps: {
      signup: [
        "Create a Kestrel account",
        "Enter your email and country. Didit checks your device at sign-up and your identity before the first deposit.",
      ],
      verify: [
        "Verify your identity",
        "Complete an ID check and a selfie to see identity verification and AML screening in one session.",
      ],
      transact: [
        "Screen a crypto deposit",
        "Try a deposit to screen the sending wallet, then withdraw to see the Travel Rule check.",
      ],
      fraud: [
        "Try a flagged wallet",
        "Choose the sanctioned wallet to see how Kestrel blocks a withdrawal before funds move.",
      ],
      console: consoleStep,
    },
    rules: [
      "An identity check is required before deposits.",
      "Didit screens each deposit’s source wallet.",
      "Travel Rule withdrawals require a selfie. Sanctioned wallets are blocked.",
    ],
  },
};

export function IndustryGuide({ app, step }: { app: string; step: StepId }) {
  const guide = guides[app];
  const [title, body] = guide.steps[step];
  const number = STEPS.findIndex((item) => item.id === step) + 1;

  return (
    <section aria-label="Demo guide" className="dx-guide">
      <WebsiteDots />
      <div aria-live="polite">
        <span className="dx-count">
          Step {number} of {STEPS.length}
        </span>
        <h2>{title}</h2>
        <p>{body}</p>
      </div>
      <details>
        <summary>
          Demo rules <ChevronDown aria-hidden size={14} />
        </summary>
        <ul>
          {guide.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
