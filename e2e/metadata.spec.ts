import { expect, test } from "@playwright/test";

import { indexablePaths } from "../lib/seo";
import legacyDescriptions from "../tests/fixtures/legacy-meta-descriptions.json";

// DID-13358 owns the existing out-of-range descriptions. Any new or edited
// description must meet the published length rule.
const legacy: Record<string, string> = legacyDescriptions;

test("indexable pages serve distinct metadata and their own canonical", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  const titles = new Set<string>();
  const descriptions = new Set<string>();

  try {
    for (const path of indexablePaths()) {
      const response = await page.goto(path);

      expect(response?.status(), path).toBe(200);
      const canonical = page.locator('link[rel="canonical"]');

      await expect(canonical).toHaveCount(1);
      const url = new URL((await canonical.getAttribute("href"))!);

      expect(url.pathname + url.search + url.hash, path).toBe(path);
      expect(url.origin).toBe(
        process.env.NEXT_PUBLIC_IS_STAGING === "true"
          ? "https://demos.staging.didit.me"
          : "https://demos.didit.me",
      );

      const title = await page.title();
      const descriptionTag = page.locator('meta[name="description"]');

      await expect(descriptionTag).toHaveCount(1);
      const description = await descriptionTag.getAttribute("content");

      expect(title.trim(), path).toBeTruthy();
      expect(titles.has(title), path).toBe(false);
      expect(description?.trim(), path).toBeTruthy();
      expect(descriptions.has(description!), path).toBe(false);
      if (description !== legacy[path]) {
        expect(description!.length, path).toBeGreaterThanOrEqual(120);
        expect(description!.length, path).toBeLessThanOrEqual(160);
      }
      titles.add(title);
      descriptions.add(description!);
    }
  } finally {
    await page.close();
  }
});
