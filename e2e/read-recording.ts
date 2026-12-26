import fs from "node:fs";
import path from "node:path";

// Recorded step-up links must stay on the origin intercepted by Playwright.
export function readRecording<T>(
  directory: string,
  name: string,
  verify: string,
): T {
  const json = fs.readFileSync(path.join(directory, `${name}.json`), "utf8");

  return JSON.parse(
    json.replaceAll("https://verify.staging.didit.me/", verify + "/"),
  );
}
