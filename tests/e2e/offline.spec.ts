import { expect, test, type Page } from "@playwright/test";
import { fakeFoodApis } from "./fake-food-apis";
import { fakeSupabase, login, USER, type Fake } from "./fake-supabase";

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

/** Like airplane mode on an iPhone: the phone says it's offline, and requests fail at once. */
async function airplaneMode(page: Page, fake: Fake, on: boolean) {
  fake.down = on;
  await page.evaluate((offline) => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => !offline });
    window.dispatchEvent(new Event(offline ? "offline" : "online"));
  }, on);
}

const addFlow = (page: Page) => page.getByRole("dialog", { name: "Add food" });
const portion = (page: Page) => page.getByTestId("portion-sheet");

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

test("airplane mode: Quick add is kept and synced, with no technical error", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await airplaneMode(page, fake, true);
  await quickAdd(page, 300, "Onigiri");
  await expect(page.getByText("Onigiri")).toBeVisible();
  await expect(page.getByTestId("sync-pill")).toContainText("Offline · 1 waiting to sync");
  await expect(page.getByText(/TypeError|Load failed/)).toHaveCount(0);
  await airplaneMode(page, fake, false);
  await expect(page.getByTestId("sync-pill")).toBeHidden({ timeout: 10_000 });
  expect(fake.tables.log_entries.map((e) => e.name)).toEqual(["Onigiri"]);
});

test("airplane mode: a food from search still logs (its numbers travel with the entry)", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await page.getByRole("button", { name: "Add to Breakfast" }).click();
  await addFlow(page).getByLabel("Search foods").fill("banana");
  const row = addFlow(page).getByTestId("usda-row").filter({ has: page.getByText("Banana, raw", { exact: true }) });
  await expect(row).toBeVisible();

  await airplaneMode(page, fake, true);
  await row.click();
  await portion(page).getByRole("button", { name: "Log to Breakfast" }).click();
  await expect(page.getByTestId("toast")).toContainText("Added to Breakfast");
  await page.getByTestId("add-done").click();
  await expect(page.getByTestId("entry-row").filter({ hasText: "Banana, raw" })).toBeVisible();

  await airplaneMode(page, fake, false);
  await expect(page.getByTestId("sync-pill")).toBeHidden({ timeout: 10_000 });
  expect(fake.tables.log_entries).toHaveLength(1);
  expect(fake.tables.log_entries[0]).toMatchObject({ name: "Banana, raw", food_id: null });
});

test("airplane mode: a barcode I've logged before is found on the phone; a new one explains plainly", async ({ page }) => {
  const fake = await fakeSupabase(page);
  fake.tables.foods.push({ id: "food-pocky", user_id: USER.id, source: "custom", external_id: null, barcode: "4901005100104", name: "Pocky", brand: "Glico", image_url: null, basis: "g", kcal_100: 480, protein_100: 7, carbs_100: 65, fat_100: 21, fiber_100: null, sugar_100: null, satfat_100: null, sodium_mg_100: null, serving_g: 23, serving_label: "1 pack", portions: [], is_favorite: false, use_count: 2, last_used_at: new Date().toISOString(), last_amount: 1, last_unit: "serving", copied_from_id: null });
  await login(page);
  await page.getByRole("button", { name: "Add to Snacks" }).click();
  await expect(addFlow(page).getByText("Pocky")).toBeVisible(); // recent foods are on the phone now

  await airplaneMode(page, fake, true);
  await addFlow(page).getByRole("button", { name: "Scan", exact: true }).click();
  await page.getByLabel("Barcode number").fill("4901005100104");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(portion(page)).toContainText("Pocky");
  await page.keyboard.press("Escape");

  await addFlow(page).getByRole("button", { name: "Scan", exact: true }).click();
  await page.getByLabel("Barcode number").fill("5000112637922");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByTestId("toast")).toContainText("new barcodes need a connection");
  await expect(page.getByText(/TypeError|Load failed/)).toHaveCount(0);
});
