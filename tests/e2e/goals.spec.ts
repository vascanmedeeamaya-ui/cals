import { expect, test, type Page } from "@playwright/test";
import { addDays, toIsoDate } from "../../lib/dates";
import { weekStartOf } from "../../lib/score";
import { ageOn, planTargets } from "../../lib/targets";
import { fakeFoodApis } from "./fake-food-apis";
import { fakeSupabase, login, USER, type Fake } from "./fake-supabase";

// Stage 2: first-time setup, targets on Today, "day complete", weekly score, Me.

const today = () => toIsoDate(new Date());
/** 0 on Monday … 6 on Sunday. */
const daysSinceMonday = () => (new Date().getDay() + 6) % 7;
const onboarding = (page: Page) => page.getByTestId("onboarding");

function seedEntry(fake: Fake, date: string, kcal: number, protein: number, name = "Logged") {
  fake.tables.log_entries.push({
    id: `seed-${date}-${name}-${fake.tables.log_entries.length}`,
    user_id: USER.id,
    log_date: date,
    meal_slot_id: "slot-lunch",
    food_id: null,
    name,
    brand: null,
    amount: 1,
    unit: "quick",
    grams: null,
    kcal,
    protein_g: protein,
    carbs_g: 0,
    fat_g: 0,
    fiber_g: null,
    sugar_g: null,
    satfat_g: null,
    sodium_mg: null,
    source: "quick",
    is_ai_estimate: false,
    created_at: new Date().toISOString(),
  });
}

async function quickAdd(page: Page, kcal: number, protein?: number) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Add" }).click();
  await page.getByTestId("add-quick").click();
  const sheet = page.getByTestId("quick-add-sheet");
  await sheet.getByLabel("Calories (kcal)").fill(String(kcal));
  if (protein != null) await sheet.getByLabel("Protein g").fill(String(protein));
  await sheet.getByRole("button", { name: /^Log to/ }).click();
  await page.getByTestId("add-done").click();
  await expect(page.getByRole("dialog", { name: "Add food" })).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await fakeFoodApis(page);
});

test("first-time setup asks a few questions, explains the maths, and saves my targets", async ({ page }) => {
  const fake = await fakeSupabase(page, { onboarded: false });
  await login(page);
  const ob = onboarding(page);
  await expect(ob).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();

  await ob.getByRole("button", { name: "Let's go" }).click();
  await ob.getByRole("button", { name: "Next" }).click();
  await expect(ob.getByRole("alert")).toContainText("Choose one");
  await ob.getByRole("radio", { name: "Female", exact: true }).click();
  await ob.getByRole("button", { name: "Next" }).click();

  await ob.getByLabel("Date of birth").fill("2000-06-15");
  await expect(ob).toContainText(`You're ${ageOn("2000-06-15", today())}`);
  await ob.getByRole("button", { name: "Next" }).click();

  await ob.getByLabel("Height (cm)").fill("165");
  await ob.getByLabel("Weight (kg)").fill("600"); // typo: caught
  await ob.getByRole("button", { name: "Next" }).click();
  await expect(ob.getByRole("alert")).toContainText("weight in kilograms");
  await ob.getByLabel("Weight (kg)").fill("60");
  await ob.getByRole("button", { name: "Next" }).click();

  await ob.getByRole("radio", { name: /Moderately active/ }).click();
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByRole("radio", { name: /Lose fat/ }).click();
  await expect(ob.getByRole("radio", { name: "−0.5 kg/week" })).toHaveAttribute("aria-checked", "true");
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByLabel("Country").selectOption("RO");
  await ob.getByRole("button", { name: "Next" }).click();

  const expected = planTargets({ sex: "female", age: ageOn("2000-06-15", today()), heightCm: 165, weightKg: 60, activity: "moderate" }, -0.5);
  const results = ob.getByTestId("onboarding-results");
  await expect(results.getByTestId("ob-kcal-value")).toHaveText(expected.targets.kcal.toLocaleString("en"));
  await expect(results.getByRole("region", { name: "How we got your numbers" })).toContainText("Mifflin-St Jeor");
  await expect(results).toContainText(`${expected.targets.protein} g`);

  await ob.getByRole("button", { name: "Start using Karori" }).click();
  await expect(ob).toBeHidden();
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  await expect(page.getByTestId("day-left")).toHaveText(expected.targets.kcal.toLocaleString("en"));

  expect(fake.tables.profiles[0]).toMatchObject({ sex: "female", birthdate: "2000-06-15", height_cm: 165, activity_level: "moderate", country_code: "RO" });
  expect(fake.tables.profiles[0].onboarded_at).toBeTruthy();
  expect(fake.tables.weigh_ins[0]).toMatchObject({ measured_on: today(), weight_kg: 60, source: "onboarding" });
  expect(fake.tables.goal_history[0]).toMatchObject({ effective_from: today(), goal_type: "cut", rate_kg_per_week: -0.5, kcal: expected.targets.kcal, source: "formula" });
});

