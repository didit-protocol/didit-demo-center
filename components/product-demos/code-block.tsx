"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

export function CodeBlock({ title, code }: { title: string; code: string }) {
  const [feedback, setFeedback] = useState("");
  const timeout = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timeout.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback("Copied");
    } catch {
      setFeedback("Select the code to copy");
    }
    window.clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => setFeedback(""), 2400);
  }

  return (
    <div className="pd-snippet">
      <div>
        <span>{title}</span>
        <button aria-label={`Copy ${title}`} type="button" onClick={copy}>
          {feedback === "Copied" ? (
            <Check aria-hidden size={15} />
          ) : (
            <Copy aria-hidden size={15} />
          )}
          <span aria-live="polite">{feedback || "Copy"}</span>
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}
