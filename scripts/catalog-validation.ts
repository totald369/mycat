import { parseCsv } from "../src/lib/parseCsv";

const legacyDuplicateIds = new Set(["51", "GP251077023"]);
const feedTypes = new Set(["dry", "wet", "treat"]);
const decimal = /^\d+(?:\.\d+)?$/u;

function normalizeName(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function parseRows(csv: string) {
  const [header = [], ...rows] = parseCsv(csv.replace(/^\uFEFF/u, ""));
  const required = ["id", "brand", "name", "type", "kcal_per_100g", "serving_g"] as const;
  for (const column of required) {
    if (header.filter((value) => value === column).length !== 1) {
      throw new Error(`CSV requires exactly one ${column} column.`);
    }
  }
  return rows.map((cells, index) => {
    if (cells.length !== header.length) {
      throw new Error(`CSV record ${index + 2} has ${cells.length} fields, expected ${header.length}.`);
    }
    return Object.fromEntries(header.map((column, i) => [column, cells[i].trim()]));
  });
}

function positiveDecimal(value: string) {
  const numeric = Number(value);
  return decimal.test(value) && Number.isFinite(numeric) && numeric > 0;
}

function isSourceUrl(value: unknown) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function validateCatalog(
  csv: string,
  provenance: Record<string, unknown>,
  registeredIds: ReadonlySet<string>,
  previousCsv?: string,
): string[] {
  const rows = parseRows(csv);
  const previous = new Map(previousCsv === undefined ? [] :
    parseRows(previousCsv).map((row) => [row.id, row]));
  const seenIds = new Set<string>();
  const products = new Map<string, string>();
  const problems: string[] = [];

  for (const row of rows) {
    const { id, brand, name, type, kcal_per_100g: kcal, serving_g: serving } = row;
    if (!id || !brand || !name || !feedTypes.has(type)) {
      problems.push(`${id || "(missing ID)"}: requires ID, brand, name and dry/wet/treat type.`);
    }
    if (seenIds.has(id)) problems.push(`${id}: duplicate ID.`);
    seenIds.add(id);
    if (kcal && !positiveDecimal(kcal)) problems.push(`${id}: invalid kcal_per_100g.`);
    if (serving && !positiveDecimal(serving)) problems.push(`${id}: invalid serving_g.`);

    const key = JSON.stringify([normalizeName(brand), normalizeName(name), serving ? Number(serving) : null]);
    const duplicateId = products.get(key);
    const isKnownDuplicate = duplicateId && legacyDuplicateIds.has(id) &&
      legacyDuplicateIds.has(duplicateId) && brand === "오리젠" && normalizeName(name) === "캣키튼";
    if (duplicateId && !isKnownDuplicate) {
      problems.push(`${id}: possible duplicate product (${duplicateId}).`);
    }
    if (!duplicateId) products.set(key, id);

    const old = previous.get(id);
    const changed = previousCsv !== undefined &&
      (!old || ["brand", "name", "type", "kcal_per_100g", "serving_g", "ingredients", "nutrition_analysis"]
        .some((field) => row[field] !== old[field]));
    const source = Object.hasOwn(provenance, id) ? provenance[id] : undefined;
    if (source === undefined) {
      if (kcal && (!registeredIds.has(id) || changed)) {
        problems.push(`${id}: add the product source and original energy to prisma/cat_food_sources.json.`);
      }
      continue;
    }
    if (!source || typeof source !== "object") {
      problems.push(`${id}: invalid source record.`);
      continue;
    }
    const { url, type: sourceType, energy, unit, packageGrams } = source as Record<string, unknown>;
    if (!isSourceUrl(url) || sourceType !== type) {
      problems.push(`${id}: source requires a product HTTPS URL and matching product type.`);
    }
    if (typeof energy !== "number" || !Number.isFinite(energy) || energy <= 0) {
      problems.push(`${id}: source energy must be a positive number.`);
      continue;
    }
    let converted: number;
    switch (unit) {
      case "kcal/100g": converted = energy; break;
      case "kcal/kg": converted = energy / 10; break;
      case "kcal/package":
        if (typeof packageGrams !== "number" || !Number.isFinite(packageGrams) || packageGrams <= 0) {
          problems.push(`${id}: kcal/package requires the source package weight in grams.`);
          continue;
        }
        if (Number(serving) !== packageGrams) {
          problems.push(`${id}: serving_g differs from the source package weight.`);
        }
        converted = (energy / packageGrams) * 100;
        break;
      default:
        problems.push(`${id}: unknown source energy unit.`);
        continue;
    }
    const precision = Math.min(kcal.split(".")[1]?.length ?? 0, 2);
    if (!positiveDecimal(kcal) || Math.abs(Number(kcal) - converted) > 0.5 * 10 ** -precision + Number.EPSILON * converted) {
      problems.push(`${id}: kcal_per_100g is ${kcal || "blank"}, expected ${converted.toFixed(precision)}.`);
    }
  }
  for (const id of Object.keys(provenance)) {
    if (!seenIds.has(id)) problems.push(`${id}: source record has no CSV product.`);
  }
  return problems;
}
