import { NextRequest } from "next/server";
import { finishAccountLogin } from "@/lib/accountOAuth";

export function GET(request: NextRequest) {
  return finishAccountLogin(request, "google");
}
