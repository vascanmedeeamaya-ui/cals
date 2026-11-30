import { describe, expect, it } from "vitest";
import { parseSteps, parseWeight, readDate, readNumber, tokenFromHeader } from "./ingest";

const TOKEN = "kar_" + "a".repeat(43);

describe("token header", () => {
  it("reads a Bearer token, and forgives a missing 'Bearer' or stray spaces", () => {
    expect(tokenFromHeader(`Bearer ${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromHeader(`bearer   ${TOKEN}\n`)).toBe(TOKEN);
    expect(tokenFromHeader(TOKEN)).toBe(TOKEN);
  });
  it("rejects nothing, short or odd tokens", () => {
    expect(tokenFromHeader(null)).toBeNull();
    expect(tokenFromHeader("Bearer abc")).toBeNull();
    expect(tokenFromHeader(`Bearer ${TOKEN} extra`)).toBeNull();
  });
});

describe("numbers from Shortcuts", () => {
  it("takes JSON numbers as they are", () => {
    expect(readNumber(8421, "count")).toBe(8421);
    expect(readNumber(Number.NaN, "count")).toBeNull();
  });
  it("reads text with decimal points or commas", () => {
    expect(readNumber("8421.0", "count")).toBe(8421);
    expect(readNumber("8421,57", "count")).toBe(8421.57);
    expect(readNumber("72,4", "decimal")).toBe(72.4);
    expect(readNumber("72.45", "decimal")).toBe(72.45);
  });
  it("treats groups of three as thousands for step counts", () => {
    expect(readNumber("8,421", "count")).toBe(8421);
    expect(readNumber("8.421", "count")).toBe(8421);
    expect(readNumber("8 421", "count")).toBe(8421);
    expect(readNumber("1.234.567", "count")).toBe(1234567);
    expect(readNumber("8.421,5", "count")).toBe(8421.5);
    expect(readNumber("8,421.5", "count")).toBe(8421.5);
  });
  it("rejects anything else", () => {
    for (const v of ["", "abc", "-5", "1,2,3", null, true, {}]) expect(readNumber(v, "decimal")).toBeNull();
  });
});

describe("dates from Shortcuts", () => {
  it("accepts YYYY-MM-DD and ISO 8601 date-times (keeping the local date)", () => {
    expect(readDate("2026-11-30")).toEqual({ ok: true, date: "2026-11-30" });
    expect(readDate("2026-11-30T23:30:00+01:00")).toEqual({ ok: true, date: "2026-11-30" });
  });
  it("treats a missing date as today", () => {
    expect(readDate(undefined)).toEqual({ ok: true, date: null });
    expect(readDate("")).toEqual({ ok: true, date: null });
  });
  it("rejects other formats and impossible dates", () => {
    expect(readDate("30 Nov 2026 at 23:30").ok).toBe(false);
    expect(readDate("2026-02-30").ok).toBe(false);
    expect(readDate(20261130).ok).toBe(false);
  });
});

describe("steps body", () => {
  it("one day without a date (= today)", () => {
    expect(parseSteps({ steps: 8421.6 })).toEqual({ ok: true, items: [{ date: null, steps: 8422 }] });
  });
  it("a list, or {days: [...]}, for backfilling", () => {
    const list = [
      { date: "2026-11-29", steps: "10,234" },
      { date: "2026-11-30", steps: 512 },
    ];
    const want = { ok: true, items: [{ date: "2026-11-29", steps: 10234 }, { date: "2026-11-30", steps: 512 }] };
    expect(parseSteps(list)).toEqual(want);
    expect(parseSteps({ days: list })).toEqual(want);
  });
  it("keeps the last value when a day appears twice", () => {
    expect(parseSteps([{ date: "2026-11-30", steps: 1 }, { date: "2026-11-30", steps: 2 }])).toEqual({ ok: true, items: [{ date: "2026-11-30", steps: 2 }] });
  });
  it("explains what's wrong", () => {
    expect(parseSteps(null)).toMatchObject({ ok: false });
    expect(parseSteps([])).toMatchObject({ ok: false });
    expect(parseSteps({ steps: -1 })).toMatchObject({ ok: false, error: expect.stringContaining("Steps must be") });
    expect(parseSteps({ steps: 300000 })).toMatchObject({ ok: false });
    expect(parseSteps({ date: "yesterday", steps: 1 })).toMatchObject({ ok: false, error: expect.stringContaining("ISO 8601") });
    expect(parseSteps(Array.from({ length: 63 }, () => ({ steps: 1 })))).toMatchObject({ ok: false, error: expect.stringContaining("62") });
    expect(parseSteps([5])).toMatchObject({ ok: false });
  });
});

describe("weight body", () => {
  it("accepts kg, weight or value, with decimal commas", () => {
    expect(parseWeight({ kg: 72.456 })).toEqual({ ok: true, items: [{ date: null, kg: 72.46 }] });
    expect(parseWeight({ weight: "72,4", date: "2026-11-30" })).toEqual({ ok: true, items: [{ date: "2026-11-30", kg: 72.4 }] });
  });
  it("rejects weights that can't be kilograms", () => {
    expect(parseWeight({ kg: 900 })).toMatchObject({ ok: false, error: expect.stringContaining("kilograms") });
    expect(parseWeight({ kg: 5 })).toMatchObject({ ok: false });
  });
});
