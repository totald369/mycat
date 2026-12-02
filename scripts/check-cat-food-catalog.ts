import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import sources from "../prisma/cat_food_sources.json";
import registry from "../src/data/feedSlugRegistry.json";
import { validateCatalog } from "./catalog-validation";

const path = "prisma/cat_food.csv";
const base = process.argv.find((arg) => arg.startsWith("--base="))?.slice("--base=".length);
const previousCsv = base
  ? execFileSync("git", ["show", "--no-ext-diff", `${base}:${path}`], { encoding: "utf8" })
  : undefined;
const errors = validateCatalog(
  readFileSync(path, "utf8"),
  sources,
  new Set(Object.keys(registry)),
  previousCsv,
);

if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Catalog validation passed (${Object.keys(sources).length} products with source records).`);
}
