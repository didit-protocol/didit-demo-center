/**
 * The 18 product demos of demos.didit.me, in the order of the hub's grid:
 * 10 live (a real session on the demo application) and 8 samples (a fixture
 * decision; nothing is sent), the same split as the website's /demos.
 *
 * Live demos keep the workflows they always ran. The ones an industry demo
 * also uses come from that demo's config, so there is one id per workflow.
 *
 * No `@/` imports: `npm test` loads it straight from Node.
 */

import {
  ACCS_ESTIMATION_WORKFLOW_ID,
  ACCS_VERIFICATION_WORKFLOW_ID,
} from "../accs-workflows";
import { pick } from "../didit/config";
import { alder, auroraPlay, kestrel } from "../didit/demos";

import {
  EXAMPLE_WORKFLOW_ID,
  type ProductDemo,
  defineProductDemo,
} from "./define";

export const coreKyc = defineProductDemo({
  id: "core-kyc",
  legacyId: "core-kyc",
  family: "identity",
  area: "Onboarding",
  mode: "live",
  preview: ["full-kyc-onboarding"],
  title: "Core KYC",
  blurb: "Scan an ID, check liveness and match the selfie to the ID photo.",
  description:
    "Core KYC demo: scan an ID and take a selfie on the Didit sandbox. The document is read and checked, passive liveness runs and the face is matched to the ID.",
  lede: "Scan an ID and take a selfie to see how Didit checks the document and matches your face to the ID photo.",
  icon: "id-scan",
  glyph: "identity",
  workflow: auroraPlay.workflows.kyc,
  time: { short: "1 min", long: "About a minute" },
  check: "Core KYC",
  steps: [
    {
      title: "Have your ID ready",
      body: "Use a passport, national ID card or driving licence.",
    },
    {
      title: "Scan your ID and take a selfie",
      body: "Use this device or scan the code to continue on your phone.",
    },
    {
      title: "See the decision",
      body: "Review the document checks and face match in the console.",
    },
  ],
  tags: [
    "ID verification",
    "Passive liveness",
    "Face match 1:1",
    "IP analysis",
  ],
  docsPath: "core-technology/id-verification/overview",
});

export const kycAndAml = defineProductDemo({
  id: "kyc-and-aml",
  legacyId: "kyc-aml",
  family: "identity",
  area: "Onboarding",
  mode: "live",
  preview: ["full-kyc-onboarding", "aml-screening"],
  title: "KYC and AML",
  blurb:
    "Verify an identity and screen for sanctions, political exposure and adverse media.",
  description:
    "KYC and AML demo: Didit Core KYC with an ID and a selfie, then the person on the ID is screened against sanctions, PEP and adverse media with no extra step.",
  lede: "Verify your identity with an ID and a selfie. Didit screens the name on your ID for sanctions, political exposure and adverse media.",
  icon: "aml-screening",
  glyph: "txn",
  // The KYC and AML onboarding workflow the Alder demo runs.
  workflow: alder.workflows.onboarding,
  time: { short: "2 min", long: "About 2 minutes" },
  check: "KYC and AML",
  steps: [
    {
      title: "Choose an ID",
      body: "Use a passport, national ID card or driving licence with a clear portrait.",
    },
    {
      title: "Scan your ID and take a selfie",
      body: "Didit screens the name on your ID in the background.",
    },
    {
      title: "See the decision",
      body: "Review the identity checks and screening results in the console.",
    },
  ],
  tags: ["ID verification", "Liveness", "Face match 1:1", "AML screening"],
  docsPath: "core-technology/aml-screening/overview",
});

export const liveness = defineProductDemo({
  id: "liveness",
  legacyId: "liveness",
  family: "identity",
  area: "Biometrics",
  mode: "live",
  preview: ["liveness"],
  title: "Liveness",
  blurb: "Take a selfie to see how Didit detects a live person.",
  description:
    "Liveness demo: one selfie and nothing else. Didit passive liveness tells a real, present person from a photo, a screen, a mask or an injected video.",
  lede: "Take one selfie to see how Didit checks for a live person without asking you to move or turn your head.",
  icon: "liveness",
  glyph: "data",
  workflow: pick(
    "b5d5523f-bd45-4aa3-9ec5-0490172a22c1",
    "8aa86809-5156-4a73-8b09-cb3d6f882d27",
  ),
  time: { short: "30 s", long: "About 30 seconds" },
  check: "Liveness",
  steps: [
    {
      title: "Find good lighting",
      body: "Face the light and keep your whole face in view.",
    },
    {
      title: "Take a selfie",
      body: "Use this device or scan the code with your phone.",
    },
    {
      title: "See the decision",
      body: "Review the liveness score and checks in the console.",
    },
  ],
  tags: ["Passive liveness", "IP analysis"],
  docsPath: "core-technology/liveness/overview",
});

