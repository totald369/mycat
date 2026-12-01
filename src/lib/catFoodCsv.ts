import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import catFoodCatalog from "@/generated/catFoodCatalog.json";

const CAT_FOOD_CSV = catFoodCatalog.csv;

/** `/api/feeds` 한 행과 동일한 형태 */
export type FeedCatalogItem = {
  id: string;
  /** SEO URL slug — `/foods/{slug}` */
  slug: string;
  apiId: string;
  brand: string;
  name: string;
  displayLabel: string;
  label: string;
  kcalPer100g: number;
  feedKind: string;
  servingGrams: number | null;
  servingGuideGrams: number | null;
  servingGuideWeightKg: number | null;
  category?: string | null;
  feedCondition?: string | null;
};

/** CSV 원본 + 상세 페이지용 필드 */
export type FeedDetailItem = FeedCatalogItem & {
  rawType: string;
  lifeStage: string | null;
  /** 사용한 원료의 명칭 (로얄캐닌 등 공식 표기) */
  ingredients?: string | null;
  /** 등록성분량·영양성분 요약 */
  nutritionAnalysis?: string | null;
};

function resolveCsvPath(): string {
  const inPrisma = join(process.cwd(), "prisma", "cat_food.csv");
  const inRoot = join(process.cwd(), "cat_food.csv");
  if (existsSync(inPrisma)) return inPrisma;
  if (existsSync(inRoot)) return inRoot;
  return inPrisma;
}

function loadCsvText(): string | null {
  if (CAT_FOOD_CSV?.trim()) return CAT_FOOD_CSV;

  const csvPath = resolveCsvPath();
  if (!existsSync(csvPath)) return null;
  return readFileSync(csvPath, "utf-8");
}

/** RFC4180 수준: 쌍따옴표·쉼표 이스케이프 (seedCatFoodCsv.ts 와 동일) */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(cur);
      cur = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      cur = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
    } else {
      cur += c;
    }
  }
  row.push(cur);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, "_");
}

function normalizeFeedKind(type: string): string {
  const t = type.trim().toLowerCase();
  if (t === "dry" || t === "건식") return "건식";
  if (t === "wet" || t === "습식") return "습식";
  if (t === "treat" || t === "간식") return "간식";
  const trimmed = type.trim();
  return trimmed || "기타";
}

function buildDisplayLabel(kind: string, brand: string, name: string): string {
  const mid = [brand, name]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const core = `${kind}/${mid || "이름 없음"}`;
  return core.length > 400 ? `${core.slice(0, 397)}…` : core;
}

/** CSV 파싱 결과 — slug는 `feedDetail.getAllFeedDetails()`에서 부여 */
export type FeedDetailRow = Omit<FeedDetailItem, "slug">;

/**
 * @deprecated `getAllFeedDetails()` 또는 `getFeedCatalogItems()` 사용
 */
export function loadFeedCatalogFromCatFoodCsv(): FeedDetailRow[] {
  return loadFeedDetailItemsFromCatFoodCsv();
}

/** 상세 페이지 — life_stage·raw type 포함 (slug 미부여) */
export function loadFeedDetailItemsFromCatFoodCsv(): FeedDetailRow[] {
  const raw = loadCsvText();
  if (!raw) {
    return [];
  }

  let rows = parseCsv(raw.replace(/^\uFEFF/, ""));
  while (
    rows.length > 0 &&
    normalizeHeader(rows[0][0] ?? "") !== "id"
  ) {
    rows = rows.slice(1);
  }
  if (rows.length < 2) {
    return [];
  }

  const headerCells = rows[0].map(normalizeHeader);
  const idx = (name: string) => headerCells.indexOf(name);

  const idI = idx("id");
  const brandI = idx("brand");
  const nameI = idx("name");
  const typeI = idx("type");
  const kcalI = idx("kcal_per_100g");
  if (idI < 0 || brandI < 0 || nameI < 0 || typeI < 0 || kcalI < 0) {
    return [];
  }

  const servingCol = (["serving_g", "can_grams"] as const)
    .map((k) => headerCells.indexOf(k))
    .find((i) => i >= 0) ?? -1;

  const guideDailyCol = headerCells.indexOf("guide_daily_g");
  const guideWeightCol = headerCells.indexOf("guide_weight_kg");

  const categoryI = idx("category");
  const conditionI = idx("condition");
  const lifeStageI = idx("life_stage");
  const ingredientsI = idx("ingredients");
  const nutritionAnalysisI = idx("nutrition_analysis");

  const out: FeedDetailRow[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    if (cells.every((c) => !c.trim())) continue;

    const apiId = (cells[idI] ?? "").trim();
    if (!apiId) continue;

    const brand = (cells[brandI] ?? "").trim();
    const name = (cells[nameI] ?? "").trim();
    if (!name) continue;

    const feedKind = normalizeFeedKind(cells[typeI] ?? "");
    const rawType = (cells[typeI] ?? "").trim().toLowerCase();
    const kcalRaw = (cells[kcalI] ?? "").trim();
    const kcalParsed = kcalRaw === "" ? NaN : Number.parseFloat(kcalRaw);
    const kcalPer100g = Number.isFinite(kcalParsed) ? kcalParsed : NaN;
    if (!Number.isFinite(kcalPer100g)) continue;

    let servingGrams: number | null = null;
    if (feedKind === "습식" || feedKind === "간식") {
      if (servingCol >= 0) {
        const sgRaw = (cells[servingCol] ?? "").trim();
        if (sgRaw !== "") {
          const sg = Number.parseFloat(sgRaw);
          servingGrams = Number.isFinite(sg) ? sg : null;
        }
      }
      if (servingGrams == null && feedKind === "습식") {
        servingGrams = 85;
      }
    }

    let servingGuideGrams: number | null = null;
    let servingGuideWeightKg: number | null = null;
    if (feedKind === "건식") {
      if (guideDailyCol >= 0) {
        const raw = (cells[guideDailyCol] ?? "").trim();
        if (raw !== "") {
          const parsed = Number.parseFloat(raw);
          servingGuideGrams = Number.isFinite(parsed) ? parsed : null;
        }
      }
      if (guideWeightCol >= 0) {
        const raw = (cells[guideWeightCol] ?? "").trim();
        if (raw !== "") {
          const parsed = Number.parseFloat(raw);
          servingGuideWeightKg = Number.isFinite(parsed) ? parsed : null;
        }
      }
    }

    const displayLabel = buildDisplayLabel(feedKind, brand, name);

    const category =
      categoryI >= 0 ? (cells[categoryI] ?? "").trim() || null : null;
    const feedCondition =
      conditionI >= 0 ? (cells[conditionI] ?? "").trim() || null : null;
    const lifeStage =
      lifeStageI >= 0 ? (cells[lifeStageI] ?? "").trim() || null : null;
    const ingredients =
      ingredientsI >= 0 ? (cells[ingredientsI] ?? "").trim() || null : null;
    const nutritionAnalysis =
      nutritionAnalysisI >= 0
        ? (cells[nutritionAnalysisI] ?? "").trim() || null
        : null;

    out.push({
      id: `csv-${apiId}`,
      apiId,
      brand,
      name,
      displayLabel,
      label: displayLabel,
      kcalPer100g,
      feedKind,
      servingGrams,
      servingGuideGrams,
      servingGuideWeightKg,
      category,
      feedCondition,
      rawType,
      lifeStage,
      ingredients,
      nutritionAnalysis,
    });
  }

  out.sort((a, b) => a.displayLabel.localeCompare(b.displayLabel, "ko"));
  return out;
}
