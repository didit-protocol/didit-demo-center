import fs from "node:fs";
import path from "node:path";

import { expect, test, type Page, type Route } from "@playwright/test";

import { EXAMPLE_WORKFLOW_ID } from "../lib/product-demos/define";

/**
 * The product demos end to end, on desktop and on a phone: the hub's grid,
 * one live demo (Liveness) on Didit's recorded staging answers
 * (tests/fixtures/product-demos), one sample, and the old routes.
 *
 *   npm run build && npm run test:e2e:product-demos
 */

const FIXTURE = JSON.parse(
  fs.readFileSync(
    path.join(
      __dirname,
      "..",
      "tests",
      "fixtures",
      "product-demos",
      "liveness.json",
    ),
    "utf8",
  ),
);
const STAGING = process.env.NEXT_PUBLIC_IS_STAGING !== "false";
const VERIFY = STAGING
  ? "https://verify.staging.didit.me"
  : "https://verify.didit.me";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

/** The app's own session route, answered from the recording. */
async function mockLiveness(page: Page) {
  const calls: string[] = [];

  await page.route("**/api/product-demos/**", (route) => {
    const request = route.request();

    calls.push(`${request.method()} ${new URL(request.url()).pathname}`);
    if (request.method() === "POST")
      return json(route, {
        ...FIXTURE.create,
        url: VERIFY + new URL(FIXTURE.create.url).pathname,
      });

    return json(route, { decision: FIXTURE.approved, didit: [] });
  });
  // Didit's hosted flow in the SDK modal: a stand-in that reports completion.
  await page.route(`${VERIFY}/**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<!doctype html><html><body style="display:grid;place-items:center;min-height:90vh">
<button id="done">Complete</button><script>
parent.postMessage({ type: "didit:ready" }, "*");
document.getElementById("done").onclick = function () {
  parent.postMessage({ type: "didit:completed", data: { sessionId: "${FIXTURE.create.sessionId}", status: "Approved" } }, "*");
};</script></body></html>`,
    }),
  );

  return calls;
}

