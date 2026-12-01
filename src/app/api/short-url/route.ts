import { POST as createResultShare } from "@/app/api/share/route";

/** Old callers may still shorten a meowdiet result through this endpoint. */
export async function POST(req: Request) {
  return createResultShare(req);
}
