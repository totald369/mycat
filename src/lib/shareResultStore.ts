import { createHmac, randomBytes } from "node:crypto";

import { redisCommand, redisConfig, type RedisConfig } from "@/lib/redisRest";
import { prisma } from "@/lib/prisma";
import { isShareShortId } from "@/lib/shareShortId";

const STORED_ID_RE = /^s2_[A-Za-z0-9_-]{16}$/;
const ATTEMPTS = 5;
type SavedShare = { id: string; created: boolean };

function canWriteLocalDb(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1";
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
    if (config) {
      const result = await redisCommand(config, ["GET", key(id)]);
      if (typeof result === "number") throw new Error("Invalid share storage response");
      return result;
    }
    if (!canWriteLocalDb()) throw new Error("Persistent share storage is unavailable");
  }

  const row = await prisma.sharedResult.findUnique({
    where: { shortId: id },
    select: { payload: true },
  });
  return row?.payload ?? null;
}
