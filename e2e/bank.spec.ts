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

/** Every /api/bank call, answered by the test; returns what was requested. */
async function mockBank(page: Page) {
  const requests: string[] = [];
  let b2Reads = 0;

  await page.route("**/api/bank/**", (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());

    requests.push(`${request.method()} ${pathname}`);

    if (request.method() === "POST" && pathname === "/api/bank/links") {
      return json(route, {
        link_id: "L2",
        origin: VERIFY,
        frame_id: "frm_abcdefgh12",
        client_token: "blt_abcdefghijklmnopqrst",
        parent_origin: new URL(page.url()).origin,
        hosted_url: `${VERIFY}/bank/link/abcdefgh12345`,
      });
    }
    if (pathname === "/api/bank/connections/B2") {
      // The first read fails; the read after the reload succeeds.
      b2Reads += 1;

      return b2Reads === 1
        ? json(route, { error: "try later" }, 503)
        : json(route, connection("B2", "Second Bank"));
    }
    if (pathname === "/api/bank/connections/B1") {
      return json(route, connection("B1", "First Bank"));
    }

    return json(route, { error: "unexpected" }, 404);
  });

  // The hosted frame: a stand-in that reports a finished link with two banks.
  await page.route(`${VERIFY}/**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<!doctype html><html><body><p>Bank Link</p><script>
parent.postMessage({ type: "didit:ready" }, "*");
setTimeout(function () {
  parent.postMessage({
    type: "didit:bank_link:success",
    v: 1,
    data: { link_id: "L2", connection_ids: ["B1", "B2"] }
  }, "*");
}, 300);
</script></body></html>`,
    }),
  );

  return requests;
}

test("single-institution mode tracks only the winning connection across a failed read and a reload", async ({
  page,
}) => {
  const requests = await mockBank(page);

  await page.goto("/bank");

  // One bank only.
  const multiple = page.getByRole("switch", {
    name: "Allow multiple institutions",
  });

  await expect(multiple).toBeChecked();
  await multiple.uncheck();

  await page.getByTestId("bank-connect").click();
  await expect(page.getByTestId("bank-modal")).toBeVisible();

  // The frame reports B1 and B2; B2's first read fails.
  await expect(page.getByText("Some connections could not be read.")).toBeVisible();
  await expect(page.getByTestId("bank-result")).toHaveCount(0);

  // A reload keeps the run, reads B2 again and shows only it.
  await page.reload();

  const result = page.getByTestId("bank-result");

  await expect(result).toBeVisible();
  await expect(result).toContainText("Second Bank");
  await expect(result).not.toContainText("First Bank");
  await expect(result).toContainText("1 connection");

  // B1 was never read, before the reload or after it.
  expect(requests.filter((call) => call.endsWith("/api/bank/connections/B1"))).toHaveLength(0);
  expect(requests.filter((call) => call.endsWith("/api/bank/connections/B2"))).toHaveLength(2);
});
