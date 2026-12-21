import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * The Bank Verification demo (/bank) in single-institution mode: the frame
 * reports two connections, only the winning one (B2) is ever read, its first
 * read fails, and after a reload it is the only bank in the live result.
 *
 *   npm run build && npm run test:e2e:bank
 */

const STAGING = process.env.NEXT_PUBLIC_IS_STAGING !== "false";
const VERIFY = STAGING
  ? "https://verify.staging.didit.me"
  : "https://verify.didit.me";

// Ids are UUIDs, as the routes validate them.
const L2 = "6f1c2a9e-4b7d-4c3e-9a10-2b5d8e7f0c12";
const B1 = "6f1c2a9e-4b7d-4c3e-9a10-2b5d8e7f0c21";
const B2 = "6f1c2a9e-4b7d-4c3e-9a10-2b5d8e7f0c22";

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

const connection = (id: string, name: string) => ({
  id,
  access: "ongoing",
  status: "active",
  institution: { name, country: "ESP", logo_url: null },
  consent_expires_at: null,
  accounts: [],
});

/** Every /api/bank call, answered by the test; returns how often each was hit. */
async function mockBank(page: Page) {
  const counts = { linkPosts: 0, b1Reads: 0, b2Reads: 0 };

  await page.route("**/api/bank/**", (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());

    if (request.method() === "POST" && pathname === "/api/bank/links") {
      counts.linkPosts += 1;

      return json(route, {
        link_id: L2,
        origin: VERIFY,
        frame_id: "frm_abcdefgh12",
        client_token: "blt_abcdefghijklmnopqrst",
        parent_origin: new URL(page.url()).origin,
        hosted_url: `${VERIFY}/bank/link/abcdefgh12345`,
      });
    }
    if (pathname === `/api/bank/connections/${B2}`) {
      // The first read fails; the read after the reload succeeds.
      counts.b2Reads += 1;

      return counts.b2Reads === 1
        ? json(route, { error: "try later" }, 503)
        : json(route, connection(B2, "Second Bank"));
    }
    if (pathname === `/api/bank/connections/${B1}`) {
      counts.b1Reads += 1;

      return json(route, connection(B1, "First Bank"));
    }

    return json(route, { error: "unexpected" }, 404);
  });

  // The hosted frame: a stand-in with a button that reports a finished link
  // with two banks, so the test decides when it happens.
  await page.route(`${VERIFY}/**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<!doctype html><html><body><p>Bank Link</p>
<button id="mock-complete">Complete</button><script>
parent.postMessage({ type: "didit:ready" }, "*");
document.getElementById("mock-complete").onclick = function () {
  parent.postMessage({
    type: "didit:bank_link:success",
    v: 1,
    data: { link_id: "${L2}", connection_ids: ["${B1}", "${B2}"] }
  }, "*");
};
</script></body></html>`,
    }),
  );

  return counts;
}

test("single-institution mode tracks only the winning connection across a failed read and a reload", async ({
  page,
}) => {
  const counts = await mockBank(page);

  await page.goto("/bank");

  // One bank only.
  await page.getByText("Demo settings", { exact: true }).click();
  const multiple = page.getByRole("switch", {
    name: "Allow multiple institutions",
  });

  await expect(multiple).toBeChecked();
  await multiple.uncheck();

  await page.getByTestId("bank-connect").click();
  await expect(page.getByTestId("bank-modal")).toBeVisible();

  // The frame is up: the stand-in's button reports B1 and B2.
  const frame = page.frameLocator('iframe[title="Connect your bank account"]');

  await frame.locator("#mock-complete").click();

  // B2's first read fails; B1 is never tracked.
  await expect(
    page.getByText("Some connections could not be read."),
  ).toBeVisible();
  await expect(page.getByTestId("bank-result")).toHaveCount(0);
  expect(counts).toEqual({ linkPosts: 1, b1Reads: 0, b2Reads: 1 });

  // A reload keeps the run, reads B2 again and shows only it.
  await page.reload();

  const result = page.getByTestId("bank-result");

  await expect(result).toBeVisible();
  await expect(result).toContainText("Second Bank");
  await expect(result).not.toContainText("First Bank");
  await expect(result).toContainText("1 connection");

  // No new link, B2 read once more, B1 never.
  expect(counts).toEqual({ linkPosts: 1, b1Reads: 0, b2Reads: 2 });
});

test("bank demo settings and API example", async ({ page }) => {
  const counts = await mockBank(page);

  await page.goto("/bank");

  const connect = page.getByTestId("bank-connect");
  const example = page.getByRole("link", { name: "View API example" });

  await expect(connect).toBeVisible();
  await expect(connect).toBeEnabled();
  await expect(example).toHaveAttribute("href", "#api-call");

  await page.getByText("Demo settings", { exact: true }).click();
  await page.getByRole("radio", { name: "Workflow", exact: true }).check();
  await expect(
    page.getByRole("radio", { name: "Workflow", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("radio", { name: "Ongoing", exact: true }),
  ).toBeHidden();
  await page.getByRole("radio", { name: "Bank Link", exact: true }).check();
  await page.getByRole("radio", { name: "One-time", exact: true }).check();
  await expect(
    page.getByRole("radio", { name: "One-time", exact: true }),
  ).toBeChecked();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(counts).toEqual({ linkPosts: 0, b1Reads: 0, b2Reads: 0 });

  await example.click();
  await expect(page).toHaveURL(/#api-call$/);
});

test("bank previews use vector screens on the hub and in the gallery", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator("#bank .bank-examples");

  await expect(card.locator("svg.bank-screen")).toHaveCount(2);
  await expect(card.locator("img")).toHaveCount(0);
  await page.goto("/bank");
  const gallery = page.getByRole("region", { name: "Verification preview" });

  await expect(gallery.locator("svg.bank-screen")).toHaveCount(3);
  await gallery.getByRole("button", { name: "Next preview" }).click();
  await gallery.getByRole("button", { name: "Enlarge preview" }).click();
  const dialog = page.getByRole("dialog", { name: "Product preview" });
  const active = dialog.locator("svg.bank-screen[data-position=center]");

  await expect(active).toContainText("Current account");
  await expect(active).toBeVisible();
  await dialog.getByRole("button", { name: "Next preview" }).click();
  await expect(active).toContainText("Bank account linked");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
