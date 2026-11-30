import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { addDays, toIsoDate } from "../../lib/dates";
import { weekStartOf } from "../../lib/score";
import { fakeAi } from "./fake-ai";
import { fakeFoodApis } from "./fake-food-apis";
import { fakeSupabase, login, USER, type Fake } from "./fake-supabase";

// Stage 5: AI estimates (always reviewed before logging), label scans, weekly check-ins.

const today = () => toIsoDate(new Date());
const nav = (page: Page) => page.getByRole("navigation", { name: "Main" });

async function openAi(page: Page, which: "photo" | "describe") {
  await nav(page).getByRole("button", { name: "Add" }).click();
  await page.getByTestId(`add-${which}`).click();
  await expect(page.getByTestId("ai-sheet")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await fakeFoodApis(page);
});

test("without an Anthropic key, the AI buttons don't appear at all", async ({ page }) => {
  await fakeSupabase(page);
  await login(page);
  await nav(page).getByRole("button", { name: "Add" }).click();
  await expect(page.getByTestId("add-scan")).toBeVisible();
  await expect(page.getByTestId("add-quick")).toBeVisible();
  await expect(page.getByTestId("add-photo")).toHaveCount(0);
  await expect(page.getByTestId("add-describe")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await nav(page).getByRole("link", { name: "Me" }).click();
  await expect(page.getByTestId("me-ai-used")).toHaveCount(0);
});

test("describe a meal → review every item (amounts rescale live) → log it as AI estimates", async ({ page }) => {
  const fake = await fakeSupabase(page);
  const calls = await fakeAi(page);
  await login(page);
  await openAi(page, "describe");
  const sheet = page.getByTestId("ai-sheet");
  await sheet.getByTestId("ai-text").fill("two eggs, toast with butter and a flat white");
  await sheet.getByTestId("ai-estimate").click();

  const review = sheet.getByTestId("ai-review");
  await expect(review).toBeVisible();
  expect(calls.meal[0]).toEqual({ kind: "text", text: "two eggs, toast with butter and a flat white" });
  const items = review.getByTestId("ai-item");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("USDA nutrients");
  await expect(items.nth(0)).toContainText("confident");
  await expect(items.nth(0).getByTestId("ai-item-kcal")).toHaveText("196 kcal");
  // 196 + 140 + 120
  await expect(review.getByTestId("ai-total")).toHaveText("456 kcal");

  // Two eggs: 100 g → 110 g with the stepper, then typed.
  await items.nth(0).getByRole("button", { name: "10 g more Fried egg" }).click();
  await expect(items.nth(0).getByTestId("ai-item-kcal")).toHaveText("216 kcal");
  await items.nth(0).getByTestId("ai-grams").fill("120");
  await expect(items.nth(0).getByTestId("ai-item-kcal")).toHaveText("235 kcal");

  // Not the coffee after all; but there was a banana.
  await items.nth(2).getByRole("button", { name: "Remove Flat white" }).click();
  await review.getByTestId("ai-add-item").click();
  const added = items.nth(2);
  await added.getByLabel("Item name").fill("Banana");
  await added.getByLabel("kcal for Banana").fill("105");
  await expect(review.getByTestId("ai-total")).toHaveText("480 kcal");

  await review.getByTestId("ai-log").click();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("toast")).toContainText("Logged 3 items · AI estimate");
  const logged = fake.tables.log_entries;
  expect(logged.map((e) => [e.name, e.kcal, e.source, e.is_ai_estimate])).toEqual([
    ["Fried egg", 235.2, "ai_text", true],
    ["Toast with butter", 140, "ai_text", true],
    ["Banana", 105, "ai_text", true],
  ]);
  await expect(page.getByText("Fried egg").first()).toBeVisible();
});

test("a meal photo is shrunk on the phone before it's sent", async ({ page }) => {
  await fakeSupabase(page);
  const calls = await fakeAi(page);
  await login(page);
  await openAi(page, "photo");
  const big = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 200, g: 120, b: 80 } } }).png().toBuffer();
  await page.getByTestId("ai-photo-input").setInputFiles({ name: "meal.png", mimeType: "image/png", buffer: big });
  await expect(page.getByRole("img", { name: "Your meal" })).toBeVisible();
  await page.getByLabel("Anything to add? (optional)").fill("cooked in olive oil");
  await page.getByTestId("ai-estimate").click();
  await expect(page.getByTestId("ai-review")).toBeVisible();

  const sent = calls.meal[0];
  expect(sent.kind).toBe("photo");
  expect(sent.note).toBe("cooked in olive oil");
  const meta = await sharp(Buffer.from(sent.image!, "base64")).metadata();
  expect(meta.format).toBe("jpeg");
  expect(meta.width).toBe(1568);
  expect(meta.height).toBe(1045);
  await expect(page.getByTestId("ai-remaining")).toHaveText("39 AI requests left today");
});

test("when there's no estimate, it says why and offers search instead", async ({ page }) => {
  await fakeSupabase(page);
  await fakeAi(page, { meal: { status: 422, body: { error: "Couldn't find any food in that description.", code: "not_food" } } });
  await login(page);
  await openAi(page, "describe");
  await page.getByTestId("ai-text").fill("a red car");
  await page.getByTestId("ai-estimate").click();
  const error = page.getByTestId("ai-error");
  await expect(error).toContainText("Couldn't find any food");
  await error.getByRole("button", { name: "Search instead" }).click();
  await expect(page.getByRole("dialog", { name: "Add food" })).toBeVisible();
});