export const adaptiveAge = defineProductDemo({
  id: "adaptive-age-check",
  legacyId: "age",
  family: "identity",
  area: "Age assurance",
  mode: "live",
  preview: ["age-estimation", "age-verification"],
  title: "Adaptive age check",
  blurb:
    "Start with a selfie. Show ID only if the estimate is close to the age limit.",
  description:
    "Adaptive age check demo: Didit estimates the age from a selfie, passes or declines clear cases at once and asks for an ID only inside the buffer zone.",
  lede: "Didit estimates your age from a selfie and asks for ID only if the estimate is close to the age limit.",
  icon: "age-estimation-18",
  glyph: "identity",
  workflow: auroraPlay.workflows.age,
  time: { short: "1 min", long: "About a minute" },
  check: "Age check",
  steps: [
    {
      title: "Allow camera access",
      body: "You can use this device or continue on your phone.",
    },
    {
      title: "Take a selfie",
      body: "Scan an ID only if the estimate is close to the limit.",
    },
    {
      title: "See the decision",
      body: "Review the estimate and whether the flow asked for an ID.",
    },
  ],
  tags: ["Age estimation", "ID verification", "IP analysis"],
  docsPath: "core-technology/age-estimation/overview",
});

export const ageEstimation = defineProductDemo({
  id: "age-estimation",
  legacyId: "accs-estimation",
  family: "identity",
  area: "Age assurance",
  mode: "live",
  preview: ["age-estimation"],
  title: "Age estimation, ISO 27566",
  blurb: "Review an age estimate and liveness result in the console.",
  description:
    "Age estimation demo: take one selfie and Didit passive liveness confirms a live person and shows an estimated age in years, with no document or identity.",
  lede: "See your estimated age and liveness result from a single selfie. You won’t need an ID.",
  icon: "age-estimation-18",
  glyph: "identity",
  workflow: ACCS_ESTIMATION_WORKFLOW_ID,
  time: { short: "30 s", long: "About 30 seconds" },
  check: "Age estimation",
  steps: [
    {
      title: "Face the camera",
      body: "Find even light and remove anything covering your face.",
    },
    {
      title: "Take a selfie",
      body: "Use this device or scan the code with your phone.",
    },
    {
      title: "See the decision",
      body: "Review the estimated age and liveness result in the console.",
    },
  ],
  tags: ["Age estimation", "Passive liveness"],
  docsPath: "core-technology/age-estimation/overview",
});

export const ageVerification = defineProductDemo({
  id: "age-verification",
  legacyId: "accs-verification",
  family: "identity",
  area: "Age assurance",
  mode: "live",
  preview: ["age-verification"],
  title: "Age verification, ISO 27566",
  blurb: "Use an ID and selfie to prove you meet an age requirement.",
  description:
    "Age verification demo: scan an ID and take a selfie. Didit reads the date of birth, matches the face to the ID portrait and shows the age in the decision.",
  lede: "Scan an ID and take a selfie to see how Didit matches your face and checks your date of birth against an age limit.",
  icon: "id-scan",
  glyph: "data",
  workflow: ACCS_VERIFICATION_WORKFLOW_ID,
  time: { short: "1 min", long: "About a minute" },
  check: "Age verification",
  steps: [
    {
      title: "Choose an ID",
      body: "Use a document that shows your date of birth and photo.",
    },
    {
      title: "Scan your ID and take a selfie",
      body: "Use this device or scan the code with your phone.",
    },
    {
      title: "See the decision",
      body: "Review the age-limit result and checks in the console.",
    },
  ],
  tags: ["ID verification", "Passive liveness", "Face match 1:1"],
  docsPath: "core-technology/age-estimation/overview",
});

