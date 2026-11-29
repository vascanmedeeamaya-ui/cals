import { expect, test, type Page } from "@playwright/test";
import { fakeFoodApis, OREO_PARTIAL_CODE } from "./fake-food-apis";
import { fakeSupabase, login, USER } from "./fake-supabase";

// Food logging, end to end, on an emulated iPhone with a fake Supabase.

const meal = (page: Page, name: string) => page.getByTestId(`meal-${name.toLowerCase()}`);
const addFlow = (page: Page) => page.getByRole("dialog", { name: "Add food" });
const portion = (page: Page) => page.getByTestId("portion-sheet");

async function openAddFor(page: Page, mealName: string) {
  await page.getByRole("button", { name: `Add to ${mealName}` }).click();
  await expect(addFlow(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await fakeSupabase(page);
  await fakeFoodApis(page);
});

test("search a generic food, pick a household portion, log it, see the totals", async ({ page }) => {
  await login(page);
  await openAddFor(page, "Breakfast");
  await addFlow(page).getByLabel("Search foods").fill("banana");

  const row = addFlow(page).getByTestId("usda-row").filter({ has: page.getByText("Banana, raw", { exact: true }) });
  await row.click();
  await expect(portion(page)).toBeVisible();
  await portion(page).getByRole("radio", { name: /^banana/ }).click();
  await expect(portion(page).getByLabel("Amount")).toHaveValue("1");
  await expect(portion(page).getByTestId("portion-kcal")).toHaveText("122");
  await portion(page).getByRole("button", { name: "Log to Breakfast" }).click();

  await expect(page.getByTestId("toast")).toContainText("Added to Breakfast · 122 kcal");
  await page.getByTestId("add-done").click();
  await expect(addFlow(page)).toBeHidden();

  await expect(page.getByTestId("day-kcal")).toHaveText("122");
  await expect(meal(page, "Breakfast").getByTestId("meal-total")).toHaveText("122 kcal");
  await expect(meal(page, "Breakfast").getByTestId("entry-row")).toContainText("Banana, raw");
  await expect(meal(page, "Breakfast").getByTestId("entry-row")).toContainText("banana");
});

test("a recent food is two taps away and remembers last time's amount", async ({ page }) => {
  await login(page);
  await openAddFor(page, "Lunch");
  await addFlow(page).getByLabel("Search foods").fill("banana");
  await addFlow(page).getByTestId("usda-row").filter({ has: page.getByText("Banana, raw", { exact: true }) }).click();
  await portion(page).getByLabel("Amount").fill("2");
  await portion(page).getByRole("radio", { name: /^banana/ }).click();
  await portion(page).getByLabel("Amount").fill("2");
  await portion(page).getByRole("button", { name: "Log to Lunch" }).click();
  await page.getByTestId("add-done").click();

  await openAddFor(page, "Snacks");
  const recent = addFlow(page).getByTestId("recent-row").filter({ has: page.getByText("Banana, raw", { exact: true }) });
  await recent.click(); // tap 1
  await expect(portion(page).getByLabel("Amount")).toHaveValue("2");
  await portion(page).getByRole("button", { name: "Log to Snacks" }).click(); // tap 2
  await expect(page.getByTestId("toast")).toContainText("Added to Snacks · 244 kcal");
});

test("scan (typed barcode) a product from Open Food Facts and log it in grams", async ({ page }) => {
  await login(page);
  await openAddFor(page, "Breakfast");
  await addFlow(page).getByRole("button", { name: "Scan" }).click();
  // No camera in the test browser: the scanner offers typing the number instead.
  await expect(page.getByTestId("scanner-camera-off")).toBeVisible();
  await page.getByLabel("Barcode number").fill("3017624010701");
  await page.getByRole("button", { name: "Look up" }).click();

  await expect(portion(page)).toContainText("Nutella");
  await expect(portion(page)).toContainText("Ferrero · Open Food Facts");
  await portion(page).getByLabel("Amount").fill("15");
  await expect(portion(page).getByTestId("portion-kcal")).toHaveText("81");
  await portion(page).getByRole("button", { name: "Log to Breakfast" }).click();
  await expect(page.getByTestId("toast")).toContainText("81 kcal");
});

test("an unknown barcode lets me add the product from its label, and it's found instantly next time", async ({ page }) => {
  const fake = await fakeSupabase(page);
  const calls = await fakeFoodApis(page);
  await login(page);
  await openAddFor(page, "Snacks");
  await addFlow(page).getByRole("button", { name: "Scan" }).click();
  await page.getByLabel("Barcode number").fill("5901234123457");
  await page.getByRole("button", { name: "Look up" }).click();

  const form = page.getByTestId("custom-food-sheet");
  await expect(form.getByTestId("custom-food-note")).toContainText("couldn't find this barcode");
  await form.getByLabel("Name", { exact: true }).fill("Protein bar");
  await form.getByRole("radio", { name: "per serving" }).click();
  await form.getByLabel("Serving size (g)").fill("50");
  await form.getByLabel(/Calories/).fill("200");
  await form.getByLabel("Protein g").fill("20");
  await form.getByLabel("Carbs g").fill("18");
  await form.getByLabel("Fat g").fill("6");
  await form.getByRole("button", { name: "Save food" }).click();

  await expect(portion(page)).toContainText("My food");
  await expect(portion(page).getByTestId("portion-kcal")).toHaveText("200"); // 1 serving
  await portion(page).getByRole("button", { name: "Log to Snacks" }).click();

  const saved = fake.tables.foods.find((f) => f.name === "Protein bar")!;
  expect(saved).toMatchObject({ source: "custom", barcode: "5901234123457", kcal_100: 400, protein_100: 40, serving_g: 50 });

  // Scan again: found in my own foods, no lookup needed.
  const lookupsBefore = calls.barcode.length;
  await addFlow(page).getByRole("button", { name: "Scan" }).click();
  await page.getByLabel("Barcode number").fill("5901234123457");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(portion(page)).toContainText("Protein bar");
  expect(calls.barcode.length).toBe(lookupsBefore);
});

test("products without nutrition in search are looked up by barcode when tapped", async ({ page }) => {
  await login(page);
  await openAddFor(page, "Snacks");
  await addFlow(page).getByLabel("Search foods").fill("oreo");
  await addFlow(page).getByLabel("Search foods").press("Enter");
  const partial = addFlow(page).getByTestId("off-row").filter({ hasText: "Tap for nutrition" }).filter({ hasText: "The Original Oreo" });
  await partial.click();
  await expect(portion(page)).toContainText("The Original Oreo");
  await expect(portion(page).getByTestId("portion-kcal")).toHaveText("110"); // 1 serving = 23 g
});

test("quick add calories from the + menu", async ({ page }) => {
  await login(page);
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Add" }).click();
  await page.getByTestId("add-quick").click();
  const sheet = page.getByTestId("quick-add-sheet");
  await sheet.getByLabel("Calories (kcal)").fill("450");
  await sheet.getByLabel("Protein g").fill("20");
  await sheet.getByLabel("Name (optional)").fill("Ramen");
  await sheet.getByRole("button", { name: /^Log to/ }).click();
  await expect(page.getByTestId("toast")).toContainText("450 kcal");
  await page.getByTestId("add-done").click();
  await expect(page.getByTestId("day-kcal")).toHaveText("450");
  await expect(page.getByTestId("day-protein")).toHaveText("20 g");
  await expect(page.getByTestId("entry-row").filter({ hasText: "Ramen" })).toContainText("quick add");
});

test("edit an entry's amount, delete it, and undo the delete", async ({ page }) => {
  await login(page);
  await openAddFor(page, "Dinner");
  await addFlow(page).getByLabel("Search foods").fill("chicken");
  await addFlow(page).getByTestId("usda-row").filter({ hasText: "breast, meat only, cooked, roasted" }).click();
  await portion(page).getByLabel("Amount").fill("150");
  await portion(page).getByRole("button", { name: "Log to Dinner" }).click();
  await page.getByTestId("add-done").click();
  await expect(meal(page, "Dinner").getByTestId("meal-total")).toHaveText("248 kcal");

  // Edit: 150 g → 200 g.
  await meal(page, "Dinner").getByTestId("entry-row").click();
  await expect(portion(page).getByLabel("Amount")).toHaveValue("150");
  await portion(page).getByLabel("Amount").fill("200");
  await portion(page).getByRole("button", { name: "Save" }).click();
  await expect(meal(page, "Dinner").getByTestId("meal-total")).toHaveText("330 kcal");

  // Delete from the edit sheet, then undo.
  await meal(page, "Dinner").getByTestId("entry-row").click();
  await portion(page).getByRole("button", { name: "Delete" }).click();
  await expect(meal(page, "Dinner").getByTestId("meal-total")).toHaveText("Nothing logged yet");
  await page.getByTestId("toast").getByRole("button", { name: "Undo" }).click();
  await expect(meal(page, "Dinner").getByTestId("meal-total")).toHaveText("330 kcal");
});

test("swipe an entry left to delete it", async ({ page }) => {
  await login(page);
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Add" }).click();
  await page.getByTestId("add-quick").click();
  await page.getByTestId("quick-add-sheet").getByLabel("Calories (kcal)").fill("300");
  await page.getByTestId("quick-add-sheet").getByRole("button", { name: /^Log to/ }).click();
  await page.getByTestId("add-done").click();
  await expect(addFlow(page)).toBeHidden();

  const row = page.getByTestId("entry-row").first().getByRole("button");
  await row.scrollIntoViewIfNeeded();
  const box = (await row.boundingBox())!;
  await page.mouse.move(box.x + box.width - 30, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(box.x + box.width - 30 - i * 12, box.y + box.height / 2);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await expect(page.getByTestId("entry-row")).toHaveCount(0);
  await expect(page.getByTestId("toast")).toContainText("Deleted");
});

test("copy yesterday's breakfast, save it as a meal, and log the saved meal", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await fakeFoodApis(page);
  await login(page);

  // Yesterday's breakfast, already in the database.
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
  for (const [name, kcal] of [["Oats", 150], ["Milk", 60]] as const) {
    fake.tables.log_entries.push({
      id: `y-${name}`, user_id: USER.id, log_date: yesterday, meal_slot_id: "slot-breakfast", food_id: null, name, brand: null, amount: 1, unit: "quick", grams: null,
      kcal, protein_g: 5, carbs_g: 20, fat_g: 3, fiber_g: null, sugar_g: null, satfat_g: null, sodium_mg: null, source: "quick", is_ai_estimate: false, created_at: new Date().toISOString(),
    });
  }
  await page.reload();

  await page.getByRole("button", { name: "More options for Breakfast" }).click();
  await page.getByRole("button", { name: /Copy yesterday's breakfast/ }).click();
  await expect(meal(page, "Breakfast").getByTestId("meal-total")).toHaveText("210 kcal");
  await expect(meal(page, "Breakfast").getByTestId("entry-row")).toHaveCount(2);

  await page.getByRole("button", { name: "More options for Breakfast" }).click();
  await page.getByRole("button", { name: /Save as a meal/ }).click();
  await page.getByLabel("Name this meal").fill("Morning oats");
  await page.getByRole("button", { name: "Save meal" }).click();
  await expect(page.getByTestId("toast")).toContainText('Saved "Morning oats"');

  await openAddFor(page, "Snacks");
  await addFlow(page).getByTestId("saved-meal-row").filter({ hasText: "Morning oats" }).click();
  await expect(page.getByTestId("toast")).toContainText("Added to Snacks · 210 kcal");
  await page.getByTestId("add-done").click();
  await expect(meal(page, "Snacks").getByTestId("entry-row")).toHaveCount(2);
  await expect(page.getByTestId("day-kcal")).toHaveText("420");
});

test("star a food and find it under Favorites", async ({ page }) => {
  await login(page);
  await openAddFor(page, "Lunch");
  await addFlow(page).getByLabel("Search foods").fill("banana");
  await addFlow(page).getByTestId("usda-row").filter({ has: page.getByText("Banana, raw", { exact: true }) }).click();
  await portion(page).getByRole("button", { name: "Add to favorites" }).click();
  await expect(portion(page).getByRole("button", { name: "Remove from favorites" })).toBeVisible();
  await page.keyboard.press("Escape");
  await addFlow(page).getByLabel("Clear search").click();
  await expect(addFlow(page).getByTestId("favorite-row").filter({ has: page.getByText("Banana, raw", { exact: true }) })).toBeVisible();
});

test("move between days and back to today", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Yesterday" })).toBeVisible();
  await page.getByTestId("back-to-today").click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
});

test("Open Food Facts is only searched after a pause or on Search, not on every letter", async ({ page }) => {
  const calls = await fakeFoodApis(page);
  await login(page);
  await openAddFor(page, "Lunch");
  await addFlow(page).getByLabel("Search foods").pressSequentially("oreo cookies", { delay: 40 });
  await page.waitForTimeout(1300);
  expect(calls.off).toEqual(["oreo cookies"]);
  expect(OREO_PARTIAL_CODE).toBeTruthy();
});

test("opening Add food freezes the page behind it and returns to the same spot", async ({ page }) => {
  await login(page);
  await expect(meal(page, "Snacks")).toBeVisible(); // meals loaded: the page has its full height
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(200);

  await page.getByRole("button", { name: "Add to Snacks" }).click();
  await expect(addFlow(page)).toBeVisible();
  await expect(addFlow(page).getByLabel("Search foods")).toBeFocused();
  expect(await page.evaluate(() => document.body.dataset.scrollLocked)).toBe("true");

  // Sheets inside it lock too, and closing one doesn't unfreeze the page early.
  await addFlow(page).getByRole("button", { name: "Quick add" }).click();
  await expect(page.getByTestId("quick-add-sheet")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("quick-add-sheet")).toBeHidden();
  expect(await page.evaluate(() => document.body.dataset.scrollLocked)).toBe("true");

  await addFlow(page).getByRole("button", { name: "Close" }).click();
  await expect(addFlow(page)).toBeHidden();
  expect(await page.evaluate(() => document.body.dataset.scrollLocked)).toBeUndefined();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});
