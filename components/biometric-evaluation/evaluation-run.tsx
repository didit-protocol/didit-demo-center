"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Fingerprint, Upload } from "lucide-react";

import { PHOTO_KEY, SESSION_KEY, addPendingRun } from "./storage";

import { Button } from "@/components/ui/button";
import {
  EVALUATION_WORKFLOW_ID,
  MAX_PHOTO_BYTES,
} from "@/lib/biometric-evaluation";

/** Step 1 (enrol a subject) and step 2 (run a verification) of /biometric-evaluation. */
export function EvaluationRun() {
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The enrolled photo lives in this browser tab only, until "Remove".
  useEffect(() => {
    try {
      setPhoto(sessionStorage.getItem(PHOTO_KEY));
    } catch {
      setPhoto(null);
    }
  }, []);

  function processFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setPhotoError("Please select an image file.");

      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError("File too large. Max size is 2MB.");

      return;
    }
    setPhotoError(null);
    const reader = new FileReader();

    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(",") ? result.split(",")[1] : result;

      setPhoto(base64);
      try {
        sessionStorage.setItem(PHOTO_KEY, base64);
      } catch {
        setPhotoError("The photo could not be kept for the next run.");
      }
    };
    reader.onerror = () =>
      setPhotoError("Failed to read file. Please try again.");
    reader.readAsDataURL(file);
  }

  function removePhoto() {
    setPhoto(null);
    setPhotoError(null);
    try {
      sessionStorage.removeItem(PHOTO_KEY);
    } catch {
      // Nothing to clear.
    }
  }

  async function startVerification() {
    if (!photo) {
      setError("Enrol a subject before running a verification.");

      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflow_id: EVALUATION_WORKFLOW_ID,
          vendor_data: crypto.randomUUID(),
          callback: `${window.location.origin}/biometric-evaluation/result`,
          portrait_image: photo,
        }),
      });
      const data = await response.json();

      if (!response.ok)
        throw new Error(data.error || "Failed to create session");

      if (data?.session_id && data?.url) {
        localStorage.setItem(SESSION_KEY, data.session_id);
        addPendingRun(data.session_id);
        window.location.href = data.url;

        return;
      }
      throw new Error("The session has no hosted flow URL.");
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
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-canvas p-5 text-left">
        <div className="text-sm font-medium text-ink">
          Step 1: Enrol a subject
        </div>
        <div className="text-xs text-muted">
          Upload a clear face photo (max 2MB). Every run is matched against it.
          It stays in this browser until you remove it.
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
            <div
              className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 transition ${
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
                    {isDragging
                      ? "Drop image here"
                      : "Drag & drop or click to upload"}
                  </span>
                </div>
              )}
            </div>
            <input
              accept="image/*"
              className="hidden"
              data-testid="reference-photo"
              type="file"
              onChange={(e) => {
                const file = e.target.files?.[0];

                if (file) processFile(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {photo && (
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
        disabled={isLoading || !photo}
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
