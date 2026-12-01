import assert from "node:assert/strict";
import test from "node:test";
import type { CatalogItem } from "../src/components/wireframe/CatalogSearchModal";
import { filterCatalogByQuery } from "../src/lib/feedSearchUtils";
import { filterCatalogByChip } from "../src/lib/feedFindFilters";
import { loadFeedCatalogFromCatFoodCsv } from "../src/lib/catFoodCsv";
import { buildFoodsFromWizardChips } from "../src/lib/wizardCalories";

const catalog: CatalogItem[] = [
  { id: "cherie", brand: "쉐리", label: "블랙라벨 닭고기와 당근 무스 80g", rawType: "wet" },
  { id: "other", brand: "다른 브랜드", label: "당근 무스 80g", rawType: "wet" },
  { id: "purina", brand: "퓨리나", label: "프로플랜 캣 성묘용 실내 고양이 1.5kg", rawType: "dry", feedCondition: "hairball" },
  { id: "doctor", brand: "닥터클라우더", label: "캣 하이 프리미엄 인도어 4kg", rawType: "dry", feedCondition: "hairball" },
  { id: "boreal", brand: "보레알", label: "캣 치킨&연어 캔 80g", rawType: "wet", lifeStage: "all_life_stage" },
];

const ids = (query: string) =>
  filterCatalogByQuery(catalog, query).map(({ id }) => id);

test("brand and product keywords match independently but all must be present", () => {
  assert.deepEqual(ids("쉐리 당근 무스"), ["cherie"]);
  assert.deepEqual(ids("당근 Chérie mousse"), ["cherie"]);
  assert.deepEqual(ids("쉐리 호박 무스"), []);
});

test("retail wording and bilingual aliases preserve brand and product constraints", () => {
  assert.deepEqual(ids("퓨리나 프로플랜 인도어 헤어볼 컨트롤"), ["purina"]);
  assert.deepEqual(ids("Dr. Clauder's indoor"), ["doctor"]);
  assert.deepEqual(ids("프로플랜 없는제품"), []);
});

test("structured filters work with spaced and joined search terms", () => {
  assert.deepEqual(ids("습식 쉐리 당근"), ["cherie"]);
  assert.deepEqual(ids("건식 쉐리"), []);
  assert.deepEqual(ids("습식전연령 보레알 치킨"), ["boreal"]);
  assert.deepEqual(ids("all life stage 보레알"), ["boreal"]);
});

test("registered treats are searchable and resolve to a separate calculator feeding type", () => {
  const items = loadFeedCatalogFromCatFoodCsv();
  const treats = filterCatalogByQuery(items, "이나바 간식");
  assert.deepEqual(treats.map(({ id }) => id), ["csv-INABA-IMC-221", "csv-INABA-IMC-222"]);
  for (const treat of treats) {
    assert.equal(treat.feedKind, "간식");
    assert.equal(treat.servingGrams, 35);
    assert.equal(typeof treat.kcalPer100g, "number");
    assert.ok(treat.kcalPer100g);
    assert.equal(Math.round(treat.kcalPer100g * 35 / 100), 17);
    assert.equal(filterCatalogByChip([treat], "간식").length, 1);
    assert.equal(filterCatalogByChip([treat], "습식").length, 0);
    assert.equal(filterCatalogByChip([treat], "건식").length, 0);
    assert.deepEqual(buildFoodsFromWizardChips([`${treat.label}/35g/1회`], items), {
      foods: [{ kcalPer100g: treat.kcalPer100g, amountG: 35, timesPerDay: 1, feedKind: "간식" }],
      unmatched: [],
    });
  }
});