export const proofOfAddress = defineProductDemo({
  id: "proof-of-address",
  legacyId: "poa",
  family: "identity",
  area: "Documents",
  mode: "live",
  preview: ["proof-of-address"],
  title: "Proof of address",
  blurb:
    "Check a utility bill or bank statement for a valid address and signs of tampering.",
  description:
    "Proof of address demo: upload a utility bill or bank statement and see the Didit decision with the document type and whether the address check passed.",
  lede: "Upload a utility bill or bank statement to see how Didit checks the document and reads your address, the issuer and the date.",
  icon: "proof-of-address",
  glyph: "identity",
  workflow: pick(
    "94f9c776-4362-488e-93ff-9dd2921af3f2",
    "016aa374-1672-4f57-a227-3fa750a6977c",
  ),
  time: { short: "1 min", long: "About a minute" },
  check: "Proof of address",
  steps: [
    {
      title: "Find a recent bill or statement",
      body: "Make sure your full name, address and the issue date are visible.",
    },
    {
      title: "Upload a document",
      body: "Choose a photo or PDF of a recent bill or statement.",
    },
    {
      title: "See the decision",
      body: "Review the extracted address and document checks in the console.",
    },
  ],
  tags: ["Proof of address", "IP analysis"],
  docsPath: "core-technology/proof-of-address/overview",
});

export const questionnaires = defineProductDemo({
  id: "questionnaires",
  legacyId: "questionnaires",
  family: "identity",
  area: "Declarations",
  mode: "live",
  preview: ["questionnaires"],
  title: "Questionnaires",
  blurb: "Ask about risk or the source of funds during verification.",
  description:
    "Questionnaires demo preview: how Didit asks source of funds or PEP questions inside a verification session. This demo cannot be started yet.",
  lede: "Preview how people answer questions about their source of funds or public roles during verification.",
  icon: "questionnaires",
  glyph: "identity",
  // Not published on the demo application yet; the page says so.
  workflow: null,
  time: { short: "2 min", long: "About 2 minutes" },
  check: "Questionnaire",
  steps: [
    {
      title: "Review the flow",
      body: "See where questions can appear during verification.",
    },
    {
      title: "Explore the questions",
      body: "Answers can determine which question comes next.",
    },
    {
      title: "Review the outcome",
      body: "See how answers can accompany the verification decision.",
    },
  ],
  tags: ["Questionnaires", "ID verification"],
  docsPath: "core-technology/questionnaires/overview",
});

export const faceSearch = defineProductDemo({
  id: "face-search",
  legacyId: "face-search",
  family: "identity",
  area: "Biometrics",
  mode: "sample",
  preview: ["face-search-1ton"],
  title: "Face search 1:N",
  blurb: "See how a selfie can reveal duplicate accounts.",
  description:
    "Face search 1:N demo: a sample Didit decision that searches a new selfie against every face your application approved or blocked, to catch duplicates.",
  lede: "See how Didit compares one selfie with approved and blocked faces, then reports a match on the blocklist.",
  icon: "face-search",
  glyph: "data",
  industry: null,
  steps: [
    {
      title: "Read the request",
      body: "The sample request includes a selfie and the lists to search.",
    },
    {
      title: "See the matches",
      body: "The closest match is on the blocklist.",
    },
    {
      title: "Review the response",
      body: "See how the match and its similarity score appear in the response.",
    },
  ],
  tags: ["Face search 1:N", "Blocklist"],
  fixture: {
    ref: "FS-30417",
    headline: "Match on the blocklist",
    verdict: "declined",
    score: { label: "Top similarity", value: "97.8 / 100" },
    rules: [
      {
        state: "declined",
        title: "Blocklisted face",
        detail: "similarity 97.8",
      },
      { state: "passed", title: "Approved users", detail: "no other account" },
      {
        state: "passed",
        title: "Liveness of the selfie",
        detail: "passive, passed",
      },
    ],
    request: {
      method: "POST",
      path: "/v3/face-search/",
      body: "user_image=@selfie.jpg  search_type=blocklisted_or_approved  vendor_data=user-8821",
    },
    response:
      '{ "status": "Declined", "total_matches": 1, "matches": [{ "similarity_percentage": 97.8, "is_blocklisted": true }] }',
  },
  docsPath: "core-technology/face-search/overview",
});

