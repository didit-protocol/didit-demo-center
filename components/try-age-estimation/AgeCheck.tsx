"use client";

import Script from "next/script";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";

import { sticksSrc, useScanRing } from "./use-scan-ring";
import frame from "./position.module.css";
import { drawSelfie, initialGuide, startGuide } from "./auto-capture";
import s from "./demo-age.module.css";

const endpoint = "/api/demo/age";
const privacy = "https://didit.me/terms/verification-privacy-notice/";
const benchmark = "https://pages.nist.gov/frvt/html/frvt_age_estimation.html";

type Stage =
  | "home"
  | "starting"
  | "camera"
  | "waiting"
  | "result"
  | "unavailable"
  | "error"
  | "sample";

// Didit Iconsax Linear, pro-rounded except the free lock. The overlay uses the v5 scan glyph at display weight.
type Glyph =
  | "camera-3"
  | "loading"
  | "close"
  | "mod-age-estimation"
  | "refresh"
  | "diagonal-up-right"
  | "lock"
  | "question-circle";
function Icon({
  name,
  size = 22,
  className = "",
}: {
  name: Glyph;
  size?: number;
  className?: string;
}) {
  return (
    <i
      aria-hidden="true"
      className={s.icon + " " + className}
      style={{
        width: size,
        height: size,
        maskImage:
          name === "mod-age-estimation"
            ? "url(/try-age-estimation/icons/mod-age-estimation.svg)"
            : "url(/try-age-estimation/icons/" + name + ".svg)",
      }}
    />
  );
}

// Illustrative examples only. The visitor’s age comes from the live check.
const examples = [
  { clip: "left", age: 34, aligned: 1.55 },
  { clip: "center", age: 29, aligned: 3.2 },
  { clip: "right", age: 19, aligned: 2.35 },
];

