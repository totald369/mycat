import { NextRequest } from "next/server";
import { startAccountLogin } from "@/lib/accountOAuth";

export function POST(request: NextRequest) {
  return startAccountLogin(request, "google");
}
