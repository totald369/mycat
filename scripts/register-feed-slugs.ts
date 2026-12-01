import { existsSync, writeFileSync } from "node:fs";

import registry from "@/data/feedSlugRegistry.json";
import { loadFeedDetailItemsFromCatFoodCsv } from "@/lib/catFoodCsv";
import { assignUniqueFeedSlugs } from "@/lib/feedSlug";

const registryPath = "src/data/feedSlugRegistry.json";
const check = process.argv.includes("--check");

if (!existsSync("prisma/cat_food.csv")) {
  throw new Error("prisma/cat_food.csv was not found.");
}
const feeds = loadFeedDetailItemsFromCatFoodCsv();
if (feeds.length === 0) {
  throw new Error("No publishable feeds found in prisma/cat_food.csv.");
}

const resolved = assignUniqueFeedSlugs(feeds, { allowNew: !check });
const next = new Map(Object.entries(registry));
const additions = resolved
  .filter((item) => !next.has(item.apiId))
  .sort((a, b) => (a.apiId < b.apiId ? -1 : 1));

if (additions.length > 0) {
  for (const { apiId, slug } of additions) {
    next.set(apiId, slug);
    console.log(`${apiId} → /foods/${slug}`);
  }
  writeFileSync(registryPath, `${JSON.stringify(Object.fromEntries(next), null, 2)}\n`);
} else {
  console.log(`All ${resolved.length} publishable feeds have registered URLs.`);
}
