"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Fingerprint, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MAX_PHOTO_BYTES } from "@/lib/biometric-evaluation";
import {
  PHOTO_KEY,
  addRun,
  getStore,
  saveCurrentRun,
} from "@/lib/biometric-evaluation-log";

const DOCS = [
  {
    label: "liveness",
    href: "https://docs.didit.me/core-technology/liveness/overview",
  },
  {
    label: "1:1 face match",
    href: "https://docs.didit.me/core-technology/face-match/overview",
  },
  {
    label: "biometric authentication",
    href: "https://docs.didit.me/core-technology/biometric-auth/overview",
  },
];

/** Best-effort browser storage: a blocked or full storage never stops a run. */
function tryStorage(action: () => void) {
  try {
    action();
  } catch {
    // Local bookkeeping only.
  }
}

/** Step 1 (enrol a subject) and step 2 (run a verification) of /biometric-evaluation. */
export function EvaluationRun() {
  const [photo, setPhoto] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Counts selections, so a late read of an older file is ignored.
  const selection = useRef(0);

  // The enrolled photo lives in this browser tab only, until "Remove".
  useEffect(() => {
    tryStorage(() =>
      setPhoto(getStore("sessionStorage")?.getItem(PHOTO_KEY) ?? null),
    );
  }, []);

  function clearSubject() {
    setPhoto(null);
    tryStorage(() => getStore("sessionStorage")?.removeItem(PHOTO_KEY));
  }

  function processFile(file: File) {
    const current = ++selection.current;

    // The previous subject is gone the moment a replacement is chosen.
    clearSubject();
    setIsReading(false);
    setPhotoError(null);
    if (!file.type.startsWith("image/")) {
      setPhotoError("Please select an image file.");

      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError("File too large. Max size is 2MB.");

      return;
    }
    setIsReading(true);
    const reader = new FileReader();

    reader.onload = () => {
      if (current !== selection.current) return;
      const result = reader.result as string;
      const base64 = result.includes(",") ? result.split(",")[1] : result;

      setPhoto(base64);
      setIsReading(false);
      tryStorage(() => getStore("sessionStorage")?.setItem(PHOTO_KEY, base64));
    };
    reader.onerror = () => {
      if (current !== selection.current) return;
      setIsReading(false);
      setPhotoError("Failed to read file. Please try again.");
    };
    reader.readAsDataURL(file);
  }

  function removePhoto() {
    selection.current++;
    setIsReading(false);
    setPhotoError(null);
    clearSubject();
  }

  async function startVerification() {
    if (!photo) {
      setError("Enrol a subject before running a verification.");

      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/biometric-evaluation/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portrait_image: photo }),
      });
      const data = await response.json();

      if (!response.ok)
        throw new Error(data.error || "Failed to create session");
      if (!data?.session_id || !data?.url || !data?.read_token) {
        throw new Error("The session has no hosted flow URL.");
      }

      const run = { sessionId: data.session_id, token: data.read_token };

      // Bookkeeping is best-effort; the hosted flow opens either way.
      tryStorage(() => saveCurrentRun(getStore("sessionStorage"), run));
      await addRun(
        getStore("localStorage"),
        run,
        data.session_number ?? null,
      ).catch(() => undefined);
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
      setIsLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md space-y-8 text-center">
      <div className="flex flex-col items-center space-y-4">
        <div className="rounded-full bg-light-gray p-4">
          <Fingerprint className="h-12 w-12 text-graphite-gray" />
        </div>
        <h1 className="text-2xl font-semibold text-ink sm:text-3xl">
          Biometric evaluation
        </h1>
        <p className="text-sm text-muted sm:text-base">
          Reference photo plus live capture, active liveness and 1:1 face match.
        </p>
        <p className="text-xs text-muted">
          Read the guides for{" "}
          {DOCS.map((doc, index) => (
            <span key={doc.href}>
              {index > 0 && (index === DOCS.length - 1 ? " and " : ", ")}
              <a
                className="text-blue underline-offset-2 hover:underline"
                href={doc.href}
                rel="noreferrer"
                target="_blank"
              >
                {doc.label}
              </a>
            </span>
          ))}
          .
        </p>
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-canvas p-5 text-left">
        <div className="text-sm font-medium text-ink">
          Step 1: Enrol a subject
        </div>
        <div className="text-xs text-muted">
          Upload a clear face photo (max 2MB). Every run sends this photo to
          Didit to be matched with the live capture. Remove clears the copy kept
          in this tab, not a photo already sent with a run.
        </div>
        <div
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];

            if (file) processFile(file);
          }}
        >
          <label className="block cursor-pointer">
            <input
              accept="image/*"
              className="peer sr-only"
              data-testid="reference-photo"
              type="file"
              onChange={(e) => {
                const file = e.target.files?.[0];

                if (file) processFile(file);
                e.target.value = "";
              }}
            />
            <div
              className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 transition peer-focus-visible:ring-2 peer-focus-visible:ring-blue peer-focus-visible:ring-offset-2 ${
                isDragging
                  ? "border-blue"
                  : photo
                    ? "border-green-400"
                    : "border-line hover:border-blue"
              }`}
            >
              {photo ? (
                <div className="flex items-center gap-2 text-green-600">
                  <CheckCircle2 className="h-5 w-5" />
                  <span className="text-sm font-medium">Subject enrolled</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1">
                  <Upload className="h-6 w-6 text-muted" />
                  <span className="text-sm text-muted">
                    {isReading
                      ? "Reading the photo..."
                      : isDragging
                        ? "Drop image here"
                        : "Drag & drop or click to upload"}
                  </span>
                </div>
              )}
            </div>
          </label>
        </div>
        {(photo || isReading) && (
          <Button size="sm" variant="secondary" onClick={removePhoto}>
            Remove
          </Button>
        )}
        {photoError && <div className="text-xs text-red-600">{photoError}</div>}
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-canvas p-5 text-left">
        <div className="text-sm font-medium text-ink">
          Step 2: Run a verification
        </div>
        <div className="text-xs text-muted">
          Each run is an independent transaction. You are sent to the hosted
          flow, then back to the result page.
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <Button
        className="h-14 w-full rounded-full text-base font-medium"
        disabled={isLoading || isReading || !photo}
        onClick={startVerification}
      >
        {isLoading ? (
          "Starting..."
        ) : (
          <>
            <span>Run a verification</span>
            <div className="ml-2 rounded-full bg-white/20 p-1">
              <ArrowRight className="h-4 w-4" />
            </div>
          </>
        )}
      </Button>
    </div>
  );
}
