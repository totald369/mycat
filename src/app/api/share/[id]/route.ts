import { normalizeShareResultPayload } from "@/lib/shareResultPayload";
import { readShareResult } from "@/lib/shareResultStore";
import { isShareShortId } from "@/lib/shareShortId";
import { readLegacyFileShare } from "@/lib/urlShortenerStore";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isShareShortId(id)) {
    return Response.json({ error: "invalid id" }, { status: 400, headers: NO_STORE });
  }

  try {
    const encoded = (await readLegacyFileShare(id)) ?? (await readShareResult(id));
    const payload = encoded && normalizeShareResultPayload(encoded);
    if (payload) return Response.json({ encoded: payload }, { headers: NO_STORE });
    return Response.json({ error: "not found" }, { status: 404, headers: NO_STORE });
  } catch {
    return Response.json(
      { error: "share storage unavailable" },
      { status: 503, headers: NO_STORE },
    );
  }
}
