"use client";

import { useEffect, useState } from "react";

const statusUrl = "https://status.didit.me";
const indicators = {
  none: { label: "All systems operational", color: "#34c759" },
  minor: { label: "Degraded performance", color: "#f59e0b" },
  major: { label: "Partial outage", color: "#f59e0b" },
  critical: { label: "Major outage", color: "#dc2626" },
  maintenance: { label: "Under maintenance", color: "#2567ff" },
  unknown: { label: "System status", color: "#a1a1aa" },
};

type Indicator = keyof typeof indicators;

let status: Promise<Indicator> | undefined;
let expires = 0;

// The header and footer share one anonymous, short-lived Statuspage read.
function getStatus() {
  if (!status || Date.now() >= expires) {
    expires = Date.now() + 60_000;
    status = fetch(statusUrl + "/api/v2/status.json", {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(4000),
    })
      .then(async (response): Promise<Indicator> => {
        if (!response.ok) return "unknown";
        const value = (await response.json())?.status?.indicator;

        return Object.hasOwn(indicators, value) ? value : "unknown";
      })
      .catch(() => "unknown" as const);
  }

  return status;
}

export function ServiceStatus({ footer = false }: { footer?: boolean }) {
  const [indicator, setIndicator] = useState<Indicator>("unknown");

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void getStatus().then(setIndicator);
    };

    refresh();
    document.addEventListener("visibilitychange", refresh);
    const timer = setInterval(refresh, 60_000);

    return () => {
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, []);

  const { label, color } = indicators[indicator];

  return (
    <a
      className={footer ? "ft-status" : "demo-header-link demo-header-status"}
      href={statusUrl}
      rel="noopener noreferrer"
      target="_blank"
      title={label}
    >
      <i aria-hidden style={{ background: color }} />
      {footer ? label : "Status"}
    </a>
  );
}
