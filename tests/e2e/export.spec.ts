import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { toIsoDate } from "../../lib/dates";
import { fakeFoodApis } from "./fake-food-apis";
import { fakeSupabase, login, USER } from "./fake-supabase";

// Stage 6: export everything (JSON) and the main lists (CSV).

const today = () => toIsoDate(new Date());

async function download(page: Page, testId: string) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByTestId(testId).click()]);
  return { name: file.suggestedFilename(), text: await readFile((await file.path())!, "utf8") };
}

test("Me → Your data: everything as JSON, and the food log as a spreadsheet", async ({ page }) => {
  await fakeFoodApis(page);
  const fake = await fakeSupabase(page);
  fake.tables.log_entries.push({ id: "e1", user_id: USER.id, log_date: today(), meal_slot_id: "slot-lunch", food_id: null, name: 'Bread, "sourdough"', brand: null, amount: 1, unit: "quick", grams: null, kcal: 260, protein_g: 9, carbs_g: 50, fat_g: 2, source: "quick", is_ai_estimate: false, created_at: new Date().toISOString() });
  fake.tables.weigh_ins.push({ id: "w2", user_id: USER.id, measured_on: today(), weight_kg: 59.5, source: "manual" });
  await login(page);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me" }).click();

  const json = await download(page, "export-json");
  expect(json.name).toBe(`karori-${today()}.json`);
  const all = JSON.parse(json.text);
  expect(all.app).toBe("Karori");
  expect(all.tables.log_entries).toHaveLength(1);
  expect(all.tables.weigh_ins.map((w: { weight_kg: number }) => w.weight_kg)).toContain(59.5);
  expect(all.tables.profiles).toHaveLength(1);
  // My own exercises only, not the shared library.
  expect(all.tables.exercises).toEqual([]);
  expect(JSON.stringify(all.tables.api_tokens ?? [])).not.toContain("token_hash");

  const csv = await download(page, "export-food");
  expect(csv.name).toBe(`karori-${today()}-food-log.csv`);
  const lines = csv.text.trim().split("\r\n");
  expect(lines[0]).toContain("date,meal,food");
  expect(lines[1]).toContain(`${today()},Lunch,"Bread, ""sourdough""",`);

  const weight = await download(page, "export-weight");
  expect(weight.text).toContain(`${today()},59.5,manual`);
});
