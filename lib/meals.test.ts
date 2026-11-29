import { describe, expect, it } from "vitest";
import { mealJp, pickMealSlot, type MealSlot } from "./meals";

const slots: MealSlot[] = [
  { id: "b", name: "Breakfast", sort_order: 0 },
  { id: "l", name: "Lunch", sort_order: 1 },
  { id: "d", name: "Dinner", sort_order: 2 },
  { id: "s", name: "Snacks", sort_order: 3 },
];
const at = (h: number, m = 0) => new Date(2026, 10, 29, h, m);

describe("pickMealSlot", () => {
  it("picks the meal for the time of day", () => {
    expect(pickMealSlot(slots, at(7))!.id).toBe("b");
    expect(pickMealSlot(slots, at(10, 59))!.id).toBe("b");
    expect(pickMealSlot(slots, at(11))!.id).toBe("l");
    expect(pickMealSlot(slots, at(16))!.id).toBe("s");
    expect(pickMealSlot(slots, at(19, 30))!.id).toBe("d");
    expect(pickMealSlot(slots, at(23))!.id).toBe("s");
    expect(pickMealSlot(slots, at(2))!.id).toBe("s");
  });
  it("falls back to the first meal when names were changed", () => {
    expect(pickMealSlot([{ id: "x", name: "Meal 2", sort_order: 1 }, { id: "y", name: "Meal 1", sort_order: 0 }], at(12))!.id).toBe("y");
  });
  it("returns null with no meals", () => {
    expect(pickMealSlot([], at(12))).toBeNull();
  });
});

describe("mealJp", () => {
  it("gives Japanese names for the default meals", () => {
    expect(mealJp("Breakfast")).toBe("朝食");
    expect(mealJp(" snacks ")).toBe("間食");
    expect(mealJp("Pre-workout")).toBeNull();
  });
});