test("I can adjust the suggested numbers before saving", async ({ page }) => {
  const fake = await fakeSupabase(page, { onboarded: false });
  await login(page);
  const ob = onboarding(page);
  await ob.getByRole("button", { name: "Let's go" }).click();
  await ob.getByRole("radio", { name: "Male", exact: true }).click();
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByLabel("Date of birth").fill("1995-03-02");
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByLabel("Height (cm)").fill("180");
  await ob.getByLabel("Weight (kg)").fill("80");
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByRole("radio", { name: /Lightly active/ }).click();
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByRole("radio", { name: /Build muscle/ }).click();
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByRole("button", { name: "Adjust the numbers" }).click();
  await ob.getByLabel("Calories (kcal)").fill("2800");
  await ob.getByLabel("Protein g").fill("170");
  await ob.getByRole("button", { name: "Start using Karori" }).click();
  await expect(ob).toBeHidden();
  expect(fake.tables.goal_history[0]).toMatchObject({ goal_type: "bulk", rate_kg_per_week: 0.25, kcal: 2800, protein_g: 170, source: "manual" });
});

test("Today shows what's left of my target, and when I've gone over", async ({ page }) => {
  await fakeSupabase(page);
  await login(page);
  await expect(page.getByTestId("day-left")).toHaveText("2,000");
  await quickAdd(page, 500, 40);
  await expect(page.getByTestId("day-left")).toHaveText("1,500");
  await expect(page.getByText("kcal left")).toBeVisible();
  await expect(page.getByTestId("day-protein")).toHaveText("40 g");
  await quickAdd(page, 1800);
  await expect(page.getByTestId("day-left")).toHaveText("+300");
  await expect(page.getByText("kcal over")).toBeVisible();
});

test("marking today complete counts it toward this week (and can be undone)", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await quickAdd(page, 1900, 150);
  await expect(page.getByTestId("week-card")).toContainText("Your week starts once a day is complete");

  await page.getByTestId("mark-complete").click();
  await expect(page.getByTestId("day-complete")).toBeVisible();
  await expect(page.getByTestId("hanafubuki")).toBeAttached(); // a few petals for a completed day
  // A kind word and plain facts, no grade or score (a missed day earlier in the week still leaves a great week).
  await expect(page.getByTestId("week-word")).toHaveText("Great week so far");
  await expect(page.getByTestId("week-facts")).toHaveText("On track 1 of 1 day · protein 1");
  await expect(page.getByTestId("week-card")).not.toContainText(/\b[A-F][+−]?\b|out of 100/);
  expect(fake.tables.day_status).toEqual([expect.objectContaining({ log_date: today(), status: "complete" })]);
  // This week's details now show today's total; later days stay blank until they're over.
  await page.getByTestId("week-card").click();
  const todayRow = page.getByTestId("recap-sheet").getByTestId("day-total").nth(daysSinceMonday());
  await expect(todayRow).toContainText("1,900 kcal");
  if (daysSinceMonday() > 0) await expect(page.getByTestId("day-total").first()).toContainText("Nothing logged");
  if (daysSinceMonday() < 6) await expect(page.getByTestId("day-total").last()).toHaveText(/—/);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("recap-sheet")).toBeHidden();

  await page.getByTestId("day-complete").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("mark-complete")).toBeVisible();
  await expect(page.getByTestId("week-card")).toContainText("Your week starts once a day is complete");
  // The small shower tidies itself away after about 5 seconds.
  await expect(page.getByTestId("hanafubuki")).not.toBeAttached({ timeout: 8_000 });
});

