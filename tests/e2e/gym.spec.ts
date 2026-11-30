import { expect, test, type Page } from "@playwright/test";
import { addDays, toIsoDate } from "../../lib/dates";
import { fakeFoodApis } from "./fake-food-apis";
import { fakeSupabase, login, USER, type Fake } from "./fake-supabase";

// Stage 4: the gym log.

const today = () => toIsoDate(new Date());
const nav = (page: Page) => page.getByRole("navigation", { name: "Main" });

/** A finished workout some days ago: Bench Press with the given sets. */
function seedBench(fake: Fake, daysAgo: number, sets: Array<[number, number]>, id = `w${daysAgo}`) {
  const d = addDays(today(), -daysAgo);
  fake.tables.workouts.push({ id, user_id: USER.id, workout_date: d, started_at: `${d}T17:00:00.000Z`, ended_at: `${d}T18:00:00.000Z`, routine_id: null, name: "Push Day", notes: null, kind: "full", status: "finished" });
  fake.tables.workout_exercises.push({ id: `${id}-bench`, user_id: USER.id, workout_id: id, exercise_id: "ex-bench", sort_order: 0, notes: null });
  sets.forEach(([kg, reps], i) =>
    fake.tables.workout_sets.push({ id: `${id}-s${i}`, user_id: USER.id, workout_exercise_id: `${id}-bench`, sort_order: i, weight_kg: kg, reps, duration_s: null, distance_m: null, rpe: null, completed_at: `${d}T17:1${i}:00.000Z` }),
  );
}

async function startEmpty(page: Page) {
  await nav(page).getByRole("link", { name: "Gym" }).click();
  await page.getByTestId("gym-start").click();
  await page.getByTestId("start-empty").click();
  await expect(page.getByTestId("workout-screen")).toBeVisible();
}

async function addExercise(page: Page, name: string) {
  await page.getByTestId("add-exercise").click();
  const picker = page.getByTestId("exercise-picker");
  await picker.getByLabel("Search exercises").fill(name);
  await picker.getByTestId("exercise-option").filter({ hasText: name }).first().click();
  await expect(picker).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await fakeFoodApis(page);
});

test("a workout: last time's numbers in every set, one tap to repeat, rest timer, then a summary with PRs", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedBench(fake, 3, [
    [60, 8],
    [60, 6],
  ]);
  await login(page);
  await startEmpty(page);
  await addExercise(page, "Bench Press");

  const rows = page.getByTestId("set-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).getByTestId("set-last")).toHaveText("60 × 8");
  await expect(rows.nth(0).getByLabel("Set 1 weight in kg")).toHaveAttribute("placeholder", "60");

  // One tap repeats last time's set, and the rest timer starts.
  await rows.nth(0).getByTestId("set-done").click();
  await expect(rows.nth(0).getByTestId("set-done")).toHaveAttribute("aria-pressed", "true");
  await expect(rows.nth(0).getByLabel("Set 1 weight in kg")).toHaveValue("60");
  await expect(page.getByTestId("rest-timer")).toBeVisible();
  await expect(page.getByTestId("rest-left")).toHaveText(/^1:(30|29|28)$/);
  await page.getByRole("button", { name: "15 seconds more" }).click();
  await expect(page.getByTestId("rest-left")).toHaveText(/^1:(45|44|43|42)$/);

  // A heavier second set.
  await rows.nth(1).getByLabel("Set 2 weight in kg").fill("62.5");
  await rows.nth(1).getByTestId("set-done").click();
  await expect(page.getByTestId("workout-clock")).toContainText("2/2 sets");

  await page.getByTestId("finish-workout").click();
  const summary = page.getByTestId("workout-summary");
  await expect(summary).toBeVisible();
  await expect(summary.getByTestId("summary-sets")).toHaveText("2");
  await expect(summary.getByTestId("summary-volume")).toHaveText("855 kg");
  await expect(summary.getByTestId("pr-row")).toContainText("Heaviest weight: 62.5 kg (was 60 kg)");
  await expect(page.getByTestId("hanafubuki")).toBeAttached();

  const saved = fake.tables.workouts.find((w) => w.workout_date === today() && w.kind === "full");
  expect(saved).toMatchObject({ status: "finished" });
  const sets = fake.tables.workout_sets.filter((s) => fake.tables.workout_exercises.some((e) => e.id === s.workout_exercise_id && e.workout_id === saved!.id));
  expect(sets.map((s) => [s.weight_kg, s.reps])).toEqual([
    [60, 8],
    [62.5, 6],
  ]);
});

