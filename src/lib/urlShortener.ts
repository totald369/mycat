import { SITE_URL } from "@/lib/seo";
import { normalizeShareResultPayload } from "@/lib/shareResultPayload";

function isLocalShareHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

export function shareLinkOrigin(requestUrl: string): string {
  if (process.env.NODE_ENV === "production") return SITE_URL;
  const request = new URL(requestUrl);
  return isLocalShareHost(request.hostname) ? request.origin : SITE_URL;
}

/** Read old links as result data; their original address is never a redirect target. */
export function legacySharePayload(url: string, base?: string): string | null {
  try {
    const parsed = new URL(url, base);
    const isHttp = parsed.protocol === "http:" || parsed.protocol === "https:";
    const isPublicSite =
      isHttp &&
      !parsed.port &&
      (parsed.hostname === "meowdiet.com" || parsed.hostname === "www.meowdiet.com");
    const isLocal =
      process.env.NODE_ENV !== "production" &&
      isLocalShareHost(parsed.hostname) &&
      isHttp;
    if ((!isPublicSite && !isLocal) || parsed.username || parsed.password) return null;
    if (parsed.pathname !== "/result" && parsed.pathname !== "/result/") return null;
    const encoded = parsed.searchParams.get("s");
    return encoded ? normalizeShareResultPayload(encoded) : null;
  } catch {
    return null;
  }
}