export const ipAndDevice = defineProductDemo({
  id: "ip-and-device",
  legacyId: "ip",
  family: "identity",
  area: "Signals",
  mode: "sample",
  preview: ["device-ip-analysis"],
  title: "IP and device",
  blurb:
    "Check for VPNs and compare IP location with the ID’s issuing country.",
  description:
    "IP and device demo: a sample Didit decision with the network and device signals of a session: VPN or Tor, data centre ranges and distance from the document.",
  lede: "See why a data center IP address and a location outside the country that issued the ID flag this session for review.",
  icon: "ip-analysis",
  glyph: "data",
  industry: {
    name: "Aurora Play",
    route: "/igaming",
    note: "The Aurora Play casino demo reads the device live.",
  },
  steps: [
    {
      title: "Read the request",
      body: "The sample shows the decision for a completed session.",
    },
    {
      title: "See the signals",
      body: "A hosting IP and the location difference both raise flags.",
    },
    {
      title: "Explore the live flow",
      body: "Aurora Play shows how device signals appear during sign-up.",
    },
  ],
  tags: ["IP analysis", "Device signals"],
  fixture: {
    ref: "S-58210",
    headline: "Two signals raised",
    verdict: "review",
    rules: [
      { state: "hit", title: "Data centre IP", detail: "hosting range" },
      {
        state: "hit",
        title: "Distance from the document",
        detail: "outside the issuing country",
      },
      { state: "passed", title: "VPN or Tor", detail: "not detected" },
      { state: "passed", title: "Device", detail: "first seen today" },
    ],
    request: { method: "GET", path: "/v3/session/{session_id}/decision/" },
    response:
      '{ "status": "In Review", "ip_analyses": [{ "is_data_center": true, "is_vpn_or_tor": false, "ip_country_code": "DE" }] }',
  },
  docsPath: "core-technology/ip-analysis/overview",
});

export const biometricAuth = defineProductDemo({
  id: "biometric-authentication",
  legacyId: "face-auth",
  family: "authentication",
  area: "Re-authentication",
  mode: "live",
  preview: ["biometric-authentication"],
  title: "Biometric authentication",
  blurb: "Match a new selfie to a reference photo you choose.",
  description:
    "Biometric authentication demo: choose a reference photo of yourself, take a fresh selfie with Didit liveness and see if the face matches that photo.",
  lede: "Choose a reference photo and take a fresh selfie. Didit checks for a live person and compares the two faces.",
  icon: "biometric-authentication",
  glyph: "auth",
  // The selfie step-up the Kestrel demo runs.
  workflow: kestrel.workflows.stepUp,
  requiresPortrait: true,
  time: { short: "30 s", long: "About 30 seconds" },
  check: "Face match",
  steps: [
    {
      title: "Choose a reference photo",
      body: "Choose a clear, front-facing photo of yourself.",
    },
    {
      title: "Take a selfie",
      body: "Didit checks liveness before comparing the faces.",
    },
    {
      title: "See the decision",
      body: "Review the match score in the console.",
    },
  ],
  tags: ["Passive liveness", "Face match 1:1"],
  docsPath: "core-technology/biometric-auth/overview",
});

export const multiFactor = defineProductDemo({
  id: "multi-factor",
  legacyId: "mfa",
  family: "authentication",
  area: "Re-authentication",
  mode: "live",
  preview: ["biometric-2fa", "phone-verification"],
  title: "Multi-factor",
  blurb: "Take a selfie and confirm a code sent to your phone.",
  description:
    "Multi-factor demo: two factors in one Didit session, a live selfie with passive liveness and then a one-time code sent to a phone the person controls.",
  lede: "Combine a selfie with a one-time code sent to your phone, then review both checks in a single session.",
  icon: "phone-verification",
  glyph: "auth",
  workflow: pick(
    "dbdb51a9-3763-4dcf-a32d-8fe5f40a699d",
    "e4cecdd1-fb1d-4992-8fba-4175aaa2ba76",
  ),
  time: { short: "1 min", long: "About a minute" },
  check: "Multi-factor",
  steps: [
    {
      title: "Have your phone ready",
      body: "You’ll need a camera and a phone that can receive text messages.",
    },
    {
      title: "Take a selfie, then enter a code",
      body: "Enter the code sent to the phone number you provide.",
    },
    {
      title: "See the decision",
      body: "Review the results of both checks in the console.",
    },
  ],
  tags: ["Passive liveness", "Phone verification"],
  docsPath: "core-technology/phone-verification/overview",
});

