import { FooterGroups } from "./footer-groups";
import { ServiceStatus } from "./service-status";
import "@/styles/demos/demo-footer.css";

// Keep the website's complete footer directory in the server-rendered page.
// External destinations and deep links already include their origin and fragment.
const directory: {
  title: string;
  links: [label: string, href: string][];
}[] = [
  {
    title: "Products",
    links: [
      ["Products", "https://didit.me/products/"],
      ["ID verification", "https://didit.me/products/id-verification/"],
      ["NFC chip reading", "https://didit.me/products/nfc-verification/"],
      ["Liveness", "https://didit.me/products/passive-liveness/"],
      ["Face match 1:1", "https://didit.me/products/face-match-1to1/"],
      ["Face search 1:N", "https://didit.me/products/face-search-1ton/"],
      ["Proof of address", "https://didit.me/products/proof-of-address/"],
      ["Document AI", "https://didit.me/products/document-ai/"],
      ["Questionnaires", "https://didit.me/products/questionnaires/"],
      ["Database validation", "https://didit.me/products/database-validation/"],
      [
        "Non-document lookup",
        "https://didit.me/products/non-document-verification/",
      ],
      ["Phone verification", "https://didit.me/products/phone-verification/"],
      ["Email verification", "https://didit.me/products/email-verification/"],
      [
        "Device and IP analysis",
        "https://didit.me/products/device-ip-analysis/",
      ],
      [
        "Location verification",
        "https://didit.me/products/location-verification/",
      ],
      ["Bank verification", "https://didit.me/products/bank-verification/"],
      ["Open banking coverage", "https://didit.me/open-banking/"],
      ["National eIDs", "https://didit.me/products/digital-id-wallets/"],
      ["Free KYC", "https://didit.me/products/free-kyc/"],
      ["Reusable KYC", "https://didit.me/products/reusable-kyc/"],
      ["EU Digital Identity Wallet", "https://didit.me/eudi-wallet/"],
      [
        "People, data and digital identity",
        "https://didit.me/identity-verification/",
      ],
      [
        "Company registry checks",
        "https://didit.me/products/company-registry-checks/",
      ],
      [
        "Shareholders and UBOs",
        "https://didit.me/products/shareholders-and-ubos/",
      ],
      [
        "Officers and directors",
        "https://didit.me/products/officers-and-directors/",
      ],
      ["Company documents", "https://didit.me/products/company-documents/"],
      [
        "Company and officer screening",
        "https://didit.me/products/company-and-officer-screening/",
      ],
      ["Watchlist screening (AML)", "https://didit.me/products/aml-screening/"],
      ["Ongoing AML monitoring", "https://didit.me/products/aml-monitoring/"],
      [
        "Know the company and who owns it",
        "https://didit.me/products/business-verification/",
      ],
      ["Monitoring rules", "https://didit.me/products/monitoring-rules/"],
      ["Rule packs", "https://didit.me/products/rule-packs/"],
      ["Travel Rule", "https://didit.me/products/travel-rule/"],
      ["Wallet screening", "https://didit.me/products/wallet-screening/"],
      [
        "Watch every payment",
        "https://didit.me/products/transaction-monitoring/",
      ],
      ["Passkeys", "https://didit.me/products/passkeys/"],
      ["Selfie login", "https://didit.me/products/selfie-login/"],
      ["Bot protection", "https://didit.me/products/bot-protection/"],
      ["Device fingerprint", "https://didit.me/products/device-fingerprint/"],
      [
        "Biometric authentication",
        "https://didit.me/products/biometric-authentication/",
      ],
      ["Migrate your users", "https://docs.didit.me/authentication/migration/"],
      ["Sign users in without a password", "https://didit.me/authentication/"],
      ["Workflows", "https://didit.me/products/workflow-orchestrator/"],
      ["Investigator", "https://didit.me/products/investigator/"],
      ["Copilot (Ask Didit)", "https://didit.me/ai/"],
      ["White label", "https://didit.me/products/white-label/"],
      ["Standalone APIs", "https://didit.me/products/standalone-apis/"],
      ["Marketplace", "https://didit.me/marketplace/"],
      [
        "One console for every check",
        "https://didit.me/products/workflow-orchestrator/",
      ],
      ["See every price", "https://didit.me/pricing/"],
      ["All products", "https://didit.me/products/"],
      ["Pricing by check", "https://didit.me/pricing/"],
      ["ID verification", "https://didit.me/pricing/id-verification/"],
      [
        "Business verification",
        "https://didit.me/pricing/business-verification/",
      ],
      ["Database validation", "https://didit.me/pricing/database-validation/"],
      ["Phone verification", "https://didit.me/pricing/phone/"],
      ["National eIDs", "https://didit.me/pricing/digital-id-wallets/"],
      ["AML screening", "https://didit.me/products/aml-screening/"],
      ["Face match", "https://didit.me/products/face-match-1to1/"],
      ["Age estimation", "https://didit.me/solutions/age-verification/"],
      ["Platform", "https://didit.me/platform/"],
    ],
  },
  {
    title: "Solutions",
    links: [
      ["Solutions", "https://didit.me/solutions/"],
      ["By use case", "https://didit.me/solutions/"],
      [
        "Business onboarding and UBOs",
        "https://didit.me/products/business-verification/",
      ],
      ["Account takeover", "https://didit.me/solutions/account-takeover/"],
      [
        "Multi-account abuse",
        "https://didit.me/solutions/multi-account-abuse/",
      ],
      ["Proof of human", "https://didit.me/solutions/proof-of-human/"],
      [
        "Reusable identity",
        "https://didit.me/solutions/reusable-identity-once/",
      ],
      [
        "Crnogorski Telekom",
        "https://didit.me/blog/crnogorski-telekom-success-story/",
      ],
      ["By industry", "https://didit.me/industries/"],
      [
        "Fintech and payments",
        "https://didit.me/industries/identity-verification-fintech/",
      ],
      [
        "Crypto and Web3",
        "https://didit.me/industries/identity-verification-crypto/",
      ],
      ["iGaming", "https://didit.me/industries/identity-verification-igaming/"],
      [
        "Marketplaces",
        "https://didit.me/industries/identity-verification-marketplaces/",
      ],
      ["Banking", "https://didit.me/industries/identity-verification-banking/"],
      ["Telecom", "https://didit.me/industries/identity-verification-telecom/"],
      [
        "Mobility and delivery",
        "https://didit.me/industries/identity-verification-mobility/",
      ],
      [
        "Dating and social",
        "https://didit.me/industries/identity-verification-dating/",
      ],
      [
        "Adult content",
        "https://didit.me/industries/identity-verification-adult-content/",
      ],
      [
        "Built for regulated and high-volume teams",
        "https://didit.me/industries/",
      ],
      ["By regulation", "https://didit.me/compliance/"],
      ["EU AMLR", "https://didit.me/compliance/eu-amlr/"],
      ["eIDAS 2.0 and EUDI Wallet", "https://didit.me/eudi-wallet/"],
      ["MiCA", "https://didit.me/solutions/mica-crypto-user-verification/"],
      ["UK Online Safety Act", "https://didit.me/solutions/age-verification/"],
      [
        "ISO/IEC 27566-1 age assurance",
        "https://didit.me/solutions/age-verification/#iso-27566",
      ],
      ["PSD3", "https://didit.me/solutions/psd3-sca/"],
      ["DORA", "https://didit.me/compliance/dora/"],
      ["EU AI Act", "https://didit.me/compliance/eu-ai-act/"],
      ["UK MLR", "https://didit.me/compliance/uk-mlr/"],
      ["What each rule asks of you", "https://didit.me/compliance/"],
      ["All solutions", "https://didit.me/solutions/"],
      ["All industries", "https://didit.me/industries/"],
      ["By country", "https://didit.me/solutions/countries/"],
      ["EUDI wallet", "https://didit.me/eudi-wallet/"],
      ["Compare Didit", "https://didit.me/switch/"],
    ],
  },
  {
    title: "Agents and developers",
    links: [
      ["Agents", "https://didit.me/agents/"],
      ["Connect your agent", "https://didit.me/developers/mcp/"],
      ["Other MCP clients", "https://didit.me/developers/mcp/#other-clients"],
      ["MCP server overview", "https://didit.me/developers/mcp/"],
      ["Build with your agent", "https://didit.me/developers/"],
      ["One-prompt integration", "https://didit.me/developers/#prompt"],
      ["Agent skills", "https://didit.me/developers/mcp/#agent-skills"],
      ["llms.txt", "https://didit.me/llms.txt"],
      ["Integrate in one prompt", "https://didit.me/developers/"],
      ["Agents inside Didit", "https://didit.me/agents/"],
      ["Copilot", "https://didit.me/ai/"],
      ["Know your agent", "https://didit.me/solutions/ai-agent-identity/"],
      ["Agents that work for your team", "https://didit.me/agents/"],
      ["Agents overview", "https://didit.me/agents/"],
      ["Developers", "https://didit.me/developers/"],
      ["Build", "https://didit.me/developers/"],
      ["SDKs for web and mobile", "https://docs.didit.me/integration/sdks/"],
      ["Webhooks", "https://docs.didit.me/integration/webhooks/"],
      ["API keys and scopes", "https://docs.didit.me/console/api-keys/"],
      ["Sandbox", "https://docs.didit.me/integration/sandbox-testing/"],
      ["Free, with a daily allowance", "https://docs.didit.me"],
      ["Ship", "https://didit.me/developers/"],
      ["Demo center", "https://didit.me/demos/"],
      ["Status", "https://status.didit.me"],
      ["See a check run", "https://didit.me/demos/"],
      ["Integrations", "https://didit.me/marketplace/"],
      ["Plugins and no-code", "https://didit.me/marketplace/#plugins"],
      ["Add data sources", "https://didit.me/marketplace/"],
      ["Developers home", "https://didit.me/developers/"],
      ["SDKs", "https://docs.didit.me/integration/sdks/"],
      ["Overview", "https://didit.me/developers/"],
      ["Demos", "https://didit.me/demos/"],
    ],
  },
  {
    title: "Coverage",
    links: [
      ["Coverage", "https://didit.me/solutions/countries/"],
      ["Countries and territories", "https://didit.me/solutions/countries/"],
      ["Supported documents", "https://didit.me/supported-documents/"],
      [
        "220+ countries and territories",
        "https://didit.me/solutions/countries/",
      ],
      ["India", "https://didit.me/solutions/countries/india/"],
      ["Brazil", "https://didit.me/solutions/countries/brazil/"],
      ["Mexico", "https://didit.me/solutions/countries/mexico/"],
      ["United States", "https://didit.me/solutions/countries/united-states/"],
      [
        "United Kingdom",
        "https://didit.me/solutions/countries/united-kingdom/",
      ],
      ["Spain", "https://didit.me/solutions/countries/spain/"],
      ["Germany", "https://didit.me/solutions/countries/germany/"],
      ["France", "https://didit.me/solutions/countries/france/"],
      ["Italy", "https://didit.me/solutions/countries/italy/"],
      ["Portugal", "https://didit.me/solutions/countries/portugal/"],
      ["Colombia", "https://didit.me/solutions/countries/colombia/"],
      ["Australia", "https://didit.me/solutions/countries/australia/"],
    ],
  },
  {
    title: "Trust and compliance",
    links: [
      ["Trust", "https://didit.me/security-compliance/"],
      ["Trust center", "https://didit.me/security-compliance/"],
      ["Compliance guides", "https://didit.me/compliance/"],
      ["Legal", "https://didit.me/terms/"],
      ["Sub-processors", "https://didit.me/terms/sub-processors/"],
      [
        "Vulnerability disclosure",
        "https://didit.me/trust/vulnerability-disclosure/",
      ],
      ["Certifications and documents", "https://didit.me/security-compliance/"],
      ["All guides", "https://didit.me/compliance/"],
      ["Privacy", "https://didit.me/terms/privacy-policy/"],
      ["Terms", "https://didit.me/terms/"],
      ["Cookies", "https://didit.me/terms/cookies/"],
      ["Data processing", "https://didit.me/terms/business/"],
    ],
  },
  {
    title: "Company",
    links: [
      ["Resources", "https://didit.me/resources/"],
      ["Learn", "https://didit.me/blog/"],
      ["Academy", "https://didit.me/academy/"],
      ["Help center", "https://help.didit.me"],
      ["Support", "https://didit.me/support/"],
      ["Short video lessons", "https://didit.me/academy/"],
      ["What is Didit?", "https://didit.me/academy/what-is-didit/"],
      [
        "Build your first verification flow",
        "https://didit.me/academy/build-your-first-verification-flow/",
      ],
      [
        "How to read a verification result",
        "https://didit.me/academy/read-a-verification-result/",
      ],
      ["Company", "https://didit.me/about-us/"],
      ["Manifesto", "https://didit.me/manifesto/"],
      ["Partners", "https://didit.me/partners/"],
      ["Brand", "https://didit.me/brand/"],
      ["Why we build Didit", "https://didit.me/manifesto/"],
      ["All resources", "https://didit.me/resources/"],
    ],
  },
];

