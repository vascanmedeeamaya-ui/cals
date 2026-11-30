import { describe, expect, it } from "vitest";
import { addExercise, addSet, adjustRest, doneSets, fromRows, moveExercise, newDraft, progress, removeExercise, restLeft, toggleSet, toRows, updateSet, type Draft } from "./gym-draft";

function ids() {
  let i = 0;
  return () => `id${++i}`;
}
const NOW = "2026-11-30T17:00:00.000Z";
const prev = (weight: number | null, reps: number | null) => ({ weight, reps, durationS: null, distanceM: null });

function benchDraft(): Draft {
  const d = newDraft({ id: "w1", now: NOW, date: "2026-11-30" });
  return addExercise(d, { exerciseId: "bench", kind: "weight_reps", previous: [prev(60, 8), prev(60, 6)] }, ids());
}

describe("adding exercises and sets", () => {
  it("starts with as many sets as last time, each showing last time's numbers", () => {
    const d = benchDraft();
    expect(d.exercises[0].sets.map((s) => s.prev)).toEqual([prev(60, 8), prev(60, 6)]);
  });
  it("uses the routine's target sets, or 3 with no history", () => {
    const next = ids();
    const d = addExercise(newDraft({ id: "w", now: NOW, date: "2026-11-30" }), { exerciseId: "squat", kind: "weight_reps", previous: [], targetSets: 5, targetReps: 5 }, next);
    expect(d.exercises[0].sets).toHaveLength(5);
    const fresh = addExercise(d, { exerciseId: "curl", kind: "weight_reps", previous: [] }, next);
    expect(fresh.exercises[1].sets).toHaveLength(3);
  });
  it("a new set copies the set before it as its placeholder", () => {
    let d = benchDraft();
    d = toggleSet(d, d.exercises[0].id, d.exercises[0].sets[1].id, NOW, 90).draft;
    d = addSet(d, d.exercises[0].id, () => "new");
    expect(d.exercises[0].sets[2]).toMatchObject({ id: "new", prev: prev(60, 6), done: false });
  });
  it("reorders and removes exercises", () => {
    let d = addExercise(benchDraft(), { exerciseId: "row", kind: "weight_reps", previous: [] }, () => `x${Math.random()}`);
    d = moveExercise(d, d.exercises[1].id, -1);
    expect(d.exercises.map((e) => e.exerciseId)).toEqual(["row", "bench"]);
    expect(moveExercise(d, d.exercises[0].id, -1)).toBe(d);
    d = removeExercise(d, d.exercises[0].id);
    expect(d.exercises.map((e) => e.exerciseId)).toEqual(["bench"]);
  });
});

