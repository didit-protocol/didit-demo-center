import { expect, test, type Locator, type Page } from "@playwright/test";

import { mockAurora } from "./aurora-mocks";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 1100;

async function box(locator: Locator) {
  const rect = await locator.boundingBox();

  expect(rect).not.toBeNull();

  return rect!;
}

test("industry navigation retains the Didit and app brands", async ({
  page,
}) => {
  await mockAurora(page);
  await page.goto("/igaming");

  const bar = page.getByRole("banner", { name: "Demo Center" });

  await expect(bar).toBeVisible();
  await expect(
    bar.getByRole("link", { name: "Didit Demo Center" }),
  ).toHaveAttribute("href", "/");
  await expect(bar.getByRole("img", { name: "Didit" })).toHaveAttribute(
    "src",
    "/logos/primary-horizontal-light.svg",
  );
  await expect(page.locator(".dx-app:visible")).toHaveAttribute(
    "data-app",
    "aurora",
  );

  const switcher = bar.getByRole("button", {
    name: /Switch industry demo, current demo: Aurora Play/,
  });

  await switcher.click();
  const menu = page.getByRole("navigation", { name: "Industry demos" });

  await expect(menu.getByRole("link", { name: /Aurora Play/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    menu.getByRole("link", { name: /All industry demos/ }),
  ).toHaveAttribute("href", "/#demos");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(switcher).toBeFocused();
  await switcher.click();
  await menu.getByRole("link", { name: /Alder/ }).click();
  await expect(page).toHaveURL(/\/fintech$/);
  await expect(page.locator(".dx-app:visible")).toHaveAttribute(
    "data-app",
    "alder",
  );
});

test("guide and live checks share the workspace", async ({ page }) => {
  await mockAurora(page);
  await page.goto("/igaming");

  const app = page.locator(".dx-app:visible");
  const feed = page.getByTestId("didit-live");
  const pill = page.getByTestId("didit-live-pill");

  if (isPhone(page)) {
    await expect(pill).toBeVisible();
    await expect(feed).toHaveCount(0);
    const appRect = await box(app);
    const pillRect = await box(pill);

    expect(appRect.y + appRect.height).toBeLessThanOrEqual(pillRect.y + 1);
    expect(pillRect.y + pillRect.height).toBeLessThanOrEqual(
      page.viewportSize()!.height + 1,
    );
    await pill.getByRole("button", { name: /Didit live, \d+ checks?/ }).click();
  } else {
    await expect(feed).toBeVisible();
    const appRect = await box(app);
    const panelRect = await box(
      page.getByRole("complementary", { name: "Demo guide and live checks" }),
    );

    expect(appRect.x + appRect.width).toBeLessThan(panelRect.x);
  }

  await expect(feed).toBeVisible();
  const guide = page.getByRole("region", { name: "Demo guide" });

  await expect(guide.getByText("Step 1 of 5")).toBeVisible();
  await expect(
    guide.getByRole("heading", { name: "Join Aurora Play" }),
  ).toBeVisible();
  await guide.locator("summary").click();
  await expect(
    guide.getByText("Players must pass an age check before betting."),
  ).toBeVisible();
  await guide.locator("summary").click();
  await expect(feed.getByText("Didit live", { exact: true })).toBeVisible();
  await expect(feed.locator(".lv-list")).toBeVisible();
  await feed.getByRole("button", { name: "Code" }).click();
  await expect(feed.locator(".lv-code")).toBeVisible();
  await feed.getByRole("button", { name: "Code" }).click();
  await feed.getByRole("button", { name: "Fold the feed" }).click();
  await expect(pill).toBeVisible();
  await pill.getByRole("button", { name: /Didit live, \d+ checks?/ }).click();
  await feed.getByRole("button", { name: "Open the console view" }).click();
  await expect(
    page.getByRole("dialog", { name: "Console view" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close the console view" }).click();
});

test("step selection and restart remain accessible", async ({ page }) => {
  await mockAurora(page);
  await page.goto("/igaming");
  const bar = page.getByRole("banner", { name: "Demo Center" });

  if (isPhone(page)) {
    const current = bar.getByRole("button", { name: /Step 1 of 5/ });

    await current.click();
    const menu = page.getByRole("menu", { name: "Demo steps" });

    await expect(menu.getByRole("menuitem")).toHaveCount(5);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(current).toBeFocused();
    await current.click();
    await menu.getByRole("menuitem", { name: /Console/ }).click();
  } else {
    const steps = bar.getByRole("navigation", { name: "Demo steps" });

    await expect(steps.getByRole("button")).toHaveCount(5);
    await steps.getByRole("button", { name: /Console/ }).click();
  }

  await expect(
    page.getByRole("dialog", { name: "Console view" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close the console view" }).click();
  if (isPhone(page)) {
    await bar.getByRole("button", { name: /Switch industry demo/ }).click();
    await page.getByRole("button", { name: "Restart the demo" }).click();
  } else {
    await bar.getByRole("button", { name: "Restart the demo" }).click();
  }
  await expect(
    bar.getByRole("button", { name: /Switch industry demo/ }),
  ).toBeVisible();
  if (isPhone(page)) {
    await expect(
      bar.getByRole("button", { name: /Step 1 of 5/ }),
    ).toBeVisible();
  } else {
    await expect(bar.getByRole("button", { name: /Sign up/ })).toHaveAttribute(
      "aria-current",
      "step",
    );
  }
});
