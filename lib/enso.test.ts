import { describe, expect, it } from "vitest";
import { brushProfile, ensoPath, wobble } from "./enso";

describe("brushProfile", () => {
  it("presses down at the start and is full width in the middle", () => {
    expect(brushProfile(0)).toBeCloseTo(0.72, 2);
    expect(brushProfile(0.3)).toBe(1);
  });
  it("thins out as the brush lifts", () => {
    expect(brushProfile(0.8)).toBeLessThan(brushProfile(0.65));
    expect(brushProfile(1)).toBeLessThan(0.15);
    expect(brushProfile(1)).toBeGreaterThan(0);
  });
});

describe("wobble", () => {
  it("stays within [-1, 1]", () => {
    for (let t = 0; t <= 1; t += 0.01) {
      const w = wobble(t, 3);
      expect(w).toBeGreaterThanOrEqual(-1);
      expect(w).toBeLessThanOrEqual(1);
    }
  });
});

describe("ensoPath", () => {
  it("is deterministic (same input → same stroke)", () => {
    expect(ensoPath({ size: 200, width: 20 }).d).toBe(ensoPath({ size: 200, width: 20 }).d);
  });
  it("changes shape with the seed", () => {
    expect(ensoPath({ size: 200, width: 20, seed: 1 }).d).not.toBe(ensoPath({ size: 200, width: 20, seed: 2 }).d);
  });
  it("stays inside its drawing area", () => {
    const { d } = ensoPath({ size: 200, width: 24 });
    const nums = d.match(/-?\d+\.\d+/g)!.map(Number);
    // Skip the arc's radius values; every coordinate must sit within the 200×200 box.
    for (const n of nums) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(200);
    }
  });
  it("is a closed shape with two dry-brush streaks", () => {
    const enso = ensoPath({ size: 100, width: 10 });
    expect(enso.d.startsWith("M ")).toBe(true);
    expect(enso.d.endsWith("Z")).toBe(true);
    expect(enso.streaks).toHaveLength(2);
    expect(enso.cx).toBe(50);
    expect(enso.r).toBeGreaterThan(30);
  });
});