function SelfieExamples() {
  const [motion, setMotion] = useState(false);

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMotion(!reduced.matches && !document.hidden);

    sync();
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <div
      aria-label="Three example selfies with illustrative age estimates"
      className={s.photos}
      role="img"
    >
      {examples.map(({ clip, age, aligned }) => {
        const src = "/try-age-estimation/handheld-" + clip;

        return (
          <div key={clip} aria-hidden="true" className={s.print}>
            <Image fill priority unoptimized alt="" src={src + ".webp"} />
            {motion && (
              <video
                autoPlay
                disablePictureInPicture
                loop
                muted
                playsInline
                poster={src + ".webp"}
                src={src + ".mp4?v=2"}
                onTimeUpdate={({ currentTarget: video }) => {
                  const t = video.currentTime;
                  const phase =
                    t > video.duration - 0.8 || t < 0.12
                      ? "reset"
                      : t < aligned
                        ? "scan"
                        : t < aligned + 0.6
                          ? "locked"
                          : "result";

                  if (video.dataset.phase !== phase)
                    video.dataset.phase = phase;
                }}
              />
            )}
            <div className={s.focus} />
            <span>
              {clip === "center" && (
                <Icon name="mod-age-estimation" size={21} />
              )}
              {age}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function stop(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export default function AgeCheck() {
  const [stage, setStage] = useState<Stage>("home");
  const [error, setError] = useState("");
  const [age, setAge] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [guide, setGuide] = useState(initialGuide);
  const [helpOpen, setHelpOpen] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const snapshot = useRef<HTMLCanvasElement>(null);
  const [ringStatus, setRingStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  const live = stage === "camera" || stage === "starting";
  const waiting = stage === "waiting";
  const manual = guide.manual || ringStatus === "failed";
  const {
    stage: box,
    progressRef,
    completeRef,
    runningRef,
  } = useScanRing(ringStatus === "ready" && (live || waiting));

  useEffect(() => {
    runningRef.current = live && ready && !helpOpen && !manual;
    progressRef.current = waiting ? 1 : guide.progress;
    completeRef.current = waiting || guide.progress === 1;
    box.current?.dispatchEvent(new Event("scanchange"));
  }, [
    box,
    progressRef,
    completeRef,
    runningRef,
    live,
    ready,
    helpOpen,
    manual,
    waiting,
    guide.progress,
  ]);
  const stream = useRef<MediaStream | null>(null);
  const operation = useRef<AbortController | null>(null);
  const help = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const clear = useCallback(() => {
    operation.current?.abort();
    stop(stream.current);
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);
  const reset = useCallback(() => {
    clear();
    setReady(false);
    setAge(null);
    setStage("home");
  }, [clear]);

  useEffect(() => {
    window.addEventListener("pagehide", reset);

    return () => {
      window.removeEventListener("pagehide", reset);
      clear();
    };
  }, [clear, reset]);
  useEffect(() => {
    if (stage !== "home") title.current?.focus({ preventScroll: true });
  }, [stage]);
  function fail(message: string) {
    clear();
    setError(message);
    setStage("error");
  }
  async function start() {
    clear();
    setReady(false);
    setAge(null);
    setGuide(initialGuide);
    setStage("starting");
    const controller = new AbortController();

    operation.current = controller;
    const { signal } = controller;

    try {
      const response = await fetch(endpoint, {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      });

      if (signal.aborted) return;
      if (!response.ok) {
        setStage("unavailable");

        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        fail(
          "Open this page in Safari or Chrome over HTTPS to use your camera.",
        );

        return;
      }
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });

      if (signal.aborted) {
        stop(media);

        return;
      }
      stream.current = media;
      media.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (!signal.aborted)
          fail("Your camera disconnected. Reconnect it and try again.");
      });
      setStage("camera");
      if (video.current) {
        video.current.srcObject = media;
        await video.current.play();
      }
    } catch (e) {
      if (!signal.aborted)
        fail(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Allow camera access in your browser settings, then try again."
            : "We couldn’t start the check. Check your connection and make sure your camera is available.",
        );
    }
  }
  async function capture(automatic = false) {
    const player = video.current;
    const signal = operation.current?.signal;

    if (
      !player?.srcObject ||
      !signal ||
      signal.aborted ||
      !ready ||
      document.hidden ||
      help.current?.open
    )
      return;
    const canvas = snapshot.current;

    if (!canvas) return;
    try {
      if (!automatic) drawSelfie(player, canvas);
      stop(stream.current);
      player.srcObject = null;
      stream.current = null;
      setReady(false);
      setStage("waiting");
      const body = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.92),
      );

      if (signal.aborted) return;
      if (!body) throw new Error();
      const [response] = await Promise.all([
        fetch(endpoint, {
          method: "POST",
          body,
          signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        }),
        // Keep the completed frame visible even on a fast response.
        new Promise((resolve) => window.setTimeout(resolve, 350)),
      ]);

      if (signal.aborted) return;
      if (response.status === 422) {
        fail(
          "We couldn’t get a clear reading. Face the camera in even light and make sure only your face is in view.",
        );

        return;
      }
      if (response.status === 429) {
        fail(
          "You’ve reached the limit for now. Wait a minute before trying again.",
        );

        return;
      }
      if (!response.ok) {
        setStage("unavailable");

        return;
      }
      const data = await response.json();

      if (signal.aborted) return;
      if (!Number.isInteger(data.age)) throw new Error();
      setAge(data.age);
      setStage("result");
    } catch {
      if (!signal.aborted)
        fail(
          "We couldn’t finish the check. Check your connection and try again.",
        );
    }
  }
  const autoShoot = useRef<() => void>(() => {});

  useEffect(() => {
    autoShoot.current = () => {
      // Finish the ring in the same detector callback that takes the photo.
      progressRef.current = 1;
      completeRef.current = true;
      box.current?.dispatchEvent(new Event("scanchange"));
      void capture(true);
    };
  });
  useEffect(() => {
    if (
      ringStatus !== "ready" ||
      stage !== "camera" ||
      !ready ||
      !video.current ||
      helpOpen
    )
      return;

    return startGuide(
      video.current,
      setGuide,
      () => autoShoot.current(),
      snapshot.current,
    );
  }, [stage, ready, helpOpen, ringStatus]);
  const sample = stage === "sample";

  return (
    <div className={s.page} dir="ltr" lang="en">
      <Script
        src={sticksSrc}
        onError={() => setRingStatus("failed")}
        onReady={() => setRingStatus("ready")}
      />
      <header className={s.bar}>
        <Link aria-label="Back to Demo Center" href="/" prefetch={false}>
          <Image
            unoptimized
            alt="Didit"
            height={32}
            src="/logos/primary-horizontal-light.svg"
            width={92}
          />
        </Link>
        <button
          onClick={() => {
            setHelpOpen(true);
            setGuide(initialGuide);
            help.current?.showModal();
          }}
        >
          <Icon name="question-circle" size={17} />
          How it works
        </button>
      </header>
      <div className={s.content}>
        {stage === "home" ? (
          <>
            <SelfieExamples />
            <h1>How old do you look?</h1>
            <p>
              Didit estimates your age from one selfie. No account or ID needed.
            </p>
            <p className={s.consent}>
              When you center your face, the camera automatically takes a selfie
              and sends it to Didit for age estimation and a liveness check.{" "}
              <a href={privacy} rel="noreferrer" target="_blank">
                Privacy notice
              </a>
            </p>
            <button className={s.primary} onClick={start}>
              <Icon name="mod-age-estimation" size={24} />
              Check my age
            </button>
            <small>
              <Icon name="lock" size={14} />
              Your selfie isn’t saved.
            </small>
          </>
        ) : (
          <div
            className={s.flow + " ph-no-capture ph-mask"}
            data-clarity-mask="true"
            data-ph-no-capture=""
          >
            {live || waiting ? (
              <>
                <div
                  ref={box}
                  aria-hidden="true"
                  className={frame.stage + " " + s.preview}
                >
                  <div className={frame.face}>
                    <video
                      ref={video}
                      autoPlay
                      muted
                      playsInline
                      className={frame.camera}
                      hidden={waiting}
                      onPlaying={() => setReady(true)}
                    />
                    <canvas
                      ref={snapshot}
                      className={frame.camera}
                      hidden={!waiting}
                    />
                    {!ready && !waiting && (
                      <Icon className={s.spin} name="loading" size={44} />
                    )}
                  </div>
                </div>
                <h1 ref={title} aria-live="polite" tabIndex={-1}>
                  {waiting
                    ? "Estimating your age…"
                    : ready
                      ? guide.message
                      : "Allow camera access"}
                </h1>
                <p style={waiting ? { visibility: "hidden" } : undefined}>
                  {manual
                    ? "Tap Take selfie when you’re ready."
                    : "We’ll take your selfie when the frame turns green."}{" "}
                  Didit receives one photo for age estimation and a liveness
                  check.{" "}
                  <a href={privacy} rel="noreferrer" target="_blank">
                    Privacy notice
                  </a>
                </p>
                {(ready || waiting) && (
                  <button
                    className={manual ? s.primary : s.manual}
                    disabled={waiting}
                    style={waiting ? { visibility: "hidden" } : undefined}
                    onClick={() => void capture()}
                  >
                    <Icon name="camera-3" size={18} />
                    {manual ? "Take selfie" : "Take selfie manually"}
                  </button>
                )}
              </>
            ) : stage === "result" || sample ? (
              <>
                {sample && (
                  <Image
                    unoptimized
                    alt="Example selfie"
                    className={s.example}
                    height={112}
                    src="/try-age-estimation/case-34.jpg"
                    width={112}
                  />
                )}
                <h1 ref={title} tabIndex={-1}>
                  {sample ? "Example result" : "Your estimated age"}
                </h1>
                <output className="ph-no-capture">{sample ? 34 : age}</output>
                <p>
                  {sample
                    ? "This estimate is for the sample photo."
                    : "This is a facial age estimate. Your actual age may differ."}
                </p>
                {!sample && (
                  <button className={s.primary} onClick={start}>
                    <Icon name="refresh" />
                    Try again
                  </button>
                )}
              </>
            ) : (
              <>
                <Icon className={s.blue} name="mod-age-estimation" size={68} />
                <h1 ref={title} tabIndex={-1}>
                  {stage === "unavailable"
                    ? "Age check unavailable"
                    : "Let’s try again"}
                </h1>
                <p>
                  {stage === "unavailable"
                    ? "Live estimates are temporarily unavailable. You can still see an example using a sample selfie."
                    : error}
                </p>
                {stage === "unavailable" ? (
                  <button
                    className={s.primary}
                    onClick={() => setStage("sample")}
                  >
                    See an example
                  </button>
                ) : (
                  <button className={s.primary} onClick={start}>
                    Try again
                  </button>
                )}
              </>
            )}
            <button className={s.back} onClick={reset}>
              {live || stage === "waiting" ? "Cancel" : "Back to start"}
            </button>
          </div>
        )}
      </div>
      {stage === "home" && (
        <button className={s.exampleLink} onClick={() => setStage("sample")}>
          See an example without a camera
        </button>
      )}
      <footer className={s.bar}>
        <div>
          <Link href={privacy} prefetch={false}>
            Privacy
          </Link>
          <Link href="https://didit.me/terms/cookies/" prefetch={false}>
            Cookies
          </Link>
        </div>
        <Link href="https://didit.me/products/age-estimation/" prefetch={false}>
          Age estimation for businesses{" "}
          <Icon name="diagonal-up-right" size={16} />
        </Link>
      </footer>
      <dialog
        ref={help}
        aria-labelledby="how"
        className={s.dialog}
        onClose={() => setHelpOpen(false)}
      >
        <button aria-label="Close" onClick={() => help.current?.close()}>
          <Icon name="close" />
        </button>
        <h2 id="how">How it works</h2>
        <p>
          Allow camera access, center your face in the frame and hold still.
          When the frame turns green, the camera takes one selfie automatically,
          or you can take it manually. Didit checks that the photo shows a live
          person and estimates your age in years.
        </p>
        <p>
          The number is an estimate. It doesn’t prove your date of birth or
          verify your identity.
        </p>
        <a
          href="https://docs.didit.me/core-technology/age-estimation/overview"
          rel="noreferrer"
          target="_blank"
        >
          Age estimation guide <Icon name="diagonal-up-right" size={14} />
        </a>
        <br />
        <a href={benchmark} rel="noreferrer" target="_blank">
          View NIST results <Icon name="diagonal-up-right" size={14} />
        </a>
      </dialog>
    </div>
  );
}
