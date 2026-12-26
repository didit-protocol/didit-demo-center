// .github/workflows/typecheck.yml overlaps the four validation checks into two
// bounded waves after type generation, preserving every exit status, log output
// and the 300-second unit test timeout. Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WORKFLOW = readFileSync(path.join(ROOT, ".github/workflows/typecheck.yml"), "utf8");

// Cross-platform timeout shim so Wave 2 tests never depend on GNU `timeout` (absent on stock macOS).
const TIMEOUT_SHIM_CJS = `
const { spawn } = require("node:child_process");
const { appendFileSync } = require("node:fs");

const [durationArg, cmd, ...args] = process.argv.slice(2);
const durationSec = Number(durationArg);
if (!Number.isFinite(durationSec) || durationSec <= 0 || !cmd) {
  process.stderr.write("invalid timeout arguments\\n");
  process.exit(125);
}
if (process.env.WAVE_TIMEOUT_LOG) {
  appendFileSync(process.env.WAVE_TIMEOUT_LOG, [durationArg, cmd, ...args].join(" ") + "\\n");
}

const overrideMs = Number(process.env.WAVE_TIMEOUT_OVERRIDE_MS);
const limitMs = Number.isFinite(overrideMs) && overrideMs > 0 ? overrideMs : durationSec * 1000;

const child = spawn(cmd, args, { stdio: "inherit", detached: true });
let timedOut = false;

function killGroup(signal) {
  if (!child.pid) return;
  try {
    process.kill(-child.pid, signal);
  } catch {
    try {
      child.kill(signal);
    } catch {}
  }
}

const timer = setTimeout(() => {
  timedOut = true;
  killGroup("SIGTERM");
  setTimeout(() => killGroup("SIGKILL"), 250).unref();
}, limitMs);
timer.unref();

child.on("exit", (code, signal) => {
  clearTimeout(timer);
  if (timedOut) process.exit(124);
  if (signal) process.exit(128);
  process.exit(code ?? 1);
});
`;

function extractStepScript(workflowText, stepName) {
  const escaped = stepName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = workflowText.match(
    new RegExp(
      `- name: ${escaped}\\n(?:[ ]+(?:[\\w-]+:[^\\n]*|#[^\\n]*)\\n)*?[ ]+run: \\|\\n((?:[ ]{10,}[^\\n]*\\n|\\n)+)`,
    ),
  );
  assert.ok(match, `missing step "${stepName}" with block run script`);
  return match[1]
    .split("\n")
    .map((line) => line.replace(/^ {10}/, ""))
    .join("\n");
}

function runWaveWithStub(t, script, pnpmStubBody, options = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "typecheck-wave-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const binDir = path.join(dir, "bin");
  const pnpmPath = path.join(binDir, "pnpm");
  const timeoutShimScript = path.join(dir, "timeout-shim.cjs");
  const timeoutPath = path.join(binDir, "timeout");
  const timeoutLogPath = path.join(dir, "timeout.log");

  mkdirSync(binDir, { recursive: true });
  writeFileSync(pnpmPath, `#!/usr/bin/env bash\nset -euo pipefail\n${pnpmStubBody}\n`);
  chmodSync(pnpmPath, 0o755);

  writeFileSync(timeoutShimScript, TIMEOUT_SHIM_CJS);
  writeFileSync(timeoutPath, `#!/usr/bin/env bash\nexec "$WAVE_NODE" "$WAVE_TMP/timeout-shim.cjs" "$@"\n`);
  chmodSync(timeoutPath, 0o755);

  const env = {
    ...process.env,
    PATH: `${binDir}:${process.env.PATH}`,
    WAVE_TMP: dir,
    WAVE_NODE: process.execPath,
    WAVE_TIMEOUT_LOG: timeoutLogPath,
  };
  if (options.timeoutOverrideMs != null) {
    env.WAVE_TIMEOUT_OVERRIDE_MS = String(options.timeoutOverrideMs);
  }

  const result = spawnSync("bash", ["-euo", "pipefail", "-c", script], {
    cwd: dir,
    env,
    encoding: "utf8",
    timeout: 15_000,
  });

  let timeoutCalls = [];
  try {
    timeoutCalls = readFileSync(timeoutLogPath, "utf8").trim().split("\n").filter(Boolean);
  } catch {}

  return { code: result.status, out: result.stdout + result.stderr, timeoutCalls };
}

test("typecheck workflow keeps job identity, setup, permissions and all four checks", () => {
  assert.match(WORKFLOW, /^name: typecheck$/m);
  assert.match(WORKFLOW, /^  typecheck:$/m);
  assert.match(WORKFLOW, /^permissions:\n  contents: read$/m);
  assert.match(WORKFLOW, /run: pnpm install/);
  assert.match(WORKFLOW, /run: pnpm exec next typegen/);

  const wave1 = extractStepScript(WORKFLOW, "Type check and lint");
  const wave2 = extractStepScript(WORKFLOW, "Check unused files and run unit tests");

  assert.match(wave1, /\bpnpm typecheck\b/);
  assert.match(wave1, /\bpnpm lint:check\b/);
  assert.match(wave2, /\bpnpm check:unused-files\b/);
  assert.match(wave2, /\btimeout 300 pnpm test\b/);
});