describe("ticking sets", () => {
  it("one tap repeats last time's set, and starts the rest timer", () => {
    const d = benchDraft();
    const ex = d.exercises[0];
    const { draft, error } = toggleSet(d, ex.id, ex.sets[0].id, NOW, 90);
    expect(error).toBeNull();
    expect(draft.exercises[0].sets[0]).toMatchObject({ weight: "60", reps: "8", done: true, completedAt: NOW });
    expect(draft.rest).toEqual({ startedAt: NOW, endsAt: "2026-11-30T17:01:30.000Z" });
    expect(restLeft(draft, Date.parse(NOW) + 30_000)).toBe(60);
  });
  it("what I type wins over last time", () => {
    let d = benchDraft();
    const ex = d.exercises[0];
    d = updateSet(d, ex.id, ex.sets[0].id, { weight: "62,5" });
    d = toggleSet(d, ex.id, ex.sets[0].id, NOW, 90).draft;
    expect(doneSets(d)).toEqual([{ exerciseId: "bench", weight: 62.5, reps: 8, durationS: null, distanceM: null, rpe: null }]);
  });
  it("explains what's missing instead of ticking", () => {
    const next = ids();
    const d = addExercise(newDraft({ id: "w", now: NOW, date: "2026-11-30" }), { exerciseId: "bench", kind: "weight_reps", previous: [] }, next);
    const ex = d.exercises[0];
    expect(toggleSet(d, ex.id, ex.sets[0].id, NOW, 90).error).toBe("Enter the reps");
    const withReps = updateSet(d, ex.id, ex.sets[0].id, { reps: "8" });
    expect(toggleSet(withReps, ex.id, ex.sets[0].id, NOW, 90).error).toBe("Enter the weight");
    const bad = updateSet(d, ex.id, ex.sets[0].id, { weight: "60", reps: "7.5" });
    expect(toggleSet(bad, ex.id, ex.sets[0].id, NOW, 90).error).toBe("Reps must be a whole number");
  });
  it("bodyweight needs only reps; timed needs a time; routine targets fill reps", () => {
    const next = ids();
    let d = newDraft({ id: "w", now: NOW, date: "2026-11-30" });
    d = addExercise(d, { exerciseId: "pullup", kind: "bodyweight_reps", previous: [], targetReps: 10 }, next);
    d = addExercise(d, { exerciseId: "plank", kind: "timed", previous: [] }, next);
    d = toggleSet(d, d.exercises[0].id, d.exercises[0].sets[0].id, NOW, 90).draft;
    expect(d.exercises[0].sets[0]).toMatchObject({ reps: "10", done: true });
    expect(toggleSet(d, d.exercises[1].id, d.exercises[1].sets[0].id, NOW, 90).error).toContain("time");
    d = updateSet(d, d.exercises[1].id, d.exercises[1].sets[0].id, { time: "1:30" });
    d = toggleSet(d, d.exercises[1].id, d.exercises[1].sets[0].id, NOW, 90).draft;
    expect(doneSets(d).find((s) => s.exerciseId === "plank")?.durationS).toBe(90);
  });
  it("ticking another set after a Finish that couldn't save means I'm still lifting", () => {
    let d: Draft = { ...benchDraft(), endedAt: "2026-11-30T17:30:00.000Z", pendingSave: true };
    const ex = d.exercises[0];
    d = toggleSet(d, ex.id, ex.sets[0].id, NOW, 90).draft;
    expect(d).toMatchObject({ endedAt: null, pendingSave: false });
  });
  it("ticking again un-ticks; progress counts done sets", () => {
    let d = benchDraft();
    const ex = d.exercises[0];
    d = toggleSet(d, ex.id, ex.sets[0].id, NOW, 90).draft;
    expect(progress(d)).toEqual({ done: 1, total: 2 });
    d = toggleSet(d, ex.id, ex.sets[0].id, NOW, 90).draft;
    expect(progress(d)).toEqual({ done: 0, total: 2 });
  });
  it("rest can be lengthened or shortened, but never below zero", () => {
    let d = toggleSet(benchDraft(), "id3", "id1", NOW, 90).draft;
    d = adjustRest(d, 15, NOW);
    expect(restLeft(d, Date.parse(NOW))).toBe(105);
    d = adjustRest(d, -500, NOW);
    expect(restLeft(d, Date.parse(NOW))).toBe(0);
  });
});

describe("saving", () => {
  it("keeps the end time from when I tapped Finish", () => {
    let d = benchDraft();
    d = toggleSet(d, d.exercises[0].id, d.exercises[0].sets[0].id, NOW, 90).draft;
    expect(toRows({ ...d, endedAt: "2026-11-30T17:45:00.000Z" }, "2026-11-30T21:00:00.000Z").workout.ended_at).toBe("2026-11-30T17:45:00.000Z");
  });
  it("saves only done sets, and leaves out exercises without any", () => {
    let d = addExercise(benchDraft(), { exerciseId: "row", kind: "weight_reps", previous: [] }, () => `r${Math.random()}`);
    const ex = d.exercises[0];
    d = toggleSet(d, ex.id, ex.sets[1].id, NOW, 90).draft;
    const rows = toRows({ ...d, name: " Push ", notes: "" }, "2026-11-30T18:00:00.000Z");
    expect(rows.workout).toMatchObject({ id: "w1", workout_date: "2026-11-30", ended_at: "2026-11-30T18:00:00.000Z", name: "Push", notes: null, kind: "full", status: "finished" });
    expect(rows.exercises).toHaveLength(1);
    expect(rows.sets).toEqual([{ id: ex.sets[1].id, workout_exercise_id: ex.id, sort_order: 0, weight_kg: 60, reps: 6, duration_s: null, distance_m: null, rpe: null, completed_at: NOW }]);
  });
  it("a saved workout comes back as an editable draft", () => {
    let d = benchDraft();
    const ex = d.exercises[0];
    d = toggleSet(d, ex.id, ex.sets[0].id, NOW, 90).draft;
    const rows = toRows(d, "2026-11-30T18:00:00.000Z");
    const back = fromRows(rows, new Map([["bench", "weight_reps"]]));
    expect(back.mode).toBe("edit");
    expect(back.exercises[0].sets[0]).toMatchObject({ weight: "60", reps: "8", done: true });
    expect(toRows(back, "2026-12-01T00:00:00.000Z").sets).toEqual(rows.sets);
    expect(toRows(back, "2026-12-01T00:00:00.000Z").workout.ended_at).toBe("2026-11-30T18:00:00.000Z");
  });
});
