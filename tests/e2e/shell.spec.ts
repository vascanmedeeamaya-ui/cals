import { expect, test } from "@playwright/test";

// The app built WITHOUT Supabase keys: it should still open and show "setup not finished".

test("opens on Today with the tab bar", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const label of ["Today", "Progress", "Gym", "Me"]) {
    await expect(nav.getByRole("link", { name: label })).toBeVisible();
  }
  await expect(nav.getByRole("button", { name: "Add" })).toBeVisible();
  await expect(page.getByTestId("setup-pill")).toBeVisible();
});

test("tabs navigate between screens", async ({ page }) => {
  await page.goto("/today");
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const label of ["Progress", "Gym", "Me", "Today"]) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page.getByRole("heading", { name: label, level: 1 })).toBeVisible();
    await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
  }
});

test("the + button opens the quick-action sheet, Escape and backdrop close it", async ({ page }) => {
  await page.goto("/today");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Add" }).click();
  const sheet = page.getByRole("dialog", { name: "Add" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("add-scan")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Add" }).click();
  await expect(sheet).toBeVisible();
  await page.mouse.click(200, 80); // tap the dimmed area above the sheet
  await expect(sheet).toBeHidden();
});

test("iPhone Safari shows install instructions, and the banner can be dismissed", async ({ page }) => {
  await page.goto("/today");
  const hint = page.getByTestId("install-hint");
  await expect(hint).toBeVisible();
  await expect(hint).toContainText("Add to Home Screen");
  await hint.getByRole("button", { name: "Dismiss install instructions" }).click();
  await expect(hint).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  await expect(page.getByTestId("install-hint")).toBeHidden();
});

test("install instructions are hidden once installed (standalone mode)", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { get: () => true });
  });
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  await expect(page.getByTestId("install-hint")).toBeHidden();
});

test("login screen explains that setup isn't finished", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Karori", level: 1 })).toBeVisible();
  await expect(page.getByTestId("setup-help")).toBeVisible();
  await page.getByLabel("Email").fill("me@example.com");
  await page.getByLabel("Password", { exact: true }).fill("a-long-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByTestId("form-error")).toContainText("isn't connected");
});

test("Me shows the database as not connected", async ({ page }) => {
  await page.goto("/me");
  await expect(page.getByText("Not connected")).toBeVisible();
  await expect(page.getByTestId("setup-help")).toBeVisible();
});

test("web app manifest is valid for installing", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({ name: "Karori", display: "standalone", start_url: "/today", background_color: "#252328" });
  expect(manifest.icons).toHaveLength(3);
  for (const icon of manifest.icons) {
    const iconRes = await request.get(icon.src);
    expect(iconRes.ok(), icon.src).toBe(true);
    expect(iconRes.headers()["content-type"]).toContain("image/png");
  }
  const apple = await request.get("/apple-icon.png");
  expect(apple.ok()).toBe(true);
});

test("iPhone meta tags: full-screen, notch-aware, translucent status bar", async ({ page }) => {
  await page.goto("/today");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute("content", "black-translucent");
  await expect(page.locator('link[rel="apple-touch-icon"]').first()).toHaveAttribute("href", /apple-icon/);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
});

test("no screen scrolls sideways", async ({ page }) => {
  for (const path of ["/today", "/progress", "/gym", "/me", "/login", "/offline"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("service worker installs, and offline shows the offline page for unsaved pages", async ({ page, context }) => {
  await page.goto("/today");
  const active = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active);
  });
  expect(active).toBe(true);
  const sw = await page.request.get("/sw.js");
  expect(sw.headers()["cache-control"]).toContain("no-cache");

  // Reload once so the page is controlled by the worker and gets cached.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();

  await context.setOffline(true);
  // A page visited before still opens offline…
  await page.reload();
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  // …and one never visited shows the friendly offline screen.
  await page.goto("/gym");
  await expect(page.getByRole("heading", { name: /offline/i })).toBeVisible();
  await context.setOffline(false);
});
