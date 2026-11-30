import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { addDays, toIsoDate } from "../../lib/dates";
import { fakeFoodApis } from "./fake-food-apis";
import { fakeSupabase, login, USER, type Fake } from "./fake-supabase";

// Stage 3: weight + trend, steps (typed in, or from the Apple Health Shortcut), charts.

const today = () => toIsoDate(new Date());
const nav = (page: Page) => page.getByRole("navigation", { name: "Main" });

function seedWeights(fake: Fake, days: Array<[number, number]>) {
  // [days ago, kg]
  fake.tables.weigh_ins = days.map(([ago, kg], i) => ({ id: `w${i}`, user_id: USER.id, measured_on: addDays(today(), -ago), weight_kg: kg, source: "manual" }));
}

function seedSteps(fake: Fake, days: Array<[number, number]>) {
  fake.tables.steps_daily = days.map(([ago, steps]) => ({ user_id: USER.id, day: addDays(today(), -ago), steps, source: "shortcut", updated_at: new Date().toISOString() }));
}

function seedFood(fake: Fake, daysAgo: number, kcal: number, protein: number) {
  fake.tables.log_entries.push({
    id: `e${daysAgo}-${fake.tables.log_entries.length}`,
    user_id: USER.id,
    log_date: addDays(today(), -daysAgo),
    meal_slot_id: "slot-lunch",
    food_id: null,
    name: "Logged",
    brand: null,
    amount: 1,
    unit: "quick",
    grams: null,
    kcal,
    protein_g: protein,
    carbs_g: 200,
    fat_g: 60,
    source: "quick",
    is_ai_estimate: false,
    created_at: new Date().toISOString(),
  });
}

test.beforeEach(async ({ page }) => {
  await fakeFoodApis(page);
});

test("log weight from ＋ in two taps, then see it on Today and in Progress", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedWeights(fake, [[1, 72]]);
  await login(page);

  await nav(page).getByRole("button", { name: "Add" }).click();
  await page.getByTestId("add-weight").click();
  const sheet = page.getByTestId("weight-sheet");
  const input = sheet.getByTestId("weight-form-input");
  await expect(input).toHaveValue("72.0"); // starts from the last weigh-in
  await sheet.getByRole("button", { name: "0.1 less" }).click();
  await sheet.getByRole("button", { name: "0.1 less" }).click();
  await expect(input).toHaveValue("71.8");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Saved 71.8 kg")).toBeVisible();
  expect(fake.tables.weigh_ins.find((w) => w.measured_on === today())).toMatchObject({ weight_kg: 71.8, source: "manual" });

  await expect(page.getByTestId("day-weight")).toHaveText("71.8 kg");

  await nav(page).getByRole("link", { name: "Progress" }).click();
  const section = page.getByTestId("weight-section");
  await expect(section).toBeVisible();
  await expect(section.getByTestId("weigh-in-row")).toHaveCount(2);
  await expect(section.getByTestId("weigh-in-dot")).toHaveCount(2);
  await expect(section.getByTestId("trend-line")).toBeVisible();
  // Trend: 72 the first day, then 10% of the way to 71.8.
  await expect(section.getByTestId("weight-trend")).toHaveText("72.0 kg");
});

test("a typo in the weight is caught, and a weigh-in can be edited and deleted", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedWeights(fake, [
    [3, 72.4],
    [1, 72],
  ]);
  await login(page);
  await nav(page).getByRole("link", { name: "Progress" }).click();

  const rows = page.getByTestId("weigh-in-row");
  await expect(rows).toHaveCount(2);
  await rows.filter({ hasText: "Yesterday" }).click();
  const sheet = page.getByTestId("weight-sheet");
  await expect(sheet.getByText("Replaces 72 kg.")).toBeVisible();
  await sheet.getByTestId("weight-form-input").fill("720");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet.getByTestId("form-error")).toContainText("weight in kg");
  await sheet.getByTestId("weight-form-input").fill("71,6");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();
  expect(fake.tables.weigh_ins.find((w) => w.measured_on === addDays(today(), -1))?.weight_kg).toBe(71.6);
  await expect(rows.filter({ hasText: "Yesterday" })).toContainText("71.6 kg");

  await rows.filter({ hasText: "Yesterday" }).click();
  await sheet.getByRole("button", { name: "Delete" }).click();
  await expect(sheet).toBeHidden();
  await expect(rows).toHaveCount(1);
  expect(fake.tables.weigh_ins).toHaveLength(1);
});