export const captcha = defineProductDemo({
  id: "didit-captcha",
  legacyId: "captcha",
  family: "authentication",
  area: "Bot protection",
  mode: "sample",
  preview: ["bot-protection"],
  title: "Didit CAPTCHA",
  blurb: "See how a face check can replace a CAPTCHA puzzle.",
  description:
    "Didit CAPTCHA demo: a sample decision for one passive face check instead of a puzzle, verified by your server before the form is accepted.",
  lede: "See how Didit uses a passive liveness check to detect bots and how your server verifies the CAPTCHA token.",
  icon: "liveness",
  glyph: "auth",
  industry: {
    name: "Aurora Play",
    route: "/igaming",
    note: "The Aurora Play sign-up has bot protection on the form.",
  },
  steps: [
    {
      title: "Read the request",
      body: "The server receives the token from the widget.",
    },
    {
      title: "See the checks",
      body: "The sample passes liveness and automation checks.",
    },
    {
      title: "Explore the live flow",
      body: "Aurora Play includes bot protection on its sign-up form.",
    },
  ],
  tags: ["Passive liveness", "Bot protection"],
  fixture: {
    ref: "CP-11920",
    headline: "Human",
    verdict: "approved",
    rules: [
      { state: "passed", title: "Liveness", detail: "passive, passed" },
      { state: "passed", title: "Automation", detail: "no headless browser" },
      { state: "passed", title: "Token", detail: "single use, not expired" },
    ],
    request: {
      method: "POST",
      path: "/api/didit-captcha/verify",
      body: '{ "token": "<from the widget>" }',
    },
    response:
      '{ "success": true, "status": "Approved", "liveness": { "status": "Approved", "method": "PASSIVE" } }',
  },
  docsPath: "core-technology/liveness/overview",
});

export const businessVerification = defineProductDemo({
  id: "business-verification",
  legacyId: "kyb",
  family: "business",
  area: "KYB",
  mode: "sample",
  preview: ["business-verification"],
  title: "Business verification",
  blurb: "Review a company’s registration, documents and risk score.",
  description:
    "Business verification demo: a sample Didit KYB decision with the company read from its registry, its documents checked and a risk score.",
  lede: "See how registry records, company documents and sanctions screening contribute to a business verification decision.",
  icon: "kyb",
  glyph: "business",
  industry: {
    name: "Northmarket",
    route: "/marketplace",
    note: "The Northmarket marketplace demo verifies sellers live.",
  },
  steps: [
    {
      title: "Read the request",
      body: "The example identifies Northwind Trading B.V. in the Netherlands.",
    },
    {
      title: "See the checks",
      body: "The registry and company document checks pass, with no sanctions matches.",
    },
    {
      title: "Explore the live flow",
      body: "Northmarket shows how seller verification works in a marketplace.",
    },
  ],
  tags: ["Business verification", "Documents", "AML screening"],
  fixture: {
    ref: "B-20931",
    headline: "Northwind Trading B.V.",
    verdict: "approved",
    score: { label: "Risk", value: "Low" },
    rules: [
      {
        state: "passed",
        title: "Registry",
        detail: "active, name and number match",
      },
      {
        state: "passed",
        title: "Company documents",
        detail: "certificate of incorporation",
      },
      { state: "passed", title: "Sanctions screening", detail: "no matches" },
    ],
    request: {
      method: "POST",
      path: "/v3/session/",
      body: `{ "workflow_id": "${EXAMPLE_WORKFLOW_ID}", "vendor_data": "northwind", "expected_details": { "company_name": "Northwind Trading B.V.", "registry_country": "NL" } }`,
    },
    response:
      '{ "session_kind": "business", "status": "Approved", "registry": { "status": "Active" } }',
  },
  docsPath: "business-verification/overview",
});

