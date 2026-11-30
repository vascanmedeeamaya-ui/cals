import { describe, expect, it } from "vitest";
import { barLabel, bucketFor, formatTick, labelEvery, niceTicks, periodName, toBars } from "./chart";

describe("axis ticks", () => {
  it("picks round steps that cover the data", () => {
    expect(niceTicks(0, 10234, 3)).toEqual([0, 5000, 10000, 15000]);
    expect(niceTicks(71.3, 74.8, 4)).toEqual([71, 72, 73, 74, 75]);
    expect(niceTicks(0, 2140, 4)).toEqual([0, 1000, 2000, 3000]);
  });
  it("copes with a flat line", () => {
    const t = niceTicks(72, 72, 4);
    expect(t[0]).toBeLessThan(72);
    expect(t.at(-1)).toBeGreaterThan(72);
  });
  it("writes ticks in full under 10,000 and compact above", () => {
    expect(formatTick(2000)).toBe("2,000");
    expect(formatTick(10000)).toBe("10K");
    expect(formatTick(12500)).toBe("12.5K");
    expect(formatTick(72.5, 1)).toBe("72.5");
  });
});

describe("bars", () => {
  it("daily up to a month, then weekly, then monthly", () => {
    expect(bucketFor(7)).toBe("day");
    expect(bucketFor(31)).toBe("day");
    expect(bucketFor(91)).toBe("week");
    expect(bucketFor(365)).toBe("month");
  });
  it("averages a week over the days that have data, with their targets", () => {
    const bars = toBars(
      [
        { date: "2026-11-23", value: 1800, target: 2000 },
        { date: "2026-11-24", value: null, target: 2000 },
        { date: "2026-11-25", value: 2200, target: 2200 },
        { date: "2026-11-30", value: 500, target: 2000, partial: true },
      ],
      "week",
    );
    expect(bars).toEqual([
      { key: "2026-11-23", from: "2026-11-23", to: "2026-11-25", value: 2000, target: 2100, days: 2, partial: false },
      { key: "2026-11-30", from: "2026-11-30", to: "2026-11-30", value: 500, target: 2000, days: 1, partial: true },
    ]);
  });
  it("keeps empty days as gaps, not zeros", () => {
    const [bar] = toBars([{ date: "2026-11-29", value: null, target: 10000 }], "day");
    expect(bar.value).toBeNull();
    expect(bar.target).toBe(10000);
  });
  it("groups months by calendar month", () => {
    const bars = toBars(
      [
        { date: "2026-10-31", value: 10 },
        { date: "2026-11-01", value: 20 },
        { date: "2026-11-02", value: 40 },
      ],
      "month",
    );
    expect(bars.map((b) => [b.key, b.value])).toEqual([
      ["2026-10", 10],
      ["2026-11", 30],
    ]);
  });
  it("labels and names periods", () => {
    expect(barLabel({ key: "2026-11-30", from: "2026-11-30" }, "day", 7)).toBe("M");
    expect(barLabel({ key: "2026-11-30", from: "2026-11-30" }, "day", 30)).toBe("30");
    expect(barLabel({ key: "2026-11-23", from: "2026-11-23" }, "week", 91)).toBe("23 Nov");
    expect(barLabel({ key: "2026-11", from: "2026-11-01" }, "month", 365)).toBe("Nov");
    expect(periodName({ key: "2026-11-29", from: "2026-11-29" }, "day")).toBe("Sun 29 Nov");
    expect(periodName({ key: "2026-11-23", from: "2026-11-23" }, "week")).toBe("Week of 23 Nov");
    expect(periodName({ key: "2026-11", from: "2026-11-01" }, "month")).toBe("November 2026");
  });
  it("labels every nth bar, always including the last", () => {
    const show = labelEvery(30, 6);
    const shown = Array.from({ length: 30 }, (_, i) => i).filter(show);
    expect(shown.at(-1)).toBe(29);
    expect(shown.length).toBeLessThanOrEqual(6);
  });
});
