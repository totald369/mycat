#!/usr/bin/env npx tsx
/** 명시적으로 요청한 경우에만 DB의 SEO 콘텐츠를 배포용 JSON으로 내보낸다. */
import { syncCacheFromDb } from "../src/lib/feedSeoBoostService";

async function main() {
  await syncCacheFromDb({ protectExistingContents: true });
  console.log("feedSeoBoost.json synced from DB");
}

main().catch((e) => {
  console.error("SEO boost sync failed:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
