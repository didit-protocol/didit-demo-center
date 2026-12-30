type Face = {
  x: number;
  y: number;
  width: number;
  tilt: number;
  turn: number;
  exposure?: "dark" | "bright";
};
export type Guide = { message: string; progress: number; manual?: boolean };
export const initialGuide: Guide = { message: "Center your face", progress: 0 };

export function faceGuide(faces: Face[]) {
  if (!faces.length) return "Fit your face in the frame";
  if (faces.length > 1) return "Only one face at a time";
  const { x, y, width, tilt, turn, exposure } = faces[0]!;

  if (![x, y, width, tilt, turn].every(Number.isFinite))
    return initialGuide.message;
  if (width < 0.35) return "Move closer";
  if (width > 0.6) return "Move back a little";
  if (Math.abs(x - 0.5) > 0.075) return "Center your face";
  if (y < 0.39) return "Move down a little";
  // The detector centers on facial features, below the midpoint of the whole head.
  if (y > 0.64) return "Move up a little";
  if (tilt > width * 0.11 || turn > width * 0.14) return "Look straight ahead";
  if (exposure === "dark") return "Find more light";
  if (exposure === "bright") return "Move out of direct light";

  return "";
}

export function drawSelfie(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  const size = Math.min(video.videoWidth, video.videoHeight);

  if (!size) throw new Error("No camera frame");
  const side = Math.min(size, 1024);

  if (canvas.width !== side || canvas.height !== side)
    canvas.width = canvas.height = side;
  const ctx = canvas.getContext("2d");

  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(
    video,
    (video.videoWidth - size) / 2,
    (video.videoHeight - size) / 2,
    size,
    size,
    0,
    0,
    side,
    side,
  );
}

export function startGuide(
  video: HTMLVideoElement,
  update: (guide: Guide) => void,
  shoot: () => void,
  snapshot?: HTMLCanvasElement | null,
) {
  let worker: Worker | undefined;
  let timer: number, watchdog: number;
  let stopped = false;
  let anchor: Face | undefined;
  let since = 0,
    lastSample = 0,
    lastFrame = -1,
    sent = 0;
  // A live stream's playback clock can advance while its camera is frozen.
  let presented = 0;
  let frameCallback: number | undefined;

  function onFrame() {
    if (stopped) return;
    presented++;
    frameCallback = video.requestVideoFrameCallback(onFrame);
  }
  const eligible = () =>
    !document.hidden &&
    document.hasFocus() &&
    !document.querySelector("dialog[open]") &&
    !video.paused &&
    video.readyState >= 2 &&
    !!video.srcObject;

  function reset() {
    anchor = undefined;
    update(initialGuide);
  }
  function stop() {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(watchdog);
    if (frameCallback !== undefined)
      video.cancelVideoFrameCallback(frameCallback);
    worker?.terminate();
    document.removeEventListener("visibilitychange", reset);
    window.removeEventListener("blur", reset);
  }
  function fallback() {
    if (stopped) return;
    stop();
    update({ ...initialGuide, manual: true });
  }
  function next() {
    timer = window.setTimeout(sample, 100);
  }
  async function sample() {
    if (stopped) return;
    const frame =
      frameCallback !== undefined
        ? presented
        : video.getVideoPlaybackQuality?.().totalVideoFrames ||
          video.currentTime;

    if (!eligible() || frame === lastFrame || !frame) {
      if (!eligible() || performance.now() - lastSample > 450) reset();
      next();

      return;
    }
    const side = Math.min(video.videoWidth, video.videoHeight);

    lastFrame = frame;
    sent = performance.now();
    watchdog = window.setTimeout(fallback, 3000);
    try {
      // Never grab a newer, unchecked camera frame after the worker replies.
      if (snapshot) drawSelfie(video, snapshot);
      const bitmap = await createImageBitmap(
        snapshot ?? video,
        snapshot ? 0 : Math.floor((video.videoWidth - side) / 2),
        snapshot ? 0 : Math.floor((video.videoHeight - side) / 2),
        snapshot?.width ?? side,
        snapshot?.height ?? side,
        { resizeWidth: 256, resizeHeight: 256 },
      );

      if (stopped) {
        bitmap.close();

        return;
      }
      worker!.postMessage(bitmap, [bitmap]);
    } catch {
      fallback();
    }
  }
  function receive({ data }: MessageEvent<Face[] | "ready" | "unavailable">) {
    if (stopped) return;
    clearTimeout(watchdog);
    if (data === "unavailable") {
      fallback();

      return;
    }
    if (data === "ready") {
      next();

      return;
    }
    const now = performance.now();

    if (!eligible() || now - sent > 500) {
      reset();
      next();

      return;
    }
    const message = faceGuide(data);
    const face = data[0];

    if (message || !face) {
      anchor = undefined;
      update({ message, progress: 0 });
    } else {
      // Compare to the start of the hold so slow drift also restarts the timer.
      if (
        !anchor ||
        now - lastSample > 450 ||
        Math.hypot(anchor.x - face.x, anchor.y - face.y) > 0.04 ||
        Math.abs(anchor.width - face.width) > 0.05
      ) {
        anchor = face;
        since = now;
      }
      lastSample = now;
      const progress = Math.min(1, (now - since) / 1400);

      update({ message: "Hold still", progress });
      if (progress === 1) {
        stop();
        shoot();

        return;
      }
    }
    next();
  }
  try {
    if (typeof video.requestVideoFrameCallback === "function")
      frameCallback = video.requestVideoFrameCallback(onFrame);
    document.addEventListener("visibilitychange", reset);
    window.addEventListener("blur", reset);
    worker = new Worker("/try-age-estimation/detector/worker.js");
    worker.onmessage = receive;
    worker.onerror = fallback;
    watchdog = window.setTimeout(fallback, 8000);
  } catch {
    fallback();
  }

  return stop;
}
