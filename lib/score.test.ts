import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { bandFactor, isComplete, SCORE_CONFIG, scoreWeek, streaks, weekDates, weekStartOf, wordFor, type DayInput, type DayTarget } from "./score";

const MON = "2026-11-23"; // a Monday
const AFTER = "2026-12-01"; // the week is over
const cut: DayTarget = { kcal: 2000, protein: 150, goalType: "cut" };
const maintain: DayTarget = { ...cut, goalType: "maintain" };
const bulk: DayTarget = { ...cut, goalType: "bulk" };

/** A week where every day has `kcal`/`protein` logged and the given target. */
function week(kcal: number, protein: number, target: DayTarget | null = cut, overrides: Partial<DayInput>[] = []): DayInput[] {
  return weekDates(MON).map((date, i) => ({ date, kcal, protein, entries: 3, status: null, target, ...overrides[i] }));
}

describe("weeks", () => {
  it("start on Monday", () => {
    expect(weekStartOf("2026-11-23")).toBe("2026-11-23");
    expect(weekStartOf("2026-11-29")).toBe("2026-11-23"); // Sunday belongs to the week before
    expect(weekStartOf("2026-11-30")).toBe("2026-11-30");
    expect(weekStartOf("2027-01-01")).toBe("2026-12-28"); // across the new year
    expect(weekDates(MON)).toHaveLength(7);
    expect(weekDates(MON)[6]).toBe("2026-11-29");
  });
});

describe("bandFactor", () => {
  const band = SCORE_CONFIG.bands.cut;
  it("is 1 inside the band and 0 at the edges, straight line between", () => {
    expect(bandFactor(0, band)).toBe(1);
    expect(bandFactor(-0.1, band)).toBe(1);
    expect(bandFactor(0.02, band)).toBe(1);
    expect(bandFactor(0.15, band)).toBe(0);
    expect(bandFactor(0.5, band)).toBe(0);
    expect(bandFactor(-0.35, band)).toBe(0);
    expect(bandFactor(0.085, band)).toBeCloseTo(0.5);
    expect(bandFactor(-0.225, band)).toBeCloseTo(0.5);
  });
});

describe("week words", () => {
  it("a kind word, never a fail: Great from 80, Good from 60, Steady below", () => {
    expect([100, 80, 79, 60, 59, 0].map((s) => wordFor(s))).toEqual(["great", "great", "good", "good", "steady", "steady"]);
  });
  it("a normal week that's roughly on track is a great week, not just a perfect one", () => {
    // 5% over budget while cutting, protein hit on most days, one day not logged.
    const w = scoreWeek(week(2100, 150, cut, [{ protein: 120 }, { protein: 120 }, {}, {}, {}, {}, { entries: 0, kcal: 0, protein: 0 }]), AFTER);
    expect(w.word).toBe("great");
  });
});

describe("isComplete", () => {
  const today = "2026-11-25";
  it("past days with food count unless marked incomplete", () => {
    expect(isComplete({ date: "2026-11-24", entries: 2, status: null }, today)).toBe(true);
    expect(isComplete({ date: "2026-11-24", entries: 2, status: "incomplete" }, today)).toBe(false);
    expect(isComplete({ date: "2026-11-24", entries: 0, status: null }, today)).toBe(false);
  });
  it("today only counts once marked complete; future days never", () => {
    expect(isComplete({ date: today, entries: 5, status: null }, today)).toBe(false);
    expect(isComplete({ date: today, entries: 5, status: "complete" }, today)).toBe(true);
    expect(isComplete({ date: "2026-11-26", entries: 0, status: "complete" }, today)).toBe(false);
  });
  it("a day marked complete counts even with nothing logged (a fasting day)", () => {
    expect(isComplete({ date: "2026-11-24", entries: 0, status: "complete" }, today)).toBe(true);
  });
});

