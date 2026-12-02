import assert from "node:assert/strict";
import test from "node:test";
import { validateCatalog } from "./catalog-validation";

const csv = (...rows: string[]) =>
  ["id,brand,name,type,kcal_per_100g,serving_g", ...rows].join("\n");
const legacy = "old,브랜드,치킨 파우치,wet,81,80";
const treat = "new,이나바,테린,treat,48.57,35";
const url = "https://example.com/products/terrine";
const registered = new Set(["old"]);
const source = { url, type: "treat", energy: 17, unit: "kcal/package", packageGrams: 35 };

test("requires a source for new products and changed legacy data", () => {
  assert.deepEqual(validateCatalog(csv(legacy), {}, registered), []);
  assert.match(validateCatalog(csv(legacy, treat), {}, registered).join(), /new: add the product source/);
  assert.match(validateCatalog(csv(legacy.replace(",81,", ",82,")), {}, registered, csv(legacy)).join(), /old: add the product source/);
  assert.deepEqual(validateCatalog(csv(legacy, treat), { new: source }, registered), []);
});

test("checks kcal/kg and kcal/package conversions and detects mismatched types", () => {
  const bottle = "new,브랜드,인도어,dry,362.2,";
  assert.deepEqual(validateCatalog(csv(bottle), {
    new: { url, type: "dry", energy: 3622, unit: "kcal/kg" },
  }, registered), []);
  const invalid = validateCatalog(csv(treat.replace("48.57,35", "170,70")), {
    new: { ...source, type: "wet" },
  }, registered).join();
  assert.match(invalid, /matching product type/);
  assert.match(invalid, /source package weight/);
  assert.match(invalid, /expected 49/);
});

test("detects duplicate IDs and normalized product names but accepts different sizes", () => {
  const items = csv(
    legacy,
    "old,브랜드,다른 맛,wet,81,80",
    "same,브랜드,치킨-파우치,dry,81,80",
    "size,브랜드,치킨 파우치,wet,81,100",
  );
  const errors = validateCatalog(items, {}, new Set(["old", "same", "size"]));
  assert.deepEqual(errors, ["old: duplicate ID.", "same: possible duplicate product (old)."]);
});
