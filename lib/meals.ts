/** Meal helpers. */

export interface MealSlot {
  id: string;
  name: string;
  sort_order: number;
}

/** Japanese labels for the default meals (shown small beside the English name). */
export const MEAL_JP: Record<string, string> = {
  breakfast: "朝食",
  lunch: "昼食",
  dinner: "夕食",
  snacks: "間食",
  snack: "間食",
};

export function mealJp(name: string): string | null {
  return MEAL_JP[name.trim().toLowerCase()] ?? null;
}

/**
 * Picks the meal that fits the time of day:
 * 4–10:59 breakfast · 11–14:59 lunch · 15–16:59 snacks · 17–21:59 dinner · otherwise snacks.
 * Falls back to the first meal if the default names were renamed.
 */
export function pickMealSlot(slots: MealSlot[], at: Date): MealSlot | null {
  if (slots.length === 0) return null;
  const h = at.getHours();
  const wanted = h >= 4 && h < 11 ? "breakfast" : h >= 11 && h < 15 ? "lunch" : h >= 17 && h < 22 ? "dinner" : "snack";
  const found = slots.find((s) => s.name.trim().toLowerCase().startsWith(wanted));
  return found ?? [...slots].sort((a, b) => a.sort_order - b.sort_order)[0];
}
