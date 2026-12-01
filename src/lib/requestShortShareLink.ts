import { isShareShortId } from "@/lib/shareShortId";

const ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 8000;

export async function requestShortShareLink(
  encoded: string,
  origin: string,
): Promise<string | null> {
  for (let i = 0; i < ATTEMPTS; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ encoded }),
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { success?: boolean; id?: unknown };
        if (data?.success === true && isShareShortId(data.id)) {
          return new URL(`/r/${data.id}`, origin).toString();
        }
        return null;
      }
      if (res.status >= 400 && res.status < 500) return null;
    } catch {
      /* 일시적인 네트워크 오류나 제한 시간 초과 시 재시도 */
    } finally {
      clearTimeout(timer);
    }
    if (i < ATTEMPTS - 1) {
      await new Promise((r) => setTimeout(r, 280 * (i + 1)));
    }
  }
  return null;
}
