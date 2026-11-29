import { describe, expect, it } from "vitest";
import { addDays, dayTitle, fromIsoDate, toIsoDate } from "./dates";

describe("local calendar days", () => {
  it("uses my local date, not UTC", () => {
    // 23:30 local time stays on the same calendar day.
    expect(toIsoDate(new Date(2026, 10, 29, 23, 30))).toBe("2026-11-29");
    expect(toIsoDate(new Date(2026, 0, 5, 0, 10))).toBe("2026-01-05");
  });
  it("round-trips", () => {
    expect(toIsoDate(fromIsoDate("2026-03-01"))).toBe("2026-03-01");
  });
  it("adds days across months and years", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("names nearby days", () => {
    expect(dayTitle("2026-11-29", "2026-11-29")).toBe("Today");
    expect(dayTitle("2026-11-28", "2026-11-29")).toBe("Yesterday");
    expect(dayTitle("2026-11-30", "2026-11-29")).toBe("Tomorrow");
    expect(dayTitle("2026-11-25", "2026-11-29")).toBe("Wed 25 Nov");
  });
});