describe("scoreWeek", () => {
  it("a perfect cutting week scores 100 (A+)", () => {
    const w = scoreWeek(week(1900, 150), AFTER);
    expect(w).toMatchObject({ finished: true, goalType: "cut", countedDays: 7, elapsedDays: 7, score: 100, word: "great", onTargetDays: 7 });
    expect(w.parts).toEqual({ calories: 60, protein: 25, consistency: 15 });
    expect(w.budget).toBe(14000);
    expect(w.actual).toBe(13300);
  });

  it("cutting: going over costs points fast", () => {
    // 8.5% over budget → half the calorie points.
    const w = scoreWeek(week(2170, 150), AFTER);
    expect(w.parts.calories).toBe(30);
    expect(w.score).toBe(70);
    expect(w.word).toBe("good");
  });

  it("cutting: eating far less than planned also loses points (gently)", () => {
    expect(scoreWeek(week(1550, 150), AFTER).parts.calories).toBe(30); // 22.5% under
  });

  it("maintaining is symmetric: 12.5% over or under → half points", () => {
    expect(scoreWeek(week(2250, 150, maintain), AFTER).parts.calories).toBe(30);
    expect(scoreWeek(week(1750, 150, maintain), AFTER).parts.calories).toBe(30);
  });

  it("bulking: under-eating loses points fast, a little over is ideal", () => {
    expect(scoreWeek(week(2100, 150, bulk), AFTER).parts.calories).toBe(60);
    expect(scoreWeek(week(1830, 150, bulk), AFTER).parts.calories).toBe(30); // 8.5% under
  });

  it("protein: 95% counts as hit, less scores proportionally", () => {
    expect(scoreWeek(week(2000, 143), AFTER).parts.protein).toBe(25); // 95.3%
    expect(scoreWeek(week(2000, 75), AFTER).parts.protein).toBe(12.5); // 50%
  });

  it("unlogged days don't count as eating nothing; they cost consistency points instead", () => {
    const days = week(2000, 150, cut, [{}, {}, {}, { kcal: 0, protein: 0, entries: 0 }, { kcal: 0, protein: 0, entries: 0 }]);
    const w = scoreWeek(days, AFTER);
    expect(w.countedDays).toBe(5);
    expect(w.parts.calories).toBe(60); // only the 5 logged days are compared with their budget
    expect(w.parts.consistency).toBeCloseTo(10.7, 1); // 5/7 × 15
    expect(w.score).toBe(96);
  });

  it("a day marked incomplete is left out of calories and protein", () => {
    const w = scoreWeek(week(2000, 150, cut, [{ kcal: 600, status: "incomplete" }]), AFTER);
    expect(w.countedDays).toBe(6);
    expect(w.parts.calories).toBe(60);
  });

  it("days before I set goals don't count", () => {
    const days = week(2000, 150, cut, [{ target: null }, { target: null }]);
    expect(scoreWeek(days, AFTER).countedDays).toBe(5);
  });

  it("uses each day's own target when goals change mid-week", () => {
    const days = week(2000, 150, cut, [{}, {}, {}, { target: { ...maintain, kcal: 2500 } }, { target: { ...maintain, kcal: 2500 } }, { target: { ...maintain, kcal: 2500 } }, { target: { ...maintain, kcal: 2500 } }]);
    const w = scoreWeek(days, AFTER);
    expect(w.goalType).toBe("maintain"); // 4 days maintain vs 3 cut
    expect(w.budget).toBe(3 * 2000 + 4 * 2500);
  });

  it("on a tie between goal types, the later one wins", () => {
    const six = week(2000, 150, cut, [{ target: null }, {}, {}, {}, { target: bulk }, { target: bulk }, { target: bulk }]);
    expect(scoreWeek(six, AFTER).goalType).toBe("bulk");
  });

  it("no counted days → no score yet", () => {
    const w = scoreWeek(week(0, 0, cut, Array(7).fill({ entries: 0 })), AFTER);
    expect(w.score).toBeNull();
    expect(w.word).toBeNull();
  });

  describe("during the week", () => {
    const wed = "2026-11-25";
    it("scores the days so far; today counts only once marked complete", () => {
      const w = scoreWeek(week(1900, 150), wed);
      expect(w.finished).toBe(false);
      expect(w.countedDays).toBe(2); // Mon, Tue
      expect(w.elapsedDays).toBe(2);
      expect(w.score).toBe(100);
      const marked = scoreWeek(week(1900, 150, cut, [{}, {}, { status: "complete" }]), wed);
      expect(marked.countedDays).toBe(3);
      expect(marked.elapsedDays).toBe(3);
    });
    it("a missed day so far lowers consistency", () => {
      const w = scoreWeek(week(1900, 150, cut, [{ entries: 0, kcal: 0, protein: 0 }]), wed);
      expect(w.parts.consistency).toBe(7.5); // 1 of 2 days
    });
    it("a day's total is final once it's over, or once today is marked complete", () => {
      const ended = (w: ReturnType<typeof scoreWeek>) => w.days.map((d) => d.ended);
      expect(ended(scoreWeek(week(1900, 150), wed))).toEqual([true, true, false, false, false, false, false]);
      expect(ended(scoreWeek(week(1900, 150, cut, [{}, {}, { status: "complete" }]), wed))).toEqual([true, true, true, false, false, false, false]);
      // A missed day is still over (it just has nothing in it).
      expect(scoreWeek(week(1900, 150, cut, [{ entries: 0, kcal: 0 }]), wed).days[0]).toMatchObject({ ended: true, counted: false });
    });
    it("on Monday morning there's no score yet", () => {
      expect(scoreWeek(week(1900, 150), MON).score).toBeNull();
    });
  });

  it("finds the best day (closest to target) and counts on-target days", () => {
    const days = week(2000, 150, cut, [{ kcal: 2500 }, { kcal: 1990 }, { kcal: 1700 }]);
    const w = scoreWeek(days, AFTER);
    expect(w.bestDay?.date).toBe(addDays(MON, 3)); // exactly 2000
    expect(w.onTargetDays).toBe(5); // 2500 (+25%) and 1700 (−15%) are off target
  });
});

describe("streaks", () => {
  const today = "2026-11-25";
  const day = (date: string, extra: Partial<DayInput> = {}): DayInput => ({ date, kcal: 1900, protein: 150, entries: 3, status: null, target: cut, ...extra });

  it("counts back from yesterday when today isn't complete yet", () => {
    const days = [day("2026-11-21"), day("2026-11-22"), day("2026-11-23"), day("2026-11-24"), day(today)];
    expect(streaks(days, today)).toEqual({ logging: 4, protein: 4 });
  });
  it("includes today once it's marked complete", () => {
    expect(streaks([day("2026-11-24"), day(today, { status: "complete" })], today).logging).toBe(2);
  });
  it("breaks on a missed day", () => {
    expect(streaks([day("2026-11-21"), day("2026-11-23"), day("2026-11-24")], today).logging).toBe(2);
  });
  it("protein streak breaks when protein is missed", () => {
    expect(streaks([day("2026-11-22"), day("2026-11-23", { protein: 100 }), day("2026-11-24")], today)).toEqual({ logging: 3, protein: 1 });
  });
  it("is zero with nothing logged", () => {
    expect(streaks([], today)).toEqual({ logging: 0, protein: 0 });
  });
});
