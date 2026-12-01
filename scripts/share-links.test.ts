import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { decodeShareResultPayload } from "@/lib/shareResultPayload";
import { shareResultPath } from "@/lib/shareShortId";

const site = "https://meowdiet.com";
const payload = Buffer.from(JSON.stringify({
  v: 2,
  status: "balanced",
  recommendedCalories: 240,
  totalCalories: 240,
  foodCalories: 240,
  dryFoodCalories: 200,
  wetFoodCalories: 40,
  snackCalories: 0,
  diffPercent: 0,
})).toString("base64url");
const older = Buffer.from(JSON.stringify({
  v: 1,
  status: "balanced",
  recommendedCalories: 240,
  totalCalories: 240,
  foodCalories: 240,
  snackCalories: 0,
  diffPercent: 0,
})).toString("base64url");
const redisEndpoint = "https://test-share-store.example/";
const originalEnv = { ...process.env };
const originalCwd = process.cwd();

let create: typeof import("@/app/api/share/route").POST;
let shorten: typeof import("@/app/api/short-url/route").POST;
let read: typeof import("@/app/api/share/[id]/route").GET;
let prisma: typeof import("@/lib/prisma").prisma;

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "mycat-share-test-"));
  process.chdir(dir);
  process.env.DATABASE_URL = `file:${join(dir, "shares.db")}`;
  ({ prisma } = await import("@/lib/prisma"));
  await prisma.$executeRaw`
    CREATE TABLE "SharedResult" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "shortId" TEXT NOT NULL UNIQUE,
      "payload" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `;
  await prisma.sharedResult.create({ data: { shortId: "Legacy88", payload: older } });

  mkdirSync("data");
  writeFileSync("data/url-shortener.json", JSON.stringify({
    byId: {
      Older6: `https://meowdiet.com/result?s=${older}`,
      Other6: "https://example.com/",
    },
  }));
  ({ POST: create } = await import("@/app/api/share/route"));
  ({ POST: shorten } = await import("@/app/api/short-url/route"));
  ({ GET: read } = await import("@/app/api/share/[id]/route"));
  Object.assign(process.env, { NODE_ENV: "production" });
});

after(async () => {
  await prisma?.$disconnect();
  process.chdir(originalCwd);
  process.env = originalEnv;
});

function post(body: unknown, url = site) {
  return new Request(`${url}/api/share`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", "x-forwarded-host": "example.com" },
  });
}

function readId(id: string) {
  return read(new Request(`${site}/api/share/${id}`), { params: Promise.resolve({ id }) });
}

function configureRedis() {
  process.env.UPSTASH_REDIS_REST_URL = redisEndpoint;
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
}

test("uses the paired credentials injected by the Vercel Marketplace integration", async (t) => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.KV_REST_API_URL = redisEndpoint;
  process.env.KV_REST_API_TOKEN = "marketplace-token";
  try {
    const fetchMock = t.mock.method(globalThis, "fetch", async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      assert.equal(String(input), redisEndpoint);
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer marketplace-token");
      return Response.json({ result: "OK" });
    });
    assert.equal((await create(post({ encoded: payload }))).status, 201);
    assert.equal(fetchMock.mock.callCount(), 1);

    // A partial explicitly configured pair must not use the Marketplace token.
    process.env.UPSTASH_REDIS_REST_URL = "https://other-store.example/";
    t.mock.method(console, "error", () => {});
    assert.equal((await create(post({ encoded: payload }))).status, 503);
    assert.equal(fetchMock.mock.callCount(), 1);
  } finally {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
  }
});

test("neither creation endpoint accepts external destinations or arbitrary site pages", async (t) => {
  configureRedis();
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("must not contact storage");
  });
  for (const handler of [create, shorten]) {
    assert.equal((await handler(post({ url: "https://example.com/" }))).status, 400);
    assert.equal((await handler(post({ encoded: payload, url: "https://example.com/" }))).status, 400);
    assert.equal((await handler(post({ url: site + "/feeding-guide" }))).status, 400);
    assert.equal((await handler(post({ encoded: "x".repeat(8200) }))).status, 413);
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("a stored result can be read and the same share is reused on retries", async (t) => {
  configureRedis();
  const values = new Map<string, string>();
  const fetchMock = t.mock.method(globalThis, "fetch", async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    assert.equal(String(input), redisEndpoint);
    assert.equal(init?.redirect, "error");
    assert.equal(init?.cache, "no-store");
    const [command, key, value, option] = JSON.parse(String(init?.body)) as string[];
    if (command === "GET") return Response.json({ result: values.get(key) ?? null });
    assert.equal(command, "SET");
    assert.equal(option, "NX");
    if (values.has(key)) return Response.json({ result: null });
    values.set(key, value);
    return Response.json({ result: "OK" });
  });
  const created = await create(post({ encoded: payload }, "https://example.com"));
  assert.equal(created.status, 201);
  const first = await created.json();
  assert.match(first.id, /^s2_[A-Za-z0-9_-]{16}$/);
  assert.equal(first.shortUrl, `${site}/r/${first.id}`);
  assert.equal(values.size, 1);

  const reused = await shorten(post({ url: `${site}/result?s=${payload}` }));
  assert.equal(reused.status, 200);
  assert.equal((await reused.json()).id, first.id);
  assert.equal(values.size, 1);

  // Read by ID even after the REST token used at issuance has been rotated.
  process.env.UPSTASH_REDIS_REST_TOKEN = "rotated-test-token";
  const opened = await readId(first.id);
  assert.equal(opened.status, 200);
  assert.equal(opened.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(
    decodeShareResultPayload((await opened.json()).encoded),
    decodeShareResultPayload(payload),
  );
  assert.equal(fetchMock.mock.callCount(), 4);
});

test("failed or unconfigured persistent storage never returns a newly issued link", async (t) => {
  configureRedis();
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const failed = await create(post({ encoded: payload }));
  assert.equal(failed.status, 503);
  assert.equal((await failed.json()).shortUrl, undefined);
  assert.equal((await readId("s2_abcdefghijklmnop")).status, 503);
  assert.equal(await prisma.sharedResult.count(), 1);

  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const unconfigured = await create(post({ encoded: payload }));
  assert.equal(unconfigured.status, 503);
  assert.equal((await unconfigured.json()).success, false);
  assert.equal(await prisma.sharedResult.count(), 1);
});

test("legacy database and file result links still resolve without arbitrary redirects", async () => {
  for (const id of ["Legacy88", "Older6"]) {
    const result = await readId(id);
    assert.equal(result.status, 200);
    assert.deepEqual(decodeShareResultPayload((await result.json()).encoded), decodeShareResultPayload(older));
  }
  assert.equal((await readId("Other6")).status, 404);
  assert.equal(shareResultPath("Older6"), "/result?sid=Older6");
  assert.equal(shareResultPath("Other6"), "/result?sid=Other6");
  assert.equal(shareResultPath("https://example.com/"), "/result?sid=");
});

test("local development issues links only after SQLite stores the result", async () => {
  Object.assign(process.env, { NODE_ENV: "development", VERCEL: "" });
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    const created = await create(post({ encoded: payload }, "http://localhost:3000"));
    assert.equal(created.status, 201);
    const { id, shortUrl } = await created.json();
    assert.equal(shortUrl, `http://localhost:3000/r/${id}`);
    assert.equal((await prisma.sharedResult.findUnique({ where: { shortId: id } }))?.payload, payload);
    assert.equal((await readId(id)).status, 200);
    assert.equal((await create(post({ encoded: payload }))).status, 200);
  } finally {
    Object.assign(process.env, { NODE_ENV: "production" });
  }
});
