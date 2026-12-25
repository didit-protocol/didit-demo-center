"use client";

import { useState } from "react";

type FooterGroup = {
  title: string;
  links: { href: string; label: string; tag?: string }[];
};

const groups: FooterGroup[] = [
  {
    title: "Products",
    links: [
      {
        href: "https://didit.me/identity-verification/",
        label: "Identity Verification",
      },
      {
        href: "https://didit.me/products/transaction-monitoring/",
        label: "Transaction Monitoring",
      },
      {
        href: "https://didit.me/authentication/",
        label: "Authentication",
        tag: "New",
      },
      {
        href: "https://didit.me/products/business-verification/",
        label: "Business verification",
      },
      {
        href: "https://didit.me/products/aml-screening/",
        label: "AML screening",
      },
      {
        href: "https://didit.me/products/location-verification/",
        label: "Location verification",
      },
      {
        href: "https://didit.me/products/bank-verification/",
        label: "Bank verification",
      },
      {
        href: "https://didit.me/open-banking/",
        label: "Open banking coverage",
      },
      {
        href: "https://didit.me/agents/",
        label: "Agents",
        tag: "Hot",
      },
      {
        href: "https://didit.me/products/investigator/",
        label: "Case management",
      },
      {
        href: "https://didit.me/products/workflow-orchestrator/",
        label: "Workflows",
      },
      {
        href: "https://didit.me/products/",
        label: "All products",
      },
      {
        href: "https://didit.me/pricing/",
        label: "Pricing",
      },
    ],
  },
  {
    title: "Solutions",
    links: [
      {
        href: "https://didit.me/solutions/full-kyc-onboarding/",
        label: "KYC onboarding",
      },
      {
        href: "https://didit.me/solutions/age-verification/",
        label: "Age verification",
      },
      {
        href: "https://didit.me/solutions/white-label-kyc/",
        label: "White-label KYC",
      },
      {
        href: "https://didit.me/solutions/ai-agent-identity/",
        label: "Identity for AI agents",
      },
      {
        href: "https://didit.me/solutions/account-takeover/",
        label: "Account takeover",
      },
      {
        href: "https://didit.me/solutions/bot-detection/",
        label: "Bot detection",
      },
      {
        href: "https://didit.me/solutions/",
        label: "All solutions",
      },
      {
        href: "https://didit.me/industries/",
        label: "All industries",
      },
    ],
  },
  {
    title: "Developers",
    links: [
      {
        href: "https://didit.me/developers/",
        label: "Developers",
      },
      {
        href: "https://didit.me/developers/mcp/",
        label: "MCP server",
        tag: "Hot",
      },
      {
        href: "https://didit.me/marketplace/",
        label: "Marketplace",
      },
      {
        href: "https://status.didit.me",
        label: "Status",
      },
    ],
  },
  {
    title: "Compliance",
    links: [
      {
        href: "https://didit.me/security-compliance/",
        label: "Trust center",
      },
      {
        href: "https://didit.me/compliance/eu-amlr/",
        label: "EU AMLR",
      },
      {
        href: "https://didit.me/compliance/dora/",
        label: "DORA",
      },
      {
        href: "https://didit.me/compliance/eu-ai-act/",
        label: "EU AI Act",
      },
      {
        href: "https://didit.me/compliance/dac7/",
        label: "DAC7",
      },
      {
        href: "https://didit.me/compliance/uk-mlr/",
        label: "UK MLR",
      },
      {
        href: "https://didit.me/compliance/",
        label: "All compliance",
      },
    ],
  },
  {
    title: "Company",
    links: [
      {
        href: "https://didit.me/about-us/",
        label: "About",
      },
      {
        href: "https://didit.me/success-stories/",
        label: "Customers",
      },
      {
        href: "https://didit.me/blog/",
        label: "Blog",
      },
      {
        href: "https://didit.me/academy/",
        label: "Academy",
      },
      {
        href: "https://didit.me/partners/",
        label: "Partners",
        tag: "New",
      },
      {
        href: "https://didit.me/brand/",
        label: "Brand",
      },
      {
        href: "https://didit.me/support/",
        label: "Support",
      },
      {
        href: "https://didit.me/get-a-demo/",
        label: "Talk to sales",
      },
    ],
  },
];

export function FooterGroups() {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <nav aria-label="Footer" className="ft-cols">
      {groups.map(({ title, links }) => (
        <div key={title} className={open === title ? "open" : undefined}>
          <p>{title}</p>
          <button
            aria-expanded={open === title}
            type="button"
            onClick={() => setOpen(open === title ? null : title)}
          >
            {title}
          </button>
          {links.map(({ href, label, tag }) => (
            <a key={href} href={href}>
              {label}
              {tag && " "}
              {tag && (
                <i className="nv-tag" data-k={tag.toLowerCase()}>
                  <span>{tag}</span>
                </i>
              )}
            </a>
          ))}
        </div>
      ))}
    </nav>
  );
}