test("the weight chart reads a weigh-in when tapped, and the range changes what it shows", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedWeights(fake, [
    [60, 75],
    [20, 73.5],
    [10, 73],
    [0, 72.5],
  ]);
  await login(page);
  await nav(page).getByRole("link", { name: "Progress" }).click();

  const chart = page.getByTestId("weight-chart");
  await expect(chart.getByTestId("weigh-in-dot")).toHaveCount(3); // 1M: the one from 60 days ago is outside
  await page.getByRole("radio", { name: "3M" }).click();
  await expect(chart.getByTestId("weigh-in-dot")).toHaveCount(4);
  await page.getByRole("radio", { name: "1W" }).click();
  await expect(chart.getByTestId("weigh-in-dot")).toHaveCount(1);

  // Tap the right edge: today's weigh-in.
  const box = (await chart.locator("svg").boundingBox())!;
  await page.mouse.click(box.x + box.width - 12, box.y + box.height / 2);
  await expect(chart.getByTestId("weight-chart-readout")).toHaveText("72.5 kg");
  await expect(page.getByTestId("weight-change")).not.toHaveText("—");
});

test("type today's steps on Today, then edit a day from the Steps chart", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedSteps(fake, [
    [2, 12000],
    [1, 6000],
  ]);
  await login(page);

  const tile = page.getByTestId("steps-tile");
  await expect(page.getByTestId("day-steps")).toHaveText("—");
  await tile.click();
  const sheet = page.getByTestId("steps-sheet");
  await sheet.getByTestId("steps-form-input").fill("8,421");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("day-steps")).toHaveText("8,421");
  expect(fake.tables.steps_daily.find((r) => r.day === today())).toMatchObject({ steps: 8421, source: "manual" });

  await nav(page).getByRole("link", { name: "Progress" }).click();
  await page.getByRole("tab", { name: "Steps" }).click();
  const section = page.getByTestId("steps-section");
  await expect(section.getByTestId("steps-average")).toHaveText((Math.round((12000 + 6000 + 8421) / 3)).toLocaleString("en"));
  await expect(section.getByTestId("steps-goal-days")).toHaveText("1 day");
  await page.getByRole("radio", { name: "1W" }).click();
  await expect(section.getByTestId("bar")).toHaveCount(3);

  // Tap yesterday's bar (second from the right of 7), then Edit.
  const chart = section.getByTestId("steps-chart");
  const box = (await chart.locator("svg").boundingBox())!;
  const plot = box.width - 40;
  await page.mouse.click(box.x + 40 + plot * (5.5 / 7), box.y + box.height / 2);
  await expect(chart.getByTestId("steps-chart-readout")).toHaveText("6,000 steps");
  await chart.getByRole("button", { name: "Edit" }).click();
  const edit = page.getByTestId("steps-sheet");
  await expect(edit.getByText("From Apple Health.", { exact: false })).toBeVisible();
  await edit.getByTestId("steps-form-input").fill("6500");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toBeHidden();
  expect(fake.tables.steps_daily.find((r) => r.day === addDays(today(), -1))).toMatchObject({ steps: 6500, source: "manual" });
});

test("the daily step goal can be changed from Me", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await nav(page).getByRole("link", { name: "Me" }).click();
  await expect(page.getByTestId("me-step-goal")).toHaveText("10,000");
  await page.getByRole("button", { name: /Daily step goal/ }).click();
  const sheet = page.getByTestId("step-goal-sheet");
  await sheet.getByRole("button", { name: "500 more" }).click();
  await sheet.getByRole("button", { name: "500 more" }).click();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("me-step-goal")).toHaveText("11,000");
  expect(fake.tables.profiles[0].step_goal).toBe(11000);
});

