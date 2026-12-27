import { Check, ChevronLeft, ChevronRight, Globe, Search } from "lucide-react";

const banks = [
  ["Santander", "SA", "#ec0000"],
  ["BBVA", "BB", "#004481"],
  ["CaixaBank", "CB", "#007eae"],
  ["Banco Sabadell", "SB", "#009bc8"],
  ["ING", "IN", "#ff6200"],
];

const accounts = [
  ["Current account", "ES12 •••• •••• 4821"],
  ["Savings account", "ES77 •••• •••• 0093"],
];

const blue = "#2567ff";
const line = "#e5e5e6";
const muted = "#646464";

function BankPicker() {
  return (
    <>
      <text fontSize="26" letterSpacing="-.9" x="20" y="100">
        Choose your bank
      </text>
      <rect
        fill="white"
        height="52"
        rx="14"
        stroke={line}
        width="360"
        x="20"
        y="132"
      />
      <Search color={muted} size={20} strokeWidth={1.6} x={36} y={148} />
      <text fill={muted} fontWeight="400" x="67" y="164">
        Search banks
      </text>
      <text
        fill={muted}
        fontFamily="monospace"
        fontSize="11"
        letterSpacing="1.1"
        x="21"
        y="220"
      >
        POPULAR IN SPAIN
      </text>
      <rect
        fill="white"
        height="293"
        rx="18"
        stroke={line}
        width="360"
        x="20"
        y="249"
      />
      {banks.map(([name, initials, color], i) => (
        <g key={name} transform={`translate(0 ${249 + i * 58.6})`}>
          {i > 0 && <path d="M21 0h358" stroke={line} />}
          <rect fill={color} height="34" rx="10" width="34" x="38" y="12" />
          <text fill="white" fontSize="12" textAnchor="middle" x="55" y="33">
            {initials}
          </text>
          <text x="88" y="35">
            {name}
          </text>
          <ChevronRight
            color={muted}
            size={18}
            strokeWidth={1.6}
            x={344}
            y={20}
          />
        </g>
      ))}
      <text fill={blue} fontSize="14" textAnchor="middle" x="200" y="580">
        My bank is not listed
      </text>
    </>
  );
}

function AccountPicker() {
  return (
    <>
      <text fontSize="26" letterSpacing="-.9" x="20" y="100">
        Choose the account
      </text>
      <text fill={muted} fontWeight="400" x="20" y="132">
        BBVA shared 2 accounts in your name. Choose
        <tspan dy="24" x="20">
          the one to check.
        </tspan>
      </text>
      <text fontSize="14" x="20" y="202">
        Accounts
      </text>
      {accounts.map(([name, iban], i) => (
        <g key={name} transform={`translate(20 ${220 + i * 84})`}>
          <rect
            fill={i === 0 ? "#edf3ff" : "white"}
            height="73"
            rx="16"
            stroke={i === 0 ? blue : line}
            width="360"
          />
          <circle
            cx="27"
            cy="36.5"
            fill="white"
            r="10"
            stroke={i === 0 ? blue : line}
          />
          {i === 0 && <circle cx="27" cy="36.5" fill={blue} r="4.5" />}
          <text x="52" y="32">
            {name}
          </text>
          <text fill={muted} fontSize="14" fontWeight="400" x="52" y="53">
            {iban}
          </text>
        </g>
      ))}
    </>
  );
}

function LinkedAccount() {
  return (
    <g textAnchor="middle">
      <circle cx="200" cy="333" fill="#e6f7ed" r="37" />
      <Check color="#117447" size={22} strokeWidth={2.3} x={189} y={322} />
      <text fontSize="26" letterSpacing="-.9" x="200" y="419">
        Bank account linked
      </text>
      <text fill={muted} fontWeight="400" x="200" y="451">
        ES12 •••• •••• 4821, in the name of
        <tspan dy="24" x="200">
          Maria Oliveira.
        </tspan>
      </text>
    </g>
  );
}

const content = {
  picker: BankPicker,
  accounts: AccountPicker,
  verified: LinkedAccount,
};

type Screen = keyof typeof content;

// The two homepage crops share the same coordinates and text as the full preview.
export function BankScreen({
  screen,
  compact = false,
  position,
  label,
}: {
  screen: Screen;
  compact?: boolean;
  position?: string;
  label?: string;
}) {
  const Body = content[screen];
  const crop = screen === "picker" ? "0 73 400 420" : "0 254 400 268";

  return (
    <svg
      aria-hidden={!label}
      aria-label={label}
      className="bank-screen"
      data-position={position}
      fill="#171717"
      fontSize="16"
      fontWeight="500"
      letterSpacing="-.25"
      preserveAspectRatio="xMidYMid slice"
      role={label ? "img" : undefined}
      viewBox={compact ? crop : "0 0 400 866"}
      xmlns="http://www.w3.org/2000/svg"
    >
      {!compact && (
        <g>
          <ChevronLeft color="#171717" size={19} x={21} y={22} />
          {[0, 1, 2, 3, 4].map((step) => (
            <rect
              key={step}
              fill={step === 4 && screen !== "verified" ? "#eee" : "#171717"}
              height="4"
              rx="2"
              width="41"
              x={90 + step * 45}
              y="30"
            />
          ))}
          {screen === "accounts" && (
            <path
              d="M270 32h20"
              stroke="#171717"
              strokeLinecap="round"
              strokeWidth="4"
            />
          )}
          <rect
            fill="white"
            height="32"
            rx="16"
            stroke={line}
            width="60"
            x="325"
            y="16"
          />
          <Globe color="#171717" size={16} strokeWidth={1.6} x={335} y={24} />
          <text fontSize="14" x="358" y="37">
            EN
          </text>
        </g>
      )}
      <Body />
      {!compact && (
        <>
          {screen !== "picker" && (
            <>
              <rect
                fill={blue}
                height="56"
                rx="28"
                width="360"
                x="20"
                y="755"
              />
              <text
                fill="white"
                fontSize="17"
                textAnchor="middle"
                x="200"
                y="789"
              >
                {screen === "accounts" ? "Use this account" : "Continue"}
              </text>
            </>
          )}
          <text fill={muted} fontSize="13" fontWeight="400" x="134" y="838">
            Secured by
          </text>
          <image
            height="21"
            href="/media/kiku/assets/bento/didit-logo.svg"
            width="57"
            x="207"
            y="823"
          />
        </>
      )}
    </svg>
  );
}