test("the workout in progress survives closing the app, and comes back from the banner", async ({ page }) => {
  await fakeSupabase(page);
  await login(page);
  await startEmpty(page);
  await addExercise(page, "Dumbbell Curl");
  const rows = page.getByTestId("set-row");
  await rows.nth(0).getByLabel("Set 1 weight in kg").fill("12");
  await rows.nth(0).getByLabel("Set 1 reps").fill("10");
  await rows.nth(0).getByTestId("set-done").click();

  await page.reload();
  const banner = page.getByTestId("resume-banner");
  await expect(banner).toBeVisible();
  await banner.click();
  await expect(page.getByTestId("workout-screen")).toBeVisible();
  await expect(rows.nth(0).getByTestId("set-done")).toHaveAttribute("aria-pressed", "true");
  await expect(rows.nth(0).getByLabel("Set 1 weight in kg")).toHaveValue("12");

  // Discarding needs a second tap.
  await page.getByTestId("discard-workout").click();
  await expect(page.getByTestId("workout-screen")).toBeVisible();
  await page.getByTestId("discard-workout").click();
  await expect(page.getByTestId("workout-screen")).toBeHidden();
  await expect(banner).toBeHidden();
});

test("no signal at the gym: Finish keeps the workout on the phone, and it saves by itself once back online", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await startEmpty(page);
  await addExercise(page, "Dumbbell Curl");
  const rows = page.getByTestId("set-row");
  await rows.nth(0).getByLabel("Set 1 weight in kg").fill("12");
  await rows.nth(0).getByLabel("Set 1 reps").fill("10");
  await rows.nth(0).getByTestId("set-done").click();

  fake.down = true;
  await page.getByTestId("finish-workout").click();
  await expect(page.getByText("Your workout is safe on this phone", { exact: false })).toBeVisible();
  expect(fake.tables.workouts).toHaveLength(0);
  await page.getByRole("button", { name: "Minimize workout" }).click();
  await expect(page.getByTestId("resume-banner")).toContainText("waiting to save");

  // Signal is back: the phone says it's online again.
  fake.down = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByTestId("workout-summary")).toBeVisible({ timeout: 10_000 });
  expect(fake.tables.workouts).toHaveLength(1);
  await expect(page.getByTestId("resume-banner")).toBeHidden();
});

test("a routine: build it once, then start it with its sets and reps", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await nav(page).getByRole("link", { name: "Gym" }).click();
  await page.getByTestId("new-routine").click();
  const editor = page.getByTestId("routine-editor");
  await editor.getByLabel("Name").fill("Leg Day");
  await editor.getByTestId("routine-add-exercise").click();
  await page.getByTestId("exercise-picker").getByTestId("exercise-option").filter({ hasText: "Back Squat" }).click();
  const item = editor.getByTestId("routine-item");
  await item.getByRole("button", { name: "One set more" }).click();
  await item.getByLabel("Target reps for Back Squat").fill("5");
  await editor.getByRole("button", { name: "Save routine" }).click();
  await expect(editor).toBeHidden();
  expect(fake.tables.routines[0]).toMatchObject({ name: "Leg Day" });
  expect(fake.tables.routine_exercises[0]).toMatchObject({ exercise_id: "ex-squat", target_sets: 4, target_reps: 5 });

  await page.getByRole("button", { name: "Start Leg Day" }).click();
  const screen = page.getByTestId("workout-screen");
  await expect(screen.getByLabel("Workout name")).toHaveValue("Leg Day");
  const rows = page.getByTestId("set-row");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0).getByLabel("Set 1 reps")).toHaveAttribute("placeholder", "5");

  // No history yet: the weight has to be typed.
  await rows.nth(0).getByTestId("set-done").click();
  await expect(page.getByText("Enter the weight")).toBeVisible();
  await rows.nth(0).getByLabel("Set 1 weight in kg").fill("100");
  await rows.nth(0).getByTestId("set-done").click();
  await expect(rows.nth(0).getByLabel("Set 1 reps")).toHaveValue("5");
});

test("quick check-in from Today counts as a session", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  const card = page.getByTestId("gym-card");
  await expect(card.getByTestId("gym-card-text")).toHaveText("No workout");
  await card.getByTestId("gym-card-check-in").click();
  await expect(card.getByTestId("gym-card-text")).toHaveText("Trained ✓");
  expect(fake.tables.workouts[0]).toMatchObject({ kind: "checkin", workout_date: today(), status: "finished" });

  await nav(page).getByRole("link", { name: "Progress" }).click();
  await page.getByRole("tab", { name: "Gym" }).click();
  await expect(page.getByTestId("gym-sessions")).toHaveText("1");
});

test("a saved workout can be edited, then deleted", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedBench(fake, 1, [
    [60, 8],
    [60, 6],
  ]);
  await login(page);
  await nav(page).getByRole("link", { name: "Gym" }).click();
  await page.getByTestId("workout-row").first().click();
  const detail = page.getByTestId("workout-detail");
  await expect(detail.getByTestId("detail-exercise")).toContainText("60 × 8");
  await detail.getByTestId("edit-workout").click();

  const rows = page.getByTestId("set-row");
  await expect(page.getByTestId("workout-clock")).toContainText("Editing");
  await rows.nth(1).getByLabel("Set 2 reps").fill("7");
  // Remove the first set (from its menu).
  await rows.nth(0).getByRole("button", { name: "Set 1 options" }).click();
  await page.getByRole("button", { name: "Delete set" }).click();
  await page.getByTestId("finish-workout").click();
  await expect(page.getByText("Workout updated")).toBeVisible();
  const left = fake.tables.workout_sets.filter((s) => s.workout_exercise_id === "w1-bench");
  expect(left.map((s) => [s.weight_kg, s.reps])).toEqual([[60, 7]]);

  await page.getByTestId("workout-row").first().click();
  await detail.getByTestId("delete-workout").click();
  await detail.getByTestId("delete-workout").click();
  await expect(detail).toBeHidden();
  expect(fake.tables.workouts).toHaveLength(0);
  expect(fake.tables.workout_sets).toHaveLength(0);
});

