import assert from "node:assert/strict";
import test from "node:test";
import type { CatalogItem } from "../src/components/wireframe/CatalogSearchModal";
import { filterCatalogByQuery } from "../src/lib/feedSearchUtils";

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
