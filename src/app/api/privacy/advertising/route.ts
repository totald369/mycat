import { isAdvertisingRegionAllowed } from "@/lib/privacy";

export function GET(request: Request) {
  const country = process.env.VERCEL === "1" ? request.headers.get("x-vercel-ip-country") : null;
  return Response.json({ allowed: isAdvertisingRegionAllowed(country) }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
