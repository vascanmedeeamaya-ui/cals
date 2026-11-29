import { describe, expect, it } from "vitest";
import coke from "@/tests/fixtures/off-product-coke.json";
import notFound from "@/tests/fixtures/off-product-notfound.json";
import nutella from "@/tests/fixtures/off-product-nutella.json";
import oreoSearch from "@/tests/fixtures/off-search-oreo.json";
import {
  barcodeCandidates,
  cleanBrand,
  detectBasis,
  normalizeOffProduct,
  normalizeOffProductResponse,
  normalizeOffSearch,
  offNutrients,
} from "./off";

describe("normalizeOffProductResponse (real Open Food Facts responses)", () => {
  it("reads Nutella", () => {
    const food = normalizeOffProductResponse(nutella)!;
    expect(food).toMatchObject({
      source: "off",
      externalId: "3017624010701",
      barcode: "3017624010701",
      name: "Nutella",
      brand: "Ferrero",
      basis: "g",
    });
    expect(food.per100).toMatchObject({ kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, sugar: 56.3, satfat: 10.6 });
    expect(food.per100.sodiumMg).toBeCloseTo(43);
    expect(food.imageUrl).toMatch(/^https:\/\/images\.openfoodfacts\.org/);
  });

  it("knows Coca-Cola is a drink (per 100 ml) with a 330 ml serving", () => {
    const food = normalizeOffProductResponse(coke)!;
    expect(food.basis).toBe("ml");
    expect(food.per100.kcal).toBe(44);
    expect(food.servingG).toBe(330);
    expect(food.servingLabel).toContain("330 ml");
  });

  it("returns null when the product doesn't exist", () => {
    expect(normalizeOffProductResponse(notFound)).toBeNull();
    expect(normalizeOffProductResponse(null)).toBeNull();
  });
});

describe("offNutrients", () => {
  it("computes kcal from kJ when kcal is missing", () => {
    const n = offNutrients({ nutriments: { "energy-kj_100g": 1955, proteins_100g: 5.1 } })!;
    expect(n.kcal).toBeCloseTo(467.3, 1);
  });
  it("computes kcal from macros when no energy is listed", () => {
    expect(offNutrients({ nutriments: { proteins_100g: 10, carbohydrates_100g: 20, fat_100g: 5 } })!.kcal).toBe(165);
  });
  it("converts per-serving values when per-100 values are missing", () => {
    const n = offNutrients({ serving_quantity: 50, nutriments: { "energy-kcal_serving": 100, proteins_serving: 5 } })!;
    expect(n.kcal).toBe(200);
    expect(n.protein).toBe(10);
  });
  it("uses salt when sodium is missing (salt × 400 = sodium mg)", () => {
    expect(offNutrients({ nutriments: { "energy-kcal_100g": 50, salt_100g: 1 } })!.sodiumMg).toBe(400);
  });
  it("accepts numbers written as text", () => {
    expect(offNutrients({ nutriments: { "energy-kcal_100g": "120,5" } })!.kcal).toBe(120.5);
  });
  it("rejects products with no nutrition at all, or impossible values", () => {
    expect(offNutrients({ nutriments: {} })).toBeNull();
    expect(offNutrients({ nutriments: { "energy-kcal_100g": 2228 } })).toBeNull();
  });
});

describe("cleanBrand", () => {
  it("strips the language prefix and tidies case", () => {
    expect(cleanBrand(["xx:Chobani"])).toBe("Chobani");
    expect(cleanBrand(["xx:mondelez", "xx:oreo"])).toBe("Mondelez");
    expect(cleanBrand("oreo")).toBe("Oreo");
    expect(cleanBrand("COCA-COLA SERVICES SA/NV, Coca-Cola")).toBe("COCA-COLA SERVICES SA/NV");
    expect(cleanBrand(null)).toBeNull();
    expect(cleanBrand("")).toBeNull();
  });
});

describe("detectBasis", () => {
  it("detects drinks from the quantity text", () => {
    expect(detectBasis({ quantity: "1,5 L" })).toBe("ml");
    expect(detectBasis({ quantity: "33cl" })).toBe("ml");
    expect(detectBasis({ quantity: "500 g" })).toBe("g");
    expect(detectBasis({})).toBe("g");
  });
});

describe("normalizeOffSearch (real search response)", () => {
  const results = normalizeOffSearch(oreoSearch, "oreo");
  it("keeps products whose nutrition isn't in the search index, marked for lookup", () => {
    const partial = results.filter((r) => r.needsLookup);
    expect(partial.length).toBeGreaterThan(0);
    for (const r of partial) expect(r.barcode).toBeTruthy();
    for (const r of results.filter((x) => !x.needsLookup)) expect(r.per100.kcal).toBeGreaterThan(0);
  });
  it("puts names containing the search words first, complete ones before partial ones", () => {
    expect(results[0].name.toLowerCase()).toContain("oreo");
    expect(results[0].needsLookup).toBeFalsy();
    const firstPartial = results.findIndex((r) => r.needsLookup);
    const lastCompleteMatch = results.map((r) => !r.needsLookup && r.name.toLowerCase().includes("oreo")).lastIndexOf(true);
    expect(lastCompleteMatch).toBeLessThan(firstPartial);
  });
  it("never repeats a product", () => {
    const codes = results.map((r) => r.externalId);
    expect(new Set(codes).size).toBe(codes.length);
  });
  it("handles an empty response", () => {
    expect(normalizeOffSearch(null, "x")).toEqual([]);
    expect(normalizeOffSearch({ hits: [] }, "x")).toEqual([]);
  });
});

describe("normalizeOffProduct", () => {
  it("names unnamed products instead of dropping them", () => {
    expect(normalizeOffProduct({ code: "123", nutriments: { "energy-kcal_100g": 10 } })!.name).toBe("Unnamed product");
  });
});

describe("barcodeCandidates", () => {
  it("accepts EAN-13, EAN-8 and tries UPC-A with a leading zero", () => {
    expect(barcodeCandidates("3017624010701")).toEqual(["3017624010701"]);
    expect(barcodeCandidates("96385074")).toEqual(["96385074"]);
    expect(barcodeCandidates("066721005694")).toEqual(["066721005694", "0066721005694"]);
  });
  it("ignores spaces and rejects wrong lengths", () => {
    expect(barcodeCandidates(" 3017 6240 10701 ")).toEqual(["3017624010701"]);
    expect(barcodeCandidates("12345")).toEqual([]);
  });
});