test("over the daily AI limit there's no 'Try again'", async ({ page }) => {
  await fakeSupabase(page);
  await fakeAi(page, { meal: { status: 429, body: { error: "You've used today's 40 AI requests. It resets tomorrow; you can change the limit in Me.", code: "daily_cap" } } });
  await login(page);
  await openAi(page, "describe");
  await page.getByTestId("ai-text").fill("pasta");
  await page.getByTestId("ai-estimate").click();
  await expect(page.getByTestId("ai-error")).toContainText("today's 40 AI requests");
  await expect(page.getByTestId("ai-error").getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("scanning a nutrition label fills in a new food, to check before saving", async ({ page }) => {
  await fakeSupabase(page);
  const calls = await fakeAi(page);
  await login(page);
  await page.getByRole("button", { name: "Add to Snacks" }).click();
  await page.getByRole("dialog", { name: "Add food" }).getByRole("button", { name: "Scan" }).click();
  await page.getByLabel("Barcode number").fill("5901234123457");
  await page.getByRole("button", { name: "Look up" }).click();
  const form = page.getByTestId("custom-food-sheet");
  await expect(form).toBeVisible();

  const photo = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 250, g: 250, b: 250 } } }).jpeg().toBuffer();
  await form.getByTestId("label-photo-input").setInputFiles({ name: "label.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(form.getByTestId("label-filled")).toBeVisible();
  expect(calls.label).toHaveLength(1);
  await expect(form.getByLabel("Name", { exact: true })).toHaveValue("Oat & honey bar");
  await expect(form.getByLabel("Brand (optional)")).toHaveValue("Acme");
  await expect(form.getByLabel(/Calories \(kcal\)/)).toHaveValue("410");
  await expect(form.getByLabel("Serving size (g)")).toHaveValue("40");
  await expect(form).toContainText("5901234123457"); // the scanned barcode is kept
});

function seedMonth(fake: Fake, kcal: number) {
  for (let i = 28; i >= 1; i--) {
    const d = addDays(today(), -i);
    fake.tables.log_entries.push({ id: `m${i}`, user_id: USER.id, log_date: d, meal_slot_id: "slot-lunch", food_id: null, name: "Day", brand: null, amount: 1, unit: "quick", grams: null, kcal, protein_g: 120, carbs_g: 250, fat_g: 70, source: "quick", is_ai_estimate: false, created_at: new Date().toISOString() });
    if (i % 2 === 0) fake.tables.weigh_ins.push({ id: `wi${i}`, user_id: USER.id, measured_on: d, weight_kg: 60, source: "manual" });
  }
}

test("the weekly check-in suggests a target from real data, and only changes it when I tap Apply", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedMonth(fake, 2400); // steady weight on 2,400 kcal: that's maintenance
  await login(page);
  const card = page.getByTestId("checkin-card");
  await expect(card).toBeVisible();
  await expect(card.getByTestId("checkin-tdee")).toHaveText("~2,400 kcal");
  // −0.5 kg a week = −550 kcal a day.
  await expect(card.getByTestId("checkin-suggested")).toHaveText("1,850 kcal");
  expect(fake.tables.goal_history).toHaveLength(1); // nothing changed yet

  await card.getByTestId("checkin-apply").click();
  await expect(card).toBeHidden();
  await expect(page.getByTestId("toast")).toContainText("New target: 1,850 kcal");
  expect(fake.tables.goal_history.at(-1)).toMatchObject({ effective_from: today(), kcal: 1850, goal_type: "cut", source: "adaptive" });
  expect(fake.tables.tdee_estimates[0]).toMatchObject({ week_start: weekStartOf(today()), est_tdee: 2400, suggested_kcal: 1850, decision: "applied" });
  await expect(page.getByTestId("day-left")).toHaveText("1,850"); // nothing eaten yet today
});

test("'Keep current' leaves the target alone", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedMonth(fake, 2400);
  await login(page);
  await page.getByTestId("checkin-card").getByTestId("checkin-keep").click();
  await expect(page.getByTestId("checkin-card")).toBeHidden();
  expect(fake.tables.goal_history).toHaveLength(1);
  expect(fake.tables.tdee_estimates[0]).toMatchObject({ decision: "kept" });
});

test("Me shows today's AI use, and the daily limit can be changed", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await fakeAi(page);
  fake.tables.ai_usage.push({ user_id: USER.id, day: today(), count: 3 });
  await login(page);
  await nav(page).getByRole("link", { name: "Me" }).click();
  await expect(page.getByTestId("me-ai-used")).toHaveText("3 of 40");
  await page.getByRole("button", { name: /Daily AI limit/ }).click();
  const sheet = page.getByTestId("ai-cap-sheet");
  await sheet.getByRole("button", { name: "5 fewer" }).click();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("me-ai-cap")).toHaveText("35");
  expect(fake.tables.profiles[0].ai_daily_cap).toBe(35);
});

test("without the stage 5 database update, the app still works and says what to do", async ({ page }) => {
  await fakeSupabase(page, { missingStage5: true });
  await login(page);
  await expect(page.getByTestId("db-update-pill")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("day-left")).toBeVisible();
});