export const keyPeople = defineProductDemo({
  id: "key-people-and-ubos",
  legacyId: "ubo",
  family: "business",
  area: "KYB",
  mode: "sample",
  preview: ["shareholders-and-ubos"],
  title: "Key people and UBOs",
  blurb: "Trace company ownership and check each person’s verification status.",
  description:
    "Key people and UBOs demo: a sample Didit KYB decision listing a company's owners and director with each person's KYC status, one still not finished.",
  lede: "Review identity checks for two business owners and a director. See which missing check keeps the company in review.",
  icon: "key-people",
  glyph: "business",
  industry: {
    name: "Northmarket",
    route: "/marketplace",
    note: "The Northmarket marketplace demo verifies a seller and its owners live.",
  },
  steps: [
    {
      title: "Read the request",
      body: "The sample shows the decision for a business session.",
    },
    {
      title: "See the people",
      body: "One owner has yet to complete identity verification.",
    },
    {
      title: "Explore the live flow",
      body: "Northmarket shows verification for a seller and its owners.",
    },
  ],
  tags: ["Key people", "ID verification", "AML screening"],
  fixture: {
    ref: "B-20931",
    headline: "2 owners, 1 director",
    verdict: "review",
    rules: [
      { state: "passed", title: "Owner, 60%", detail: "KYC approved" },
      {
        state: "hit",
        title: "Owner, 40%",
        detail: "KYC link sent, not finished",
      },
      { state: "passed", title: "Director", detail: "KYC approved" },
    ],
    request: { method: "GET", path: "/v3/session/{session_id}/decision/" },
    response:
      '{ "session_kind": "business", "status": "In Review", "key_people": [{ "role": "UBO", "ownership": 60, "kyc_status": "Approved" }, { "role": "UBO", "ownership": 40, "kyc_status": "Not Started" }] }',
  },
  docsPath: "business-verification/key-people",
});

export const transactionMonitoring = defineProductDemo({
  id: "transaction-monitoring",
  legacyId: "txn",
  family: "transactions",
  area: "Monitoring",
  mode: "sample",
  preview: ["transaction-monitoring"],
  title: "Transaction monitoring",
  blurb: "See which rules flag a payment for review.",
  description:
    "Transaction monitoring demo: a sample Didit decision for a 5,000 EUR transfer to a new payee, with the rules and risk scores applied to the payment.",
  lede: "See why a €5,000 transfer to a new payee triggers a review, even when the other payment checks pass.",
  icon: "transactions",
  glyph: "txn",
  industry: {
    name: "Alder",
    route: "/fintech",
    note: "The Alder fintech demo sends real transactions.",
  },
  steps: [
    {
      title: "Read the request",
      body: "The sample transfer is for 5,000 EUR to a new payee.",
    },
    {
      title: "Review the results",
      body: "The new-payee rule holds the transfer for review.",
    },
    {
      title: "Explore the live flow",
      body: "Alder shows transaction monitoring during a payment.",
    },
  ],
  tags: ["Transaction monitoring", "AML screening", "Device signals"],
  fixture: {
    ref: "TX-81204",
    headline: "5,000.00 EUR",
    verdict: "review",
    score: { label: "Risk score", value: "38 / 100" },
    rules: [
      { state: "passed", title: "Velocity", detail: "3 payments in 24 hours" },
      {
        state: "hit",
        title: "New payee, 5,000 EUR or more",
        detail: "action: hold for review",
      },
      {
        state: "passed",
        title: "Sanctions screening of the payee",
        detail: "no matches",
      },
      {
        state: "passed",
        title: "Device and network",
        detail: "known device, residential",
      },
    ],
    request: {
      method: "POST",
      path: "/v3/transactions/",
      body: '{ "type": "outgoing_transfer", "amount": 5000, "currency": "EUR", "counterparty": { "name": "Jonas Koch" } }',
    },
    response:
      '{ "status": "IN_REVIEW", "risk_score": 38, "rules_hit": ["new_payee_over_5000"] }',
  },
  docsPath: "transaction-monitoring/overview",
});

