import { createHmac, randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { isShareShortId } from "@/lib/shareShortId";

const STORED_ID_RE = /^s2_[A-Za-z0-9_-]{16}$/;
const ATTEMPTS = 5;
const REDIS_TIMEOUT_MS = 4000;

type RedisConfig = { url: URL; token: string };
type SavedShare = { id: string; created: boolean };

function redisConfig(): RedisConfig | null {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  // The Vercel Marketplace integration injects this pair under the KV prefix.
  const useUpstashNames = Boolean(upstashUrl || upstashToken);
  const url = useUpstashNames ? upstashUrl : process.env.KV_REST_API_URL?.trim();
  const token = useUpstashNames ? upstashToken : process.env.KV_REST_API_TOKEN?.trim();
  if (!url && !token) return null;
  if (!url || !token) throw new Error("Incomplete share storage configuration");
  const endpoint = new URL(url);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password ||
      endpoint.search || endpoint.hash) {
    throw new Error("Invalid share storage endpoint");
  }
  return { url: endpoint, token };
}

function canWriteLocalDb(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1";
}

async function redisCommand(
  config: RedisConfig,
  command: string[],
): Promise<string | null> {
  const res = await fetch(config.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error("Share storage request failed");
  const data = (await res.json()) as { result?: unknown; error?: unknown } | null;
  if (data?.error || (data?.result !== null && typeof data?.result !== "string")) {
    throw new Error("Invalid share storage response");
  }
  return data.result;
}

function key(id: string): string {
  return `mycat:share:result:${id}`;
}

async function writeRedisShare(config: RedisConfig, encoded: string): Promise<SavedShare> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    // A private, repeatable ID makes retries safe without exposing a public hash.
    const suffix = createHmac("sha256", config.token)
      .update(`mycat:share:id:v2:${attempt}:${encoded}`)
      .digest("base64url")
      .slice(0, 16);
    const id = `s2_${suffix}`;
    const result = await redisCommand(config, ["SET", key(id), encoded, "NX"]);
    if (result === "OK") return { id, created: true };
    if (result !== null) throw new Error("Share storage did not confirm the write");
    if (await redisCommand(config, ["GET", key(id)]) === encoded) {
      return { id, created: false };
    }
  }
  throw new Error("Could not allocate a share ID");
}

export async function saveShareResult(encoded: string): Promise<SavedShare> {
  const config = redisConfig();
  if (config) return writeRedisShare(config, encoded);
  if (!canWriteLocalDb()) throw new Error("Persistent share storage is unavailable");

  const existing = await prisma.sharedResult.findFirst({
    where: { payload: encoded },
    select: { shortId: true },
  });
  if (existing && isShareShortId(existing.shortId)) {
    return { id: existing.shortId, created: false };
  }

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const id = `s2_${randomBytes(12).toString("base64url")}`;
    try {
      await prisma.sharedResult.create({ data: { shortId: id, payload: encoded } });
      return { id, created: true };
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002") throw error;
    }
  }
  throw new Error("Could not allocate a share ID");
}

export async function readShareResult(id: string): Promise<string | null> {
  if (STORED_ID_RE.test(id)) {
    const config = redisConfig();
    if (config) return redisCommand(config, ["GET", key(id)]);
    if (!canWriteLocalDb()) throw new Error("Persistent share storage is unavailable");
  }

  const row = await prisma.sharedResult.findUnique({
    where: { shortId: id },
    select: { payload: true },
  });
  return row?.payload ?? null;
}
