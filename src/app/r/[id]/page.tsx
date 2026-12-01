import { redirect } from "next/navigation";
import { shareResultPath } from "@/lib/shareShortId";

export default async function ShortLinkRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(shareResultPath(id));
}
