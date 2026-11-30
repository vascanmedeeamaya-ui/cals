import { expect, test, type Page } from "@playwright/test";
import { fakeFoodApis } from "./fake-food-apis";
import { fakeSupabase, login } from "./fake-supabase";

// Stage 6: logging with no signal (the outbox), and opening the app offline.

async function quickAdd(page: Page, kcal: number, name: string) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Add" }).click();
  await page.getByTestId("add-quick").click();
  const sheet = page.getByTestId("quick-add-sheet");
  await sheet.getByLabel("Calories (kcal)").fill(String(kcal));
  await sheet.getByLabel("Name (optional)").fill(name);
  await sheet.getByRole("button", { name: /^Log to/ }).click();
  await page.getByTestId("add-done").click();
  await expect(page.getByRole("dialog", { name: "Add food" })).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await fakeFoodApis(page);
});

test("food logged with no signal is kept on the phone, shown right away, and syncs when the signal is back", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);

  fake.down = true;
  await quickAdd(page, 450, "Ramen");
  await expect(page.getByText("Ramen")).toBeVisible();
  await expect(page.getByTestId("day-kcal")).toHaveText("450");
  const pill = page.getByTestId("sync-pill");
  await expect(pill).toContainText("1 waiting to sync");
  expect(fake.tables.log_entries).toHaveLength(0);

  // A second one waits in line behind it.
  await quickAdd(page, 120, "Mochi");
  await expect(pill).toContainText("2 waiting to sync");

  // A reload with no signal keeps both (they're on the phone, not lost).
  await page.reload();
  await expect(page.getByText("Ramen")).toBeVisible();
  await expect(page.getByText("Mochi")).toBeVisible();

  fake.down = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(pill).toBeHidden({ timeout: 10_000 });
  expect(fake.tables.log_entries.map((e) => e.name).sort()).toEqual(["Mochi", "Ramen"]);
  await expect(page.getByTestId("day-kcal")).toHaveText("570");
});

test("with no signal, the app still opens with today's log from the phone", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await quickAdd(page, 610, "Katsu curry");
  await expect(page.getByText("Katsu curry")).toBeVisible();
  expect(fake.tables.log_entries).toHaveLength(1);
  await page.waitForTimeout(2000); // the saved copy is written a moment after a change

  fake.down = true;
  await page.reload();
  await expect(page.getByText("Katsu curry")).toBeVisible();
  await expect(page.getByTestId("day-kcal")).toHaveText("610");
});

test("signing out wipes the saved data from the phone", async ({ page }) => {
  await fakeSupabase(page);
  await login(page);
  await quickAdd(page, 300, "Onigiri");
  await page.waitForTimeout(2000);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login$/);
  await page.waitForTimeout(500);
  const saved = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const req = indexedDB.open("keyval-store");
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("keyval")) return resolve("");
          const get = db.transaction("keyval").objectStore("keyval").get("karori.cache");
          get.onsuccess = () => resolve(String(get.result ?? ""));
          get.onerror = () => resolve("");
        };
        req.onerror = () => resolve("");
      }),
  );
  expect(saved).not.toContain("Onigiri");
});