test("an exercise that's not in the library can be created on the spot", async ({ page }) => {
  const fake = await fakeSupabase(page);
  await login(page);
  await startEmpty(page);
  await page.getByTestId("add-exercise").click();
  const picker = page.getByTestId("exercise-picker");
  await picker.getByLabel("Search exercises").fill("Zercher Squat");
  await picker.getByTestId("create-exercise").click();
  const form = picker.getByTestId("create-exercise-form");
  await expect(form.getByLabel("Name")).toHaveValue("Zercher Squat");
  await form.getByRole("button", { name: "Quads" }).click();
  await form.getByRole("button", { name: "Create exercise" }).click();
  await expect(picker).toBeHidden();
  await expect(page.getByTestId("workout-exercise")).toContainText("Zercher Squat");
  expect(fake.tables.exercises.find((e) => e.name === "Zercher Squat")).toMatchObject({ muscle_group: "quads", user_id: USER.id });
});

test("each exercise has a page with its bests and a chart over time", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedBench(fake, 14, [[55, 8]]);
  seedBench(fake, 7, [[57.5, 8]]);
  seedBench(fake, 2, [
    [60, 8],
    [65, 3],
  ]);
  await login(page);
  await nav(page).getByRole("link", { name: "Gym" }).click();
  await page.getByTestId("exercise-library").click();
  // It's listed under "Recent" and under all exercises.
  await page.getByTestId("exercise-picker").getByTestId("exercise-option").filter({ hasText: "Bench Press" }).first().click();
  const sheet = page.getByTestId("exercise-detail");
  await expect(sheet.getByTestId("best-weight")).toHaveText("65 kg");
  await expect(sheet.getByTestId("best-e1rm")).toHaveText("76 kg"); // 60 × (1 + 8/30)
  await expect(sheet.getByTestId("line-dot")).toHaveCount(3);
});

test("＋ → Start workout, and the calendar marks trained days", async ({ page }) => {
  const fake = await fakeSupabase(page);
  seedBench(fake, 0, [[60, 8]], "today-w");
  await login(page);
  await nav(page).getByRole("button", { name: "Add" }).click();
  await page.getByTestId("add-workout").click();
  await expect(page.getByTestId("start-sheet")).toBeVisible();
  await page.keyboard.press("Escape");

  await nav(page).getByRole("link", { name: "Gym" }).click();
  await expect(page.getByTestId("trained-day")).toHaveCount(1);
  await expect(page.getByTestId("calendar-count")).toHaveText("1 session");
  await expect(page.getByTestId("gym-check-in")).toHaveCount(0); // already trained today
});

test("without the stage 4 database update, the app still works and says what to do", async ({ page }) => {
  await fakeSupabase(page, { missingStage4: true });
  await login(page);
  await expect(page.getByTestId("db-update-pill")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("day-left")).toBeVisible();
});

test("the exercise list stays calm: same height while filtering, search pinned on top, no sideways wobble", async ({ page }) => {
  const fake = await fakeSupabase(page);
  const muscles = ["chest", "back", "quads", "shoulders", "biceps", "core"];
  for (let i = 0; i < 60; i++) fake.tables.exercises.push({ id: `x${i}`, name: `Exercise ${i}`, muscle_group: muscles[i % muscles.length], equipment: "dumbbell", kind: "weight_reps" } as never);
  await login(page);
  await nav(page).getByRole("link", { name: "Gym" }).click();
  await page.getByTestId("exercise-library").click();
  const sheet = page.getByTestId("exercise-picker");
  const body = sheet.locator("[data-sheet-body]");
  const search = sheet.getByLabel("Search exercises");
  await expect(sheet.getByTestId("exercise-option").first()).toBeVisible();
  await page.waitForTimeout(500); // let it finish sliding up
  const before = (await sheet.boundingBox())!;
  const searchAt = (await search.boundingBox())!.y;

  // Scrolled far down: the search bar is still right there.
  await body.evaluate((el) => (el.scrollTop = 1200));
  await expect.poll(async () => (await search.boundingBox())!.y).toBe(searchAt);
  // Only up and down, never sideways.
  expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);

  // Picking a muscle starts the list from the top; one result doesn't shrink the panel.
  await sheet.getByRole("radio", { name: "Chest" }).click();
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBe(0);
  await search.fill("bench");
  await expect(sheet.getByTestId("exercise-option")).toHaveCount(1);
  const after = (await sheet.boundingBox())!;
  expect(Math.round(after.y)).toBe(Math.round(before.y));
  expect(Math.round(after.height)).toBe(Math.round(before.height));
});