export const walletScreening = defineProductDemo({
  id: "wallet-screening",
  legacyId: "wallet",
  family: "transactions",
  area: "Crypto",
  mode: "sample",
  preview: ["wallet-screening"],
  title: "Wallet screening",
  blurb:
    "Trace a crypto wallet’s direct and indirect exposure to risky addresses.",
  description:
    "Wallet screening demo: a sample Didit decision for a crypto address, with its direct and indirect exposure to risky sources shown hop by hop.",
  lede: "Trace a Bitcoin deposit back two transfers to see how exposure to a mixer flags the wallet for review.",
  icon: "wallet-screening",
  glyph: "txn",
  industry: {
    name: "Kestrel",
    route: "/crypto-exchange",
    note: "The Kestrel crypto exchange demo screens every deposit live.",
  },
  steps: [
    {
      title: "Read the request",
      body: "The sample identifies the sending wallet for an incoming deposit.",
    },
    {
      title: "See the exposure",
      body: "A mixer two transfers away raises a review flag.",
    },
    {
      title: "Explore the live flow",
      body: "Kestrel shows how wallet screening works for a deposit.",
    },
  ],
  tags: ["Wallet screening", "Transaction monitoring"],
  fixture: {
    ref: "TX-77310",
    headline: "0.25 BTC in",
    verdict: "review",
    score: { label: "Risk score", value: "64 / 100" },
    rules: [
      { state: "passed", title: "Direct sanctions exposure", detail: "none" },
      { state: "hit", title: "Indirect mixer exposure", detail: "2 hops away" },
      {
        state: "passed",
        title: "Address age",
        detail: "active for over a year",
      },
    ],
    request: {
      method: "POST",
      path: "/v3/wallet-screening/",
      body: '{ "wallet_address": "bc1q…7f4d29", "blockchain": "BTC", "direction": "inbound" }',
    },
    response:
      '{ "status": "IN_REVIEW", "risk_score": 64, "exposure": { "indirect": [{ "category": "mixer", "hops": 2 }] } }',
  },
  docsPath: "transaction-monitoring/wallet-screening",
});

export const amlScreening = defineProductDemo({
  id: "aml-screening",
  legacyId: "aml",
  family: "transactions",
  area: "AML",
  mode: "sample",
  preview: ["aml-screening"],
  title: "AML screening",
  blurb:
    "Screen a name against sanctions lists, political exposure and adverse media.",
  description:
    "AML screening demo: a sample Didit decision that screens a name you hold against sanctions, PEP and adverse media without a verification session.",
  lede: "Screen a sample name against sanctions lists, politically exposed person records and adverse media. See which matches need review.",
  icon: "aml-screening",
  glyph: "txn",
  industry: {
    name: "Kestrel",
    route: "/crypto-exchange",
    note: "The Kestrel crypto exchange demo screens every new customer live.",
  },
  steps: [
    {
      title: "Read the request",
      body: "The sample includes a name, date of birth and nationality.",
    },
    {
      title: "See the hits",
      body: "A sanctions match and an adverse media article need review.",
    },
    {
      title: "Explore the live flow",
      body: "Kestrel shows screening during customer onboarding.",
    },
  ],
  tags: ["AML screening", "Ongoing monitoring"],
  fixture: {
    ref: "AML-40128",
    headline: "Ivan Petrov",
    verdict: "review",
    score: { label: "Hits", value: "2" },
    rules: [
      {
        state: "hit",
        title: "Sanctions list",
        detail: "name and year of birth match",
      },
      { state: "hit", title: "Adverse media", detail: "one article to review" },
      { state: "passed", title: "PEP", detail: "no matches" },
    ],
    request: {
      method: "POST",
      path: "/v3/aml/",
      body: '{ "full_name": "Ivan Petrov", "entity_type": "person", "date_of_birth": "1979-04-12", "nationality": "RU" }',
    },
    response:
      '{ "status": "In Review", "total_hits": 2, "hits": [{ "match_score": 92, "datasets": ["sanctions"] }, { "datasets": ["adverse_media"] }] }',
  },
  docsPath: "standalone-apis/aml-screening",
});

/** All 18, in the hub's order. */
export const PRODUCT_DEMOS: ProductDemo[] = [
  coreKyc,
  kycAndAml,
  liveness,
  adaptiveAge,
  ageEstimation,
  ageVerification,
  proofOfAddress,
  questionnaires,
  faceSearch,
  ipAndDevice,
  biometricAuth,
  multiFactor,
  captcha,
  businessVerification,
  keyPeople,
  transactionMonitoring,
  walletScreening,
  amlScreening,
];

export function getProductDemo(
  id: string | null | undefined,
): ProductDemo | null {
  return PRODUCT_DEMOS.find((demo) => demo.id === id) ?? null;
}

/** The new route for an old catalogue id (`/?demo=<legacyId>`). */
export function routeForLegacy(
  legacyId: string | null | undefined,
): string | null {
  const demo = PRODUCT_DEMOS.find((item) => item.legacyId === legacyId);

  return demo ? `/product-demos/${demo.id}` : null;
}
