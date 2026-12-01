import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { legacySharePayload } from "@/lib/urlShortener";

const DATA_FILE = join(process.cwd(), "data", "url-shortener.json");

/** The old file can be read for previously issued result links. New links never write here. */
export async function readLegacyFileShare(id: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{6}$/.test(id)) return null;
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const { byId } = JSON.parse(raw) as { byId?: Record<string, unknown> };
    if (!byId || !Object.prototype.hasOwnProperty.call(byId, id)) return null;
    const url = byId[id];
    return typeof url === "string" ? legacySharePayload(url) : null;
  } catch {
    return null;
  }
}