test("last week's recap appears on Today, explains the week in plain words, and goes away once seen", async ({ page }) => {
  const fake = await fakeSupabase(page);
  const lastMonday = addDays(weekStartOf(today()), -7);
  for (let i = 0; i < 7; i++) seedEntry(fake, addDays(lastMonday, i), i < 5 ? 1900 : 2600, 150);
  await login(page);

  const card = page.getByTestId("last-week-card");
  await expect(card).toBeVisible();
  await card.click();
  const recap = page.getByTestId("recap-sheet");
  // 5 days at 1,900 + 2 at 2,600 = 14,700 vs 14,000 planned (+5%): a bit over, still a great week.
  await expect(recap.getByTestId("recap-word")).toHaveText("Great week");
  await expect(recap).toContainText("700 kcal over your plan (+5%) over 7 complete days");
  await expect(recap).toContainText("For losing fat, anywhere from 10% under to 2% over is right on track");
  await expect(recap).toContainText("Target hit on 7 of 7 days");
  await expect(recap).toContainText("7 of 7 days fully logged");
  await expect(recap).not.toContainText(/Perfect|out of 100| \/ 60/);
  // Each day's calories, Monday to Sunday.
  const days = recap.getByTestId("day-total");
  await expect(days).toHaveCount(7);
  await expect(days.first()).toContainText("1,900 kcal");
  await expect(days.last()).toContainText("2,600 kcal");
  await page.keyboard.press("Escape");

  await page.reload();
  await expect(page.getByTestId("week-card")).toBeVisible();
  await expect(page.getByTestId("last-week-card")).toBeHidden();
});

async function openGreatLastWeek(page: Page) {
  const fake = await fakeSupabase(page);
  const lastMonday = addDays(weekStartOf(today()), -7);
  for (let i = 0; i < 7; i++) seedEntry(fake, addDays(lastMonday, i), 1900, 150);
  await login(page);
  await page.getByTestId("last-week-card").click();
  await expect(page.getByTestId("recap-sheet").getByTestId("recap-word")).toHaveText("Great week");
}

test("a great week ends with a shower of sakura petals, which then tidies itself away", async ({ page }) => {
  await openGreatLastWeek(page);
  const petals = page.getByTestId("hanafubuki");
  await expect(petals).toBeAttached();
  await expect(petals).not.toBeAttached({ timeout: 12_000 });
});

test("no petals when the iPhone asks for reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openGreatLastWeek(page);
  await page.waitForTimeout(1000);
  await expect(page.getByTestId("hanafubuki")).toHaveCount(0);
});

test("Progress → Weeks lists past weeks with their words, and streaks", async ({ page }) => {
  const fake = await fakeSupabase(page);
  const thisMonday = weekStartOf(today());
  const lastMonday = addDays(thisMonday, -7);
  for (let i = 0; i < 7; i++) seedEntry(fake, addDays(lastMonday, i), 1900, 150);
  // Yesterday, too (if it's in this week), so the streak runs into this week.
  for (let d = thisMonday; d < today(); d = addDays(d, 1)) seedEntry(fake, d, 1950, 150);
  await login(page);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Progress" }).click();
  await page.getByRole("tab", { name: "Weeks" }).click();

  const history = page.getByTestId("score-history");
  await expect(history).toBeVisible();
  const lastWeekRow = history.getByTestId("week-row").filter({ hasText: "On track 7 of 7 days" });
  await expect(lastWeekRow).toContainText("花 Great");
  await expect(history.getByRole("button", { name: /: Great week$/ }).first()).toBeVisible();
  const daysBeforeToday = Math.round((Date.parse(today()) - Date.parse(lastMonday)) / 86_400_000);
  await expect(history).toContainText(`${daysBeforeToday} days`); // logging streak
  await lastWeekRow.click();
  await expect(page.getByTestId("recap-sheet").getByTestId("recap-word")).toHaveText("Great week");
});

test("Me shows my goals, and I can update them", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me" }).click();
  await expect(page.getByTestId("me-kcal")).toHaveText("2,000 kcal a day");
  await expect(page.getByText("Lose fat · −0.5 kg/wk")).toBeVisible();

  await page.getByRole("button", { name: "Update goals & profile" }).click();
  const ob = onboarding(page);
  await expect(ob.getByRole("radio", { name: "Female", exact: true })).toHaveAttribute("aria-checked", "true");
  for (let i = 0; i < 4; i++) await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByRole("radio", { name: /Maintain/ }).click();
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByRole("button", { name: "Next" }).click();
  await ob.getByRole("button", { name: "Save" }).click();
  await expect(ob).toBeHidden();

  await expect(page.getByText("Maintain", { exact: true })).toBeVisible();
  const goals = fake.tables.goal_history;
  expect(goals).toHaveLength(2); // the old goal stays in history; the new one starts today
  expect(goals[1]).toMatchObject({ effective_from: today(), goal_type: "maintain", rate_kg_per_week: 0 });
});

test("if the database hasn't had the stage 2 update, the app still works and says what to do", async ({ page }) => {
  await fakeSupabase(page, { missingStage2: true });
  await login(page);
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  await expect(page.getByTestId("db-update-pill")).toContainText("Database update needed");
  await expect(page.getByTestId("onboarding")).toBeHidden();
  // Screens that read the profile keep working (no reload loop).
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me" }).click();
  await expect(page.getByText("me@example.com")).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.getByText("me@example.com")).toBeVisible();
});
