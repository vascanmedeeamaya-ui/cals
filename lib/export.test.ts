import { describe, expect, it } from "vitest";
import { csvCell, foodLogCsv, toCsv, workoutsCsv } from "./export";

describe("CSV", () => {
  it("quotes only when needed", () => {
    expect(csvCell("Banana")).toBe("Banana");
    expect(csvCell('Bread, "sourdough"')).toBe('"Bread, ""sourdough"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(72.5)).toBe("72.5");
    expect(csvCell(-0.5)).toBe("-0.5");
    expect(csvCell(true)).toBe("yes");
  });
  it("keeps spreadsheets from running text as formulas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+1 snack")).toBe("'+1 snack");
    expect(csvCell("@me")).toBe("'@me");
  });
  it("writes a header row and one row per item", () => {
    expect(toCsv([{ a: 1, b: "x" }], [{ key: "a", header: "A" }, { key: "b", header: "B" }])).toBe("A,B\r\n1,x\r\n");
  });
});

describe("exports", () => {
  it("food log: sorted by day, with meal names", () => {
    const csv = foodLogCsv(
      [
        { log_date: "2026-11-30", created_at: "2", meal_slot_id: "m2", name: "Ramen", kcal: 610, source: "quick", is_ai_estimate: false },
        { log_date: "2026-11-29", created_at: "1", meal_slot_id: "m1", name: "Oats", kcal: 300, source: "search", is_ai_estimate: false },
      ],
      [
        { id: "m1", name: "Breakfast" },
        { id: "m2", name: "Dinner" },
      ],
    );
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("date,meal,food,brand,amount,unit,grams,kcal,protein_g,carbs_g,fat_g,fiber_g,sugar_g,satfat_g,sodium_mg,how_logged,ai_estimate");
    expect(lines[1].startsWith("2026-11-29,Breakfast,Oats,")).toBe(true);
    expect(lines[2].startsWith("2026-11-30,Dinner,Ramen,")).toBe(true);
    expect(lines[2].endsWith(",quick,no")).toBe(true);
  });
  it("workouts: one row per set, and one for a check-in", () => {
    const csv = workoutsCsv(
      [
        { id: "w1", workout_date: "2026-11-28", started_at: "a", name: "Push", kind: "full" },
        { id: "w2", workout_date: "2026-11-29", started_at: "b", name: null, kind: "checkin" },
      ],
      [{ id: "we1", workout_id: "w1", exercise_id: "e1", sort_order: 0 }],
      [
        { workout_exercise_id: "we1", sort_order: 1, weight_kg: 62.5, reps: 6 },
        { workout_exercise_id: "we1", sort_order: 0, weight_kg: 60, reps: 8 },
      ],
      [{ id: "e1", name: "Bench Press" }],
    );
    expect(csv.trim().split("\r\n")).toEqual([
      "date,workout,exercise,set,weight_kg,reps,duration_s,distance_m,rpe",
      "2026-11-28,Push,Bench Press,1,60,8,,,",
      "2026-11-28,Push,Bench Press,2,62.5,6,,,",
      "2026-11-29,Gym ✓ check-in,,,,,,,",
    ]);
  });
});
