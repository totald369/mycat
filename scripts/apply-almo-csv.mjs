/**
 * almo-scraped.json → prisma/cat_food.csv 알모네이처 보강
 * Usage: node scripts/apply-almo-csv.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CSV_PATH = join(process.cwd(), "prisma", "cat_food.csv");
const scraped = JSON.parse(
  readFileSync(join(process.cwd(), "scripts", "almo-scraped.json"), "utf8"),
);
const byId = Object.fromEntries(scraped.map((p) => [p.id, p]));

/** 국내 공식 카탈로그로 관리하는 레시피는 해외 수집 결과로 덮어쓰지 않는다. */
const KR_CATALOG_IDS = new Set(["122", "123"]);
const SKIP_KCAL = new Set(["50"]);

function csvEscape(s) {
  const v = String(s ?? "");
  if (/[",\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

function parseCsvLine(line) {
  const cells = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") {
      cells.push(cur);
      cur = "";
    } else cur += c;
  }
  cells.push(cur);
  return cells;
}

const raw = readFileSync(CSV_PATH, "utf8");
const lines = raw.split(/\r?\n/);
const header = lines[0];
const cols = header.split(",");
const idI = cols.indexOf("id");
const brandI = cols.indexOf("brand");
const typeI = cols.indexOf("type");
const kcalI = cols.indexOf("kcal_per_100g");
const ingI = cols.indexOf("ingredients");
const nutI = cols.indexOf("nutrition_analysis");

let updated = 0;
const out = [header];

for (let i = 1; i < lines.length; i++) {
  const line = lines[i];
  if (!line.trim()) continue;
  const cells = parseCsvLine(line);
  const id = cells[idI];
  const p = KR_CATALOG_IDS.has(id) ? undefined : byId[id];
  if (p && cells[brandI] === "알모네이처") {
    if (p.ingredients) {
      cells[ingI] = p.ingredients;
      updated++;
    }
    if (p.nutrition) {
      let nutrition = p.nutrition;
      if (SKIP_KCAL.has(cells[idI])) {
        nutrition = nutrition.replace(/,?\s*ME \d+ kcal\/kg/, "");
      }
      cells[nutI] = nutrition;
    }
    const skipKcal =
      SKIP_KCAL.has(cells[idI]) ||
      (cells[typeI] === "wet" && p.kcalPer100g != null && p.kcalPer100g > 200);
    if (
      !skipKcal &&
      p.kcalPer100g != null &&
      Number.isFinite(p.kcalPer100g)
    ) {
      cells[kcalI] = String(p.kcalPer100g);
    }
  }
  out.push(cells.map(csvEscape).join(","));
}

writeFileSync(CSV_PATH, out.join("\n") + "\n");
console.log(`Updated ${updated} Almo Nature rows in ${CSV_PATH}`);
