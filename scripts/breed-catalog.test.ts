import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "../src/app/api/breeds/route";
import { bundledBreeds } from "../src/lib/breedCatalog";
import { filterCatalogByQuery } from "../src/lib/feedSearchUtils";
import koreanNames from "../prisma/breedKoByApiId.json";

test("bundled breeds preserve the seeded Korean and English search labels", () => {
  assert.deepEqual(
    bundledBreeds.map((breed) => breed.apiId).sort(),
    Object.keys(koreanNames).sort(),
  );
  for (const query of ["샴", "Siamese"]) {
    assert.equal(filterCatalogByQuery(bundledBreeds, query)[0]?.label, "샴 (Siamese)");
  }
});

test("the breed route uses bundled breeds when the provider is unavailable", async (t) => {
  const databaseUrl = process.env.DATABASE_URL;
  const apiKey = process.env.CAT_API_KEY;
  delete process.env.DATABASE_URL;
  t.after(() => {
    if (databaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = databaseUrl;
    if (apiKey === undefined) delete process.env.CAT_API_KEY;
    else process.env.CAT_API_KEY = apiKey;
  });

  delete process.env.CAT_API_KEY;
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 403 }));
  const withoutKey = await GET();
  assert.equal(fetchMock.mock.callCount(), 0);

  process.env.CAT_API_KEY = "test-key";
  const forbidden = await GET();
  assert.equal(fetchMock.mock.callCount(), 1);
  fetchMock.mock.mockImplementation(async () => { throw new Error("Network unavailable"); });
  const networkError = await GET();
  fetchMock.mock.mockImplementation(async () => Response.json([{ id: "siam" }]));
  const malformed = await GET();

  for (const response of [withoutKey, forbidden, networkError, malformed]) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { items: bundledBreeds });
  }
});
