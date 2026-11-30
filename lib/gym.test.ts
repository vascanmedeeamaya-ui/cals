import { describe, expect, it } from "vitest";
import { bests, describeSet, e1rm, findPRs, formatClock, formatDuration, lastSession, parseClock, parseNumber, sessionPoints, volume, type ExerciseKind, type HistorySet } from "./gym";

let n = 0;
function h(workout: string, date: string, exercise: string, weight: number | null, reps: number | null, extra: Partial<HistorySet> = {}): HistorySet {
  return { set_id: `s${++n}`, workout_id: workout, workout_date: date, started_at: `${date}T17:00:00Z`, exercise_id: exercise, sort_order: n, weight_kg: weight, reps, duration_s: null, distance_m: null, rpe: null, ...extra };
}
const kinds = new Map<string, ExerciseKind>([["bench", "weight_reps"], ["pullup", "bodyweight_reps"], ["plank", "timed"]]);
const set = (exerciseId: string, weight: number | null, reps: number | null, durationS: number | null = null) => ({ exerciseId, weight, reps, durationS, distanceM: null });

describe("e1RM (Epley) and volume", () => {
  it("weight × (1 + reps/30); a single is the weight itself", () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(60, 8)).toBeCloseTo(76, 5);
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 2);
  });
  it("is null without weight or reps", () => {
    expect(e1rm(null, 8)).toBeNull();
    expect(e1rm(60, 0)).toBeNull();
  });
  it("adds up weight × reps", () => {
    expect(volume([{ weight: 60, reps: 8 }, { weight: 60, reps: 6 }, { weight: null, reps: 12 }])).toBe(840);
  });
});

describe("last time", () => {
  const history = [h("w1", "2026-11-20", "bench", 55, 8), h("w1", "2026-11-20", "bench", 55, 7), h("w2", "2026-11-27", "bench", 60, 8), h("w2", "2026-11-27", "bench", 60, 6), h("w2", "2026-11-27", "squat", 100, 5)];
  it("finds the most recent workout's sets for that exercise, in order", () => {
    expect(lastSession(history, "bench").map((s) => [s.weight_kg, s.reps])).toEqual([
      [60, 8],
      [60, 6],
    ]);
  });
  it("can skip a workout (when editing it)", () => {
    expect(lastSession(history, "bench", "w2").map((s) => s.weight_kg)).toEqual([55, 55]);
    expect(lastSession(history, "deadlift")).toEqual([]);
  });
});

describe("PRs", () => {
  const history = [h("w1", "2026-11-20", "bench", 60, 8), h("w1", "2026-11-20", "bench", 70, 3), h("w1", "2026-11-20", "pullup", null, 8), h("w1", "2026-11-20", "plank", null, null, { duration_s: 60 })];

  it("finds a heavier weight and a better estimated 1RM", () => {
    const prs = findPRs([set("bench", 72.5, 3)], history, kinds);
    expect(prs.map((p) => [p.kind, p.value, p.previous])).toEqual([
      ["weight", 72.5, 70],
      ["e1rm", expect.closeTo(79.75, 2), expect.closeTo(77, 2)],
    ]);
  });
  it("finds more reps at a weight lifted before", () => {
    const prs = findPRs([set("bench", 60, 10)], history, kinds);
    expect(prs.find((p) => p.kind === "reps")).toMatchObject({ value: 10, previous: 8, atWeight: 60 });
  });
  it("no PR for matching the old best, or for a weight never lifted before at lower e1RM", () => {
    expect(findPRs([set("bench", 60, 8)], history, kinds)).toEqual([]);
    expect(findPRs([set("bench", 50, 12)], history, kinds)).toEqual([]);
  });
  it("bodyweight: most reps; timed: longest time", () => {
    expect(findPRs([set("pullup", null, 10)], history, kinds)).toEqual([{ exerciseId: "pullup", kind: "reps", value: 10, previous: 8, atWeight: null }]);
    expect(findPRs([set("plank", null, null, 75)], history, kinds)).toEqual([{ exerciseId: "plank", kind: "time", value: 75, previous: 60, atWeight: null }]);
  });
  it("the first time doing an exercise is a baseline, not a PR", () => {
    expect(findPRs([set("deadlift", 140, 5)], history, kinds)).toEqual([]);
  });
});

describe("bests and chart points", () => {
  it("collects the bests across sets", () => {
    const b = bests([{ weight: 60, reps: 8, durationS: null, distanceM: null }, { weight: 70, reps: 3, durationS: null, distanceM: null }]);
    expect(b.heaviest).toBe(70);
    expect(b.repsAtWeight.get(60)).toBe(8);
    expect(b.bestE1rm).toBeCloseTo(77, 5);
  });
  it("one point per workout, oldest first, with the top set", () => {
    const history = [h("w2", "2026-11-27", "bench", 60, 8), h("w1", "2026-11-20", "bench", 55, 8), h("w2", "2026-11-27", "bench", 62.5, 5)];
    const pts = sessionPoints(history, "bench");
    expect(pts.map((p) => p.date)).toEqual(["2026-11-20", "2026-11-27"]);
    expect(pts[1]).toMatchObject({ topWeight: 62.5, topReps: 5, volume: 60 * 8 + 62.5 * 5 });
    expect(pts[1].e1rm).toBeCloseTo(76, 5);
  });
});

describe("formatting and parsing", () => {
  it("durations and clocks", () => {
    expect(formatDuration(52 * 60)).toBe("52 min");
    expect(formatDuration(65 * 60)).toBe("1 h 05 min");
    expect(formatClock(272)).toBe("4:32");
    expect(formatClock(3903)).toBe("1:05:03");
  });
  it("reads times as m:ss, h:mm:ss, or plain minutes", () => {
    expect(parseClock("1:30")).toBe(90);
    expect(parseClock("1:02:00")).toBe(3720);
    expect(parseClock("45")).toBe(2700);
    expect(parseClock("1:75")).toBeNull();
    expect(parseClock("abc")).toBeNull();
  });
  it("reads numbers with a comma or point", () => {
    expect(parseNumber("62,5")).toBe(62.5);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("-3")).toBeNull();
  });
  it("describes sets briefly", () => {
    expect(describeSet({ weight: 62.5, reps: 8, durationS: null, distanceM: null }, "weight_reps")).toBe("62.5 × 8");
    expect(describeSet({ weight: null, reps: 12, durationS: null, distanceM: null }, "bodyweight_reps")).toBe("× 12");
    expect(describeSet({ weight: null, reps: null, durationS: 1800, distanceM: 5000 }, "timed")).toBe("30:00 · 5 km");
  });
});
