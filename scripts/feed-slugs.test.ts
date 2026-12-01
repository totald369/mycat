import assert from "node:assert/strict";
import { test } from "node:test";

import registry from "@/data/feedSlugRegistry.json";
import { loadFeedDetailItemsFromCatFoodCsv } from "@/lib/catFoodCsv";
import { getAllFeedDetails, resolveFeedRouteParam } from "@/lib/feedDetail";
import {
  assignUniqueFeedSlugs,
  FEED_SLUG_ALIASES,
  type WithSlugInput,
} from "@/lib/feedSlug";

const newFeed: WithSlugInput = {
  apiId: "NEW-RC",
  brand: "로얄캐닌",
  name: "가나다테스트",
  rawType: "dry",
};

test("a new product that sorts ahead of existing Royal Canin products keeps their URLs", () => {
  const previous = getAllFeedDetails();
  const raw = loadFeedDetailItemsFromCatFoodCsv();
  const [added, ...existing] = assignUniqueFeedSlugs([newFeed, ...raw], {
    allowNew: true,
  });

  assert.equal(resolveFeedRouteParam("royal-canin")?.feed.apiId, "80");
  assert.equal(resolveFeedRouteParam("royal-canin-dry")?.feed.apiId, "81");
  assert.deepEqual(
    existing.map(({ apiId, slug }) => [apiId, slug]),
    previous.map(({ apiId, slug }) => [apiId, slug]),
  );
  assert.ok(!existing.some(({ slug }) => slug === added.slug));
});

test("a registered URL survives a rename, type change, removal, and relisting", () => {
  const [first] = assignUniqueFeedSlugs([newFeed], { allowNew: true });
  const nextRegistry = { ...registry, [first.apiId]: first.slug };
  const rival = { ...newFeed, apiId: "A-RC" };
  const [whileAbsent] = assignUniqueFeedSlugs([rival], {
    allowNew: true,
    registry: nextRegistry,
  });
  assert.notEqual(whileAbsent.slug, first.slug);

  const renamed = { ...newFeed, name: "새 상품명", rawType: "wet" };
  const [relisted, other] = assignUniqueFeedSlugs([renamed, rival], {
    allowNew: true,
    registry: nextRegistry,
  });
  assert.equal(relisted.slug, first.slug);
  assert.notEqual(other.slug, first.slug);
});

test("legacy redirect paths stay reserved and still lead to their registered products", () => {
  const conflicting = { ...newFeed, brand: "purina", name: "indoor" };
  const [added] = assignUniqueFeedSlugs([conflicting], { allowNew: true });
  assert.notEqual(added.slug, "purina-indoor");
  for (const [from, to] of Object.entries(FEED_SLUG_ALIASES)) {
    const resolved = resolveFeedRouteParam(from);
    assert.equal(resolved?.canonicalSlug, to);
    assert.equal(resolved?.isLegacyRedirect, true);
  }
  assert.throws(
    () => assignUniqueFeedSlugs([{ ...newFeed, apiId: "1" }], { allowNew: true }),
    /conflicts with a legacy redirect/,
  );
});

test("the build rejects missing registrations and conflicting catalog IDs or slugs", () => {
  assert.throws(() => assignUniqueFeedSlugs([newFeed]), /Unregistered feed IDs: NEW-RC/);
  assert.throws(
    () => assignUniqueFeedSlugs([newFeed, newFeed], { allowNew: true }),
    /Duplicate feed ID/,
  );
  assert.throws(
    () => assignUniqueFeedSlugs([], { registry: { ...registry, duplicate: "royal-canin" } }),
    /Duplicate registered feed slug/,
  );
});
