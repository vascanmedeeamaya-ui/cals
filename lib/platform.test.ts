import { describe, expect, it } from "vitest";
import { isIOSDevice, isStandaloneMode, shouldShowInstallHint } from "./platform";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const MAC_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36";

describe("isIOSDevice", () => {
  it("detects iPhone", () => {
    expect(isIOSDevice({ userAgent: IPHONE_UA })).toBe(true);
  });
  it("detects iPad pretending to be a Mac (touch points)", () => {
    expect(isIOSDevice({ userAgent: MAC_UA, platform: "MacIntel", maxTouchPoints: 5 })).toBe(true);
  });
  it("does not flag a real Mac", () => {
    expect(isIOSDevice({ userAgent: MAC_UA, platform: "MacIntel", maxTouchPoints: 0 })).toBe(false);
  });
  it("does not flag Android", () => {
    expect(isIOSDevice({ userAgent: ANDROID_UA })).toBe(false);
  });
});

describe("isStandaloneMode", () => {
  it("is true when iOS navigator.standalone is true", () => {
    expect(isStandaloneMode({ userAgent: IPHONE_UA, standalone: true }, false)).toBe(true);
  });
  it("is true when display-mode media query matches", () => {
    expect(isStandaloneMode({ userAgent: IPHONE_UA }, true)).toBe(true);
  });
  it("is false in a normal browser tab", () => {
    expect(isStandaloneMode({ userAgent: IPHONE_UA, standalone: false }, false)).toBe(false);
  });
});

describe("shouldShowInstallHint", () => {
  it("shows in iPhone Safari before installing", () => {
    expect(shouldShowInstallHint({ userAgent: IPHONE_UA, standalone: false }, false)).toBe(true);
  });
  it("hides once installed", () => {
    expect(shouldShowInstallHint({ userAgent: IPHONE_UA, standalone: true }, false)).toBe(false);
  });
  it("hides on Android and desktop", () => {
    expect(shouldShowInstallHint({ userAgent: ANDROID_UA }, false)).toBe(false);
    expect(shouldShowInstallHint({ userAgent: MAC_UA, platform: "MacIntel", maxTouchPoints: 0 }, false)).toBe(false);
  });
});