test("Apple Health: the key is shown once with the address, only its hash is saved, and it can be revoked", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await nav(page).getByRole("link", { name: "Me" }).click();
  await expect(page.getByTestId("me-apple-health")).toContainText("Connect");
  await page.getByTestId("me-apple-health").click();

  const sheet = page.getByTestId("apple-health-sheet");
  await sheet.getByRole("button", { name: "Make my key" }).click();
  const token = (await sheet.getByTestId("token-value").textContent())!;
  expect(token).toMatch(/^kar_[\w-]{43}$/);
  await expect(sheet.getByTestId("steps-url")).toHaveText(/^https?:\/\/[^/]+\/api\/ingest\/steps$/);
  await expect(sheet.getByText("Find Health Samples")).toBeVisible();

  // Only the hash (and the last 4 characters) reach the database.
  expect(fake.tables.api_tokens).toHaveLength(1);
  const saved = fake.tables.api_tokens[0];
  expect(saved.token_hash).toBe(createHash("sha256").update(token).digest("hex"));
  expect(saved.hint).toBe(token.slice(-4));
  expect(JSON.stringify(fake.tables.api_tokens)).not.toContain(token);

  // Reopened: the key itself is gone; it's listed by its last characters.
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("me-apple-health")).toContainText("Key made");
  await page.getByTestId("me-apple-health").click();
  await expect(sheet.getByTestId("token-value")).toHaveCount(0);
  const row = sheet.getByTestId("token-row");
  await expect(row).toContainText(`…${token.slice(-4)}`);
  await expect(row).toContainText("not used yet");
  await row.getByRole("button", { name: "Revoke" }).click();
  await expect(row).toHaveCount(0);
  expect(fake.tables.api_tokens[0].revoked_at).toBeTruthy();
});

test("Progress → Nutrition: calories per day against the target, and average macros", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedFood(fake, 3, 1800, 140);
  seedFood(fake, 2, 2200, 160);
  seedFood(fake, 1, 2000, 150);
  seedFood(fake, 0, 600, 40); // today: still being logged, so not in the averages
  await login(page);
  await nav(page).getByRole("link", { name: "Progress" }).click();
  await page.getByRole("tab", { name: "Nutrition" }).click();

  const section = page.getByTestId("nutrition-section");
  await expect(section.getByTestId("kcal-average")).toHaveText("2,000 kcal");
  await expect(section.getByTestId("kcal-vs-target")).toHaveText("+0");
  await expect(section.getByTestId("avg-protein")).toHaveText("150 g / 150");
  await expect(section.getByTestId("bar")).toHaveCount(4);

  const chart = section.getByTestId("kcal-chart");
  const box = (await chart.locator("svg").boundingBox())!;
  await page.mouse.click(box.x + box.width - 6, box.y + box.height / 2); // today's bar, at the right
  await expect(chart.getByTestId("kcal-chart-readout")).toHaveText("600 kcal");
});

test("the Shortcut's address answers in Safari, and turns away requests without a key", async ({ request }) => {
  const info = await request.get("/api/ingest/steps");
  expect(info.status()).toBe(200);
  expect((await info.json()).send.body).toEqual({ steps: 8421 });

  const noKey = await request.post("/api/ingest/steps", { data: { steps: 8421 } });
  expect(noKey.status()).toBe(401);
  expect((await noKey.json()).error).toContain("Authorization");

  const badBody = await request.post("/api/ingest/weight", { headers: { Authorization: `Bearer kar_${"x".repeat(43)}`, "Content-Type": "application/json" }, data: "kg=72" });
  expect(badBody.status()).toBe(400);
});

test("without the stage 3 database update, the app still works and says what to do", async ({ page }) => {
  await fakeSupabase(page, { missingStage3: true });
  await login(page);
  await expect(page.getByTestId("db-update-pill")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("day-steps")).toHaveText("—");
  await expect(page.getByTestId("day-left")).toBeVisible(); // food and targets still work
});