test("the shared header and website footer work across demo pages", async ({
  page,
}) => {
  await page.route("https://status.didit.me/api/v2/status.json", (route) =>
    json(route, { status: { indicator: "maintenance" } }),
  );
  await page.goto("/product-demos/core-kyc");
  const header = page.getByRole("banner");
  const footer = page.getByRole("contentinfo", { name: "Footer" });

  await expect(header).toHaveCSS("height", "72px");
  await expect(header.getByRole("img", { name: "Didit" })).toHaveCSS(
    "height",
    "24px",
  );
  if (isPhone(page)) {
    const menu = header.getByLabel("Open navigation menu");

    await menu.click();
    await expect(
      header.getByRole("navigation", { name: "Mobile navigation" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await footer.getByRole("button", { name: "Products" }).click();
  } else {
    await expect(
      header.getByRole("link", { name: "Talk to us" }),
    ).toHaveAttribute("href", "https://didit.me/get-a-demo/");
    await expect(header.getByRole("link", { name: "Status" })).toHaveAttribute(
      "title",
      "Under maintenance",
    );
  }
  await expect(
    footer.getByRole("link", { name: "Under maintenance" }),
  ).toBeVisible();
  await expect(
    footer.getByRole("link", { name: "All products", exact: true }),
  ).toHaveAttribute("href", "https://didit.me/products/");
  await footer.getByText("All links", { exact: true }).click();
  await expect(footer.locator("details")).toHaveAttribute("open", "");
  await expect(
    footer.locator('a[href="https://docs.didit.me/integration/webhooks/"]'),
  ).toBeVisible();
  await expect(
    footer.locator(
      'a[href="https://didit.me/solutions/age-verification/#iso-27566"]',
    ),
  ).toBeVisible();
  await header.getByRole("link", { name: "Search demos" }).click();
  await expect(
    page.getByRole("combobox", { name: "Search demos" }),
  ).toBeFocused();
});

test("the hub lists all 18 product demos with the family filter", async ({
  page,
}) => {
  await page.goto("/#product-demos");
  const section = page.getByTestId("product-demos");

  await expect(
    section.getByRole("heading", { name: "Product demos" }),
  ).toBeVisible();
  await expect(section.getByRole("listitem")).toHaveCount(18);
  await expect(section.getByText("Live", { exact: true })).toHaveCount(9);
  await expect(section.getByText("Coming soon")).toHaveCount(1);
  await expect(
    section.getByText("Sample decision", { exact: true }),
  ).toHaveCount(8);

  if (isPhone(page)) {
    const header = page.getByRole("banner");
    const centers = await header
      .locator("summary, a[aria-label='Search demos']")
      .evaluateAll((buttons) =>
        buttons.map(
          (b) =>
            b.getBoundingClientRect().top +
            b.getBoundingClientRect().height / 2,
        ),
      );

    expect(centers).toHaveLength(2);
    expect(Math.abs(centers[0] - centers[1])).toBeLessThan(1);
  }
  await section.getByRole("button", { name: /^All/ }).press("End");
  await expect(
    section.getByRole("button", { name: /^Transactions/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(section.getByRole("listitem")).toHaveCount(3);
  await page.keyboard.press("ArrowLeft");
  await expect(
    section.getByRole("button", { name: /^Business/ }),
  ).toBeFocused();
  await expect(section.getByRole("listitem")).toHaveCount(2);
  await expect(page).toHaveURL(/family=business#product-demos$/);
  await page.reload();
  await expect(section.getByRole("listitem")).toHaveCount(2);
  await section.getByRole("button", { name: /^Identity/ }).click();
  await expect(section.getByRole("listitem")).toHaveCount(10);
  await section.getByRole("button", { name: /^All/ }).click();

  await section.getByRole("link", { name: /^Liveness/ }).click();
  await expect(page).toHaveURL(/\/product-demos\/liveness$/);
});

test("Liveness: start, finish the selfie, see the decision, the feed and the console view", async ({
  page,
}) => {
  const calls = await mockLiveness(page);

  await page.goto("/product-demos/liveness");
  const demo = page.getByTestId("product-demo");

  await expect(demo.getByRole("heading", { name: "Liveness" })).toBeVisible();
  await expect(demo.getByText("Identity · Biometrics")).toBeVisible();
  await expect(demo.getByText("About 30 seconds")).toBeVisible();
  await expect(demo.getByLabel("The call behind this demo")).toContainText(
    `"workflow_id": "${EXAMPLE_WORKFLOW_ID}"`,
  );

  await demo.getByRole("button", { name: "Start the demo" }).click();
  await page
    .frameLocator(`iframe[src^="${VERIFY}"]`)
    .getByRole("button", { name: "Complete" })
    .press("Enter");

  const decision = page.getByTestId("decision");

  await expect(decision).toContainText("Approved");
  await expect(decision).toContainText("Passed · 99.4");
  await expect(decision).toContainText("Residential · no VPN");
  await expect(decision).toContainText(`S-${FIXTURE.approved.session_number}`);
  expect(calls).toEqual([
    "POST /api/product-demos/liveness/session",
    "GET /api/product-demos/liveness/session",
  ]);

  const feed = page.getByTestId("didit-live");

  // On a phone the feed opens by itself for a new event, or sits in the pill.
  if (isPhone(page) && !(await feed.isVisible()))
    await page.getByRole("button", { name: /Didit live, 3 checks/ }).click();

  await expect(feed).toContainText("Liveness passed");
  await expect(feed).toContainText("IP analysis");
  await expect(feed).toContainText("Session created");

  await demo
    .getByRole("button", { name: "Open the console view" })
    .first()
    .click();
  const console = page.getByRole("dialog", { name: "Console view" });

  await expect(console).toContainText("Demo visitor");
  await expect(console).toContainText(FIXTURE.approved.vendor_data);
  await expect(console).toContainText("One timeline, every Didit product");
  await console.getByRole("button", { name: "Close the console view" }).click();

  await demo.getByRole("button", { name: "Run it again" }).click();
  await expect(
    demo.getByRole("button", { name: "Start the demo" }),
  ).toBeVisible();
});

test("a sample shows its fixture decision and sends nothing", async ({
  page,
}) => {
  const sent: string[] = [];

  page.on("request", (request) => {
    if (request.url().includes("/api/product-demos/")) sent.push(request.url());
  });
  await page.goto("/product-demos/transaction-monitoring");
  const demo = page.getByTestId("product-demo");
  const sample = demo.getByRole("region", { name: "Sample decision" });

  await expect(sample).toContainText("TX-81204");
  await expect(demo.getByText("No data sent")).toBeVisible();
  await expect(sample).toContainText("5,000.00 EUR");
  await expect(sample).toContainText("In review");
  await expect(sample).toContainText("New payee, 5,000 EUR or more");
  await expect(demo.getByLabel("The request and the response")).toContainText(
    '"risk_score": 38',
  );
  await expect(
    demo.getByRole("link", { name: "Open the Alder demo" }),
  ).toHaveAttribute("href", "/fintech");
  expect(sent).toEqual([]);
});

test("the old routes open the new pages", async ({ page }) => {
  await page.goto("/?demo=liveness");
  await expect(page).toHaveURL(/\/product-demos\/liveness$/);
  await page.goto("/modules?demo=txn");
  await expect(page).toHaveURL(/\/product-demos\/transaction-monitoring$/);
  await page.goto("/modules");
  await expect(page).toHaveURL(/\/#product-demos$/);
});

test("search opens the selfie demo and its camera-free sample", async ({
  page,
}) => {
  const calls: string[] = [];

  await page.route("**/api/demo/age", (route) => {
    calls.push(route.request().method());

    return route.fulfill({ status: 503, json: { ready: false } });
  });
  await page.goto("/");
  const search = page.getByRole("combobox", { name: "Search demos" });

  await search.fill("unmatched query");
  await expect(page.getByText(/No demos found/)).toBeVisible();
  await search.fill("age");
  await expect(
    page.getByRole("option", { name: /Age estimation Featured demo/i }),
  ).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/try-age-estimation$/);
  await page.getByRole("button", { name: "How it works" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /without a camera/ }).click();
  await expect(
    page.getByRole("heading", { name: "Example result" }),
  ).toBeVisible();
  expect(calls).toEqual([]);
  await page.getByRole("button", { name: "Back to start" }).click();
  await page.getByRole("button", { name: "Check my age" }).click();
  await expect(
    page.getByRole("heading", { name: "Age check unavailable" }),
  ).toBeVisible();
  expect(calls).toEqual(["GET"]);
  await page.getByRole("link", { name: "Back to Demo Center" }).click();
  await expect(page.getByTestId("hub")).toBeVisible();
});

test("the selfie demo can submit one synthetic camera frame and show the result", async ({
  page,
}) => {
  // A generated stream in a fresh test browser. Never access a physical camera.
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const canvas = document.createElement("canvas");

        canvas.width = canvas.height = 480;
        const context = canvas.getContext("2d")!;
        const video = canvas.captureStream(10);
        const paint = () => {
          if (!video.active) return;
          context.fillStyle = "#82aaff";
          context.fillRect(0, 0, 480, 480);
          requestAnimationFrame(paint);
        };

        paint();

        return video;
      },
    });
  });
  const calls: string[] = [];

  await page.route("**/api/demo/age", async (route) => {
    const req = route.request();

    calls.push(req.method());
    if (req.method() === "GET") return route.fulfill({ json: { ready: true } });
    expect(req.headers()["content-type"]).toBe("image/jpeg");
    expect(req.postDataBuffer()?.subarray(0, 3)).toEqual(
      Buffer.from([255, 216, 255]),
    );

    return route.fulfill({ json: { age: 31 } });
  });
  await page.goto("/try-age-estimation");
  await page.getByRole("button", { name: "Check my age" }).click();
  await page.getByRole("button", { name: /^Take selfie/ }).click();
  await expect(
    page.getByRole("heading", { name: "Your estimated age" }),
  ).toBeVisible();
  await expect(page.locator("output")).toHaveText("31");
  expect(calls).toEqual(["GET", "POST"]);
});

test("the media preview works without starting a verification", async ({
  page,
}) => {
  const calls = await mockLiveness(page);

  await page.goto("/product-demos/kyc-and-aml");
  const gallery = page.getByRole("region", { name: "Verification preview" });
  const frame = gallery.frameLocator(".pd-gallery iframe");

  await expect(gallery.locator(".pd-gallery iframe")).toHaveAttribute(
    "src",
    "/media/kiku/scenes/full-kyc-onboarding.html",
  );
  await expect(frame.locator(".co-hgrid > *").first()).toBeVisible();
  await gallery.getByRole("button", { name: "Next preview" }).click();
  await expect(gallery.locator(".pd-gallery iframe")).toHaveAttribute(
    "src",
    "/media/kiku/scenes/aml-screening.html",
  );
  await expect(frame.locator(".co-hgrid > *").first()).toBeVisible();
  await gallery.getByRole("button", { name: "Enlarge preview" }).click();
  const dialog = page.getByRole("dialog", { name: "Product preview" });

  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Previous preview" }).click();
  await expect(dialog.locator("iframe")).toHaveAttribute(
    "src",
    "/media/kiku/scenes/full-kyc-onboarding.html",
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("link", { name: "View API example" }).click();
  await expect(page).toHaveURL(/#api-call$/);
  await expect(
    page.getByRole("region", { name: "Related demos" }).getByRole("listitem"),
  ).toHaveCount(3);
  expect(calls).toEqual([]);
});

test("preview frames respect reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/product-demos/core-kyc");
  const artwork = page
    .locator(".pd-gallery")
    .frameLocator("iframe")
    .locator(".co-hgrid > *")
    .first();

  await expect(artwork).toBeVisible();
  expect(
    await artwork.evaluate(
      () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  ).toBe(true);
});

test("photo selection is reversible and never starts a session by itself", async ({
  page,
}) => {
  const calls = await mockLiveness(page);

  await page.goto("/product-demos/biometric-authentication");
  const start = page.getByRole("button", { name: "Start the demo" });
  const picker = page.getByLabel("Choose a reference photo");

  await expect(start).toBeDisabled();
  await picker.setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("invalid"),
  });
  await expect(
    page.getByTestId("product-demo").getByRole("alert"),
  ).toContainText("Choose a JPEG");
  await picker.setInputFiles(
    path.join(__dirname, "../public/try-age-estimation/handheld-center.webp"),
  );
  await expect(start).toBeEnabled();
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(start).toBeDisabled();
  expect(calls).toEqual([]);
});

test("a missing workflow has a useful preview and guide", async ({ page }) => {
  await page.goto("/product-demos/questionnaires");
  const demo = page.getByTestId("product-demo");

  await expect(demo.getByText("Coming soon")).toBeVisible();
  await expect(
    demo.getByRole("button", { name: "Start the demo" }),
  ).toHaveCount(0);
  await expect(
    demo.getByRole("link", { name: "Read the guide" }),
  ).toHaveAttribute("href", /questionnaires/);
  await expect(
    demo.getByRole("region", { name: "Verification preview" }),
  ).toBeVisible();
});

test("a failed decision read can be retried without another session", async ({
  page,
}) => {
  const calls: string[] = [];

  await page.route("**/api/product-demos/**", (route) => {
    calls.push(route.request().method());

    return calls.length === 1
      ? route.abort()
      : json(route, { decision: FIXTURE.approved, didit: [] });
  });
  await page.goto(
    `/product-demos/liveness?verificationSessionId=${FIXTURE.create.sessionId}`,
  );
  await page.getByRole("button", { name: "Retry decision" }).click();
  await expect(page.getByTestId("decision")).toContainText("Approved");
  expect(calls).toEqual(["GET", "GET"]);
});

test("every product opens with a complete preview or sample that fits the viewport", async ({
  page,
}) => {
  const artworkErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("response", (response) => {
    if (
      /\/(media\/kiku\/|demos\/scene\.)/.test(
        new URL(response.url()).pathname,
      ) &&
      response.status() >= 400
    )
      artworkErrors.push(`${response.status()} ${response.url()}`);
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  const links = await page
    .getByTestId("product-demos")
    .getByRole("link")
    .evaluateAll((items) =>
      items.map((item) => (item as HTMLAnchorElement).pathname),
    );

  expect(new Set(links).size).toBe(18);
  for (const route of links) {
    await test.step(route, async () => {
      await page.goto(route);
      const demo = page.getByTestId("product-demo");
      const gallery = demo.getByRole("region", {
        name: "Verification preview",
      });
      const iframe = gallery.locator(".pd-gallery iframe");

      await expect(demo.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(
        demo.getByRole("link", { name: "View API example" }),
      ).toHaveAttribute("href", "#api-call");
      await expect(iframe).toHaveAttribute(
        "src",
        /^\/media\/kiku\/scenes\/[a-z0-9-]+\.html$/,
      );
      await expect(
        gallery
          .frameLocator(".pd-gallery iframe")
          .locator(".co-hgrid > *")
          .first(),
      ).toBeVisible();
      await expect(
        gallery.getByRole("button", { name: "Enlarge preview" }),
      ).toBeVisible();
      const next = gallery.getByRole("button", { name: "Next preview" });

      if (await next.isVisible()) {
        const first = await iframe.getAttribute("src");

        await next.click();
        await expect(iframe).not.toHaveAttribute("src", first!);
        await expect(
          gallery.frameLocator("iframe").locator(".co-hgrid > *").first(),
        ).toBeVisible();
      }
      if ((await demo.getAttribute("data-mode")) !== "live") {
        await expect(
          demo.getByRole("region", { name: "Sample decision" }),
        ).toBeVisible();
      }
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(1);
    });
  }
  expect([...new Set(artworkErrors)]).toEqual([]);
  expect([...new Set(pageErrors)]).toEqual([]);
});
