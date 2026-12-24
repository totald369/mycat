const REDIS_TIMEOUT_MS = 4000;

export type RedisConfig = { url: URL; token: string };

export function redisConfig(): RedisConfig | null {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  // The Vercel Marketplace integration injects this pair under the KV prefix.
  const useUpstashNames = Boolean(upstashUrl || upstashToken);
  const url = useUpstashNames ? upstashUrl : process.env.KV_REST_API_URL?.trim();
  const token = useUpstashNames ? upstashToken : process.env.KV_REST_API_TOKEN?.trim();
  if (!url && !token) return null;
  if (!url || !token) throw new Error("Incomplete Redis storage configuration");
  const endpoint = new URL(url);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password ||
      endpoint.search || endpoint.hash) {
    throw new Error("Invalid Redis storage endpoint");
  }
  return { url: endpoint, token };
}

export async function redisCommand(
  config: RedisConfig,
  command: string[],
  timeoutMs = REDIS_TIMEOUT_MS,
): Promise<string | number | null> {
  const res = await fetch(config.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error("Redis storage request failed");
  const data = (await res.json()) as { result?: unknown; error?: unknown } | null;
  if (data?.error || (data?.result !== null && typeof data?.result !== "string" && typeof data?.result !== "number")) {
    throw new Error("Invalid Redis storage response");
  }
  return data.result;
}