function FooterDirectory() {
  return (
    <details className="ft-all">
      <summary className="ft-all-sum">
        All links{" "}
        <svg aria-hidden="true" viewBox="0 0 10 6">
          <path d="M1 1l4 4 4-4" />
        </svg>
      </summary>
      <div className="ln-wrap ft-all-panel">
        <div className="ft-all-grid">
          {directory.map(({ title, links }) => (
            <div key={title} className="ft-all-col">
              <p>{title}</p>
              {links.map(([label, href]) => (
                <a key={label + href} href={href}>
                  {label}
                </a>
              ))}
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}

export function DemoFooter() {
  return (
    <div className="didit-demo-footer">
      <footer aria-label="Footer" className="ln-sec ft">
        <div className="ln-wrap ft-top">
          <div className="ft-brand">
            <img
              alt="Didit"
              height="24"
              loading="lazy"
              src="/demos/didit-logo.svg"
              width="66"
            />
            <p className="ft-close">Infrastructure for identity and fraud</p>
            <p className="ft-certs">
              SOC 2 · ISO 27001 · iBeta PAD Level 2 · GDPR ·{" "}
              <a href="https://didit.me/compliance/eu-mica/">MiCA</a> ·{" "}
              <a href="https://didit.me/compliance/eu-amld6/">AMLD6</a> ·{" "}
              <a href="https://didit.me/compliance/dora/">DORA</a>-aligned
            </p>
            <p className="ft-para">
              Recognised by Spain&apos;s Tesoro, Banco de España and SEPBLAC as
              safer than in-person verification.{" "}
              <a
                className="ln-link"
                href="https://didit.me/security-compliance/"
              >
                Read the report
                <svg aria-hidden="true" className="ln-arr" viewBox="0 0 16 10">
                  <path className="ln-arr-shaft" d="M2 5h11" />
                  <path className="ln-arr-head" d="M6 1l4 4-4 4" />
                </svg>
              </a>
            </p>
            <p className="ft-meta">
              San Francisco, USA · Headquarters
              <br />
              <a href="mailto:hello@didit.me">hello@didit.me</a>
            </p>
            <div className="ft-proofs">
              <a
                aria-label="Ranked 1st of 67 algorithms on the NIST age estimation leaderboard. See the results"
                className="ft-g2"
                href="https://didit.me/blog/didit-nist-age-estimation/"
              >
                <svg
                  aria-hidden="true"
                  className="ft-nist"
                  viewBox="0 -0.4 646 170.7"
                >
                  <path
                    d="M45 0C20 0 0 20 0 45v125h40V45c0-4 5-6 8.5-3.5l104.9 115.1c29 29 77 8 77-31V-.4h-40v126c0 4-5 6-8.3 3.5L77.6 14.1c-10-10-18-14-32.5-14M250.2 0v125a45 45 0 0 0 45 45H463a52.5 52.5 0 0 0 0-105H357.8a12.5 12.5 0 0 1 0-25h177.5v130h40V40h70V0H357.8a52.5 52.5 0 0 0 0 105h105a12.5 12.5 0 0 1 0 25H295.3a5 5 0 0 1-5-5V0z"
                    fill="currentColor"
                  />
                </svg>
                <span>
                  <b>1st</b>
                  <em>of 67 algorithms</em>
                </span>
                <small>Age estimation leaderboard</small>
              </a>
              <a
                aria-label="Rated 4.9 out of 5 on G2. Read the reviews"
                className="ft-g2"
                href="https://www.g2.com/sellers/didit-ed4c10e7-7269-4a76-b171-3facfce4f5ee"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path
                    d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24Zm.122 5.143c.45 0 .9.044 1.342.132l-1.342 2.806C9.962 8.08 8.203 9.84 8.203 12s1.76 3.92 3.92 3.92c.937 0 1.844-.338 2.553-.951l1.483 2.572A6.856 6.856 0 0 1 5.266 12a6.856 6.856 0 0 1 6.856-6.856Zm3.498.49a1.262 1.262 0 0 1 .026 0c.427 0 .792.113 1.101.34.31.229.466.546.466.946 0 .639-.36 1.03-1.035 1.376l-.377.191c-.403.204-.602.385-.657.706h2.05v.85h-3.101v-.144c0-.526.103-.96.314-1.306.211-.345.576-.65 1.102-.917l.242-.117c.427-.216.538-.401.538-.625 0-.266-.228-.458-.6-.458-.44 0-.773.228-1.004.694l-.592-.595c.13-.279.338-.502.619-.675a1.7 1.7 0 0 1 .908-.266Zm-2.094 5.388h3.394l1.697 2.937-1.697 2.94-1.697-2.94H11.83l1.696-2.937Z"
                    fill="#FF492C"
                  />
                </svg>
                <span>
                  <b>4.9</b>
                  <i className="ft-stars" />
                </span>
                <small>out of 5 on G2</small>
              </a>
            </div>
          </div>
          <FooterGroups />
        </div>
        <div className="ft-bot">
          <div className="ln-wrap ft-bot-in">
            <span>© {new Date().getFullYear()} Didit</span>
            <ServiceStatus footer />
            <nav aria-label="Legal" className="ft-legal">
              <a href="https://didit.me/terms/privacy-policy/">Privacy</a>
              <a href="https://didit.me/terms/">Terms</a>
              <a href="https://didit.me/terms/cookies/">Cookies</a>
              <a href="https://didit.me/terms/sub-processors/">
                Sub-processors
              </a>
              <a href="https://didit.me/llms.txt">llms.txt</a>
              <a href="https://claude.ai/directory/didit" rel="noopener">
                Add to Claude
              </a>
            </nav>
            <FooterDirectory />
            <nav aria-label="Social" className="ft-social">
              <a
                aria-label="Didit on LinkedIn"
                href="https://www.linkedin.com/company/91001155"
              >
                LinkedIn
              </a>
              <a aria-label="Didit on X" href="https://x.com/didit">
                X
              </a>
              <a
                aria-label="Didit on YouTube"
                href="https://www.youtube.com/@getdidit"
              >
                YouTube
              </a>
              <a
                aria-label="Didit on GitHub"
                href="https://github.com/didit-protocol"
              >
                GitHub
              </a>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