test("wave 1 runs typecheck and lint concurrently and propagates every failure", (t) => {
  const wave1 = extractStepScript(WORKFLOW, "Type check and lint");

  // Barrier proves both commands run at the same time (sequential execution would deadlock and fail).
  const overlap = runWaveWithStub(
    t,
    wave1,
    `
    case "$1" in
      typecheck)
        touch "$WAVE_TMP/tc.started"
        i=0
        while [ "$i" -lt 40 ]; do [ -f "$WAVE_TMP/lint.started" ] && break; sleep 0.05; i=$((i + 1)); done
        [ -f "$WAVE_TMP/lint.started" ] || { echo "lint never overlapped"; exit 9; }
        echo "typecheck ok"
        ;;
      lint:check)
        touch "$WAVE_TMP/lint.started"
        i=0
        while [ "$i" -lt 40 ]; do [ -f "$WAVE_TMP/tc.started" ] && break; sleep 0.05; i=$((i + 1)); done
        [ -f "$WAVE_TMP/tc.started" ] || { echo "typecheck never overlapped"; exit 9; }
        echo "lint ok"
        ;;
      *) exit 99 ;;
    esac
    `,
  );
  assert.equal(overlap.code, 0, overlap.out);
  assert.match(overlap.out, /typecheck ok/);
  assert.match(overlap.out, /lint ok/);

  const tcFail = runWaveWithStub(
    t,
    wave1,
    `
    case "$1" in
      typecheck) echo "TS2322 error"; exit 2 ;;
      lint:check) echo "lint clean"; exit 0 ;;
    esac
    `,
  );
  assert.equal(tcFail.code, 2);
  assert.match(tcFail.out, /::error::Type check failed \(exit 2\)/);
  assert.match(tcFail.out, /TS2322 error/);
  assert.match(tcFail.out, /lint clean/);

  const lintFail = runWaveWithStub(
    t,
    wave1,
    `
    case "$1" in
      typecheck) echo "typecheck clean"; exit 0 ;;
      lint:check) echo "eslint error"; exit 3 ;;
    esac
    `,
  );
  assert.equal(lintFail.code, 3);
  assert.match(lintFail.out, /::error::Lint failed \(exit 3\)/);
  assert.match(lintFail.out, /typecheck clean/);
  assert.match(lintFail.out, /eslint error/);

  const bothFail = runWaveWithStub(
    t,
    wave1,
    `
    case "$1" in
      typecheck) echo "tc boom"; exit 2 ;;
      lint:check) echo "lint boom"; exit 3 ;;
    esac
    `,
  );
  assert.notEqual(bothFail.code, 0);
  assert.match(bothFail.out, /::error::Type check failed \(exit 2\)/);
  assert.match(bothFail.out, /::error::Lint failed \(exit 3\)/);
  assert.match(bothFail.out, /tc boom/);
  assert.match(bothFail.out, /lint boom/);
});

test("wave 2 runs knip and unit tests concurrently, propagates failures and enforces the timeout", (t) => {
  const wave2 = extractStepScript(WORKFLOW, "Check unused files and run unit tests");

  const overlap = runWaveWithStub(
    t,
    wave2,
    `
    case "$1" in
      check:unused-files)
        touch "$WAVE_TMP/knip.started"
        i=0
        while [ "$i" -lt 40 ]; do [ -f "$WAVE_TMP/test.started" ] && break; sleep 0.05; i=$((i + 1)); done
        [ -f "$WAVE_TMP/test.started" ] || { echo "test never overlapped"; exit 9; }
        echo "knip ok"
        ;;
      test)
        touch "$WAVE_TMP/test.started"
        i=0
        while [ "$i" -lt 40 ]; do [ -f "$WAVE_TMP/knip.started" ] && break; sleep 0.05; i=$((i + 1)); done
        [ -f "$WAVE_TMP/knip.started" ] || { echo "knip never overlapped"; exit 9; }
        echo "tests ok"
        ;;
      *) exit 99 ;;
    esac
    `,
  );
  assert.equal(overlap.code, 0, overlap.out);
  assert.deepEqual(overlap.timeoutCalls, ["300 pnpm test"]);
  assert.match(overlap.out, /knip ok/);
  assert.match(overlap.out, /tests ok/);

  const knipFail = runWaveWithStub(
    t,
    wave2,
    `
    case "$1" in
      check:unused-files) echo "unused file found"; exit 1 ;;
      test) echo "tests passed"; exit 0 ;;
    esac
    `,
  );
  assert.equal(knipFail.code, 1);
  assert.deepEqual(knipFail.timeoutCalls, ["300 pnpm test"]);
  assert.match(knipFail.out, /::error::Check unused files failed \(exit 1\)/);
  assert.match(knipFail.out, /unused file found/);
  assert.match(knipFail.out, /tests passed/);

  const testFail = runWaveWithStub(
    t,
    wave2,
    `
    case "$1" in
      check:unused-files) echo "knip clean"; exit 0 ;;
      test) echo "test assertion failed"; exit 4 ;;
    esac
    `,
  );
  assert.equal(testFail.code, 4);
  assert.deepEqual(testFail.timeoutCalls, ["300 pnpm test"]);
  assert.match(testFail.out, /::error::Run unit tests failed \(exit 4\)/);
  assert.match(testFail.out, /knip clean/);
  assert.match(testFail.out, /test assertion failed/);

  // Keep the verbatim `timeout 300 pnpm test` command and enforce a 150ms deadline in the Node shim to prove exit 124 propagates.
  const timedOut = runWaveWithStub(
    t,
    wave2,
    `
    case "$1" in
      check:unused-files) echo "knip clean"; exit 0 ;;
      test) echo "hanging test"; sleep 5 ;;
    esac
    `,
    { timeoutOverrideMs: 150 },
  );
  assert.equal(timedOut.code, 124);
  assert.deepEqual(timedOut.timeoutCalls, ["300 pnpm test"]);
  assert.match(timedOut.out, /::error::Run unit tests failed \(exit 124\)/);
  assert.match(timedOut.out, /hanging test/);
});
