// Detector runtime and model copied from fe-didit-verification/public/detectors.
// Frames stay local. Return only normalized geometry and exposure guidance.
importScripts("./tiny-face-detector.js");

const meter = new OffscreenCanvas(32, 32).getContext("2d", { willReadFrequently: true });

function exposure(frame, box) {
  // Meter the central face, so a bright window behind it doesn't hide a silhouette.
  const side = box.width * 0.72;
  meter.drawImage(
    frame,
    box.originX + (box.width - side) / 2,
    box.originY + (box.height - side) / 2,
    side,
    side,
    0,
    0,
    32,
    32
  );
  const { data } = meter.getImageData(0, 0, 32, 32);
  let dark = 0,
    clipped = 0;
  for (let i = 0; i < data.length; i += 4) {
    const light = (data[i] + 2 * data[i + 1] + data[i + 2]) / 4;
    if (light < 35) dark++;
    if (light >= 248) clipped++;
  }
  if (dark > 0.9 * 1024) return "dark";
  if (clipped > 0.35 * 1024) return "bright";
}

TinyFaceDetector.create(
  {
    wasmUrl: "./face-detector.wasm",
    fallbackWasmUrl: "./face-detector-nosimd.wasm",
    modelUrl: "./blazeface.bin"
  },
  // A lower-confidence bystander can block a capture, never authorize one.
  { runningMode: "VIDEO", minDetectionConfidence: 0.45 }
)
  .then((detector) => {
    self.onmessage = ({ data: frame }) => {
      try {
        const { detections } = detector.detectForVideo(frame, performance.now());
        if (!detections.some((d) => d.categories[0].score >= 0.65)) {
          self.postMessage([]);
          return;
        }
        self.postMessage(
          detections.map(({ boundingBox: b, keypoints: [left, right, nose] }) => ({
            x: (b.originX + b.width / 2) / frame.width,
            y: (b.originY + b.height / 2) / frame.height,
            width: b.width / frame.width,
            tilt: Math.abs(left.y - right.y),
            turn: Math.abs(nose.x - (left.x + right.x) / 2),
            exposure: detections.length === 1 ? exposure(frame, b) : undefined
          }))
        );
      } finally {
        frame.close();
      }
    };
    self.postMessage("ready");
  })
  .catch(() => self.postMessage("unavailable"));
