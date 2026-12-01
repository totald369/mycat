import { normalizeShareResultPayload } from "@/lib/shareResultPayload";
import { saveShareResult } from "@/lib/shareResultStore";
import { legacySharePayload, shareLinkOrigin } from "@/lib/urlShortener";

const MAX_BODY_LENGTH = 8192;
const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number) {
  return Response.json({ success: false, error }, { status, headers: NO_STORE });
}

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length")) > MAX_BODY_LENGTH) {
    return errorResponse("request body is too large", 413);
  }

  const origin = shareLinkOrigin(req.url);
  let payload: string | null;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_LENGTH) {
      return errorResponse("request body is too large", 413);
    }
    const body = JSON.parse(raw) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return errorResponse("invalid JSON body", 400);
    }

    const url = body.originalUrl ?? body.url ?? body.pathname ?? body.originalPath;
    const legacy = typeof url === "string" ? legacySharePayload(url, origin) : null;
    if (url != null && !legacy) {
      return errorResponse("only meowdiet result URLs are allowed", 400);
    }

    payload =
      typeof body.encoded === "string" ? normalizeShareResultPayload(body.encoded) : legacy;
    if (!payload || (body.encoded != null && typeof body.encoded !== "string") ||
        (legacy && payload !== legacy)) {
      return errorResponse("invalid result payload", 400);
    }
  } catch {
    return errorResponse("invalid JSON body", 400);
  }

  try {
    const { id, created } = await saveShareResult(payload);
    return Response.json(
      { success: true, id, shortUrl: new URL(`/r/${id}`, origin).toString() },
      { status: created ? 201 : 200, headers: NO_STORE },
    );
  } catch {
    console.error("[share] persistent storage did not confirm a write");
    return errorResponse("share storage unavailable", 503);
  }
}
