import { NextRequest } from "next/server";
import {
  accountConfig, eraseAccount, kakaoAdminConfig, myCatJson, validKakaoUser, validKakaoWebhook,
} from "@/lib/myCatServer";

const reasons = new Set([
  "ACCOUNT_DELETE", "FORCED_ACCOUNT_DELETE", "UNLINK_FROM_ADMIN",
  "UNLINK_FROM_APPS", "INCOMPLETE_SIGN_UP",
]);

async function handleUnlink(request: NextRequest) {
  try {
    const { adminKey, appId } = kakaoAdminConfig();
    if (!validKakaoWebhook(request.headers.get("authorization"), adminKey)) {
      return myCatJson({}, 401);
    }
    const params = request.method === "POST"
      ? new URLSearchParams(await request.text())
      : request.nextUrl.searchParams;
    const user = params.get("user_id");
    if (params.get("app_id") !== appId || !validKakaoUser(user) || !reasons.has(params.get("referrer_type") ?? "")) {
      return myCatJson({}, 400);
    }
    await eraseAccount(accountConfig(), user, 2400);
    return myCatJson({ ok: true });
  } catch {
    // Acknowledge only confirmed deletion so a storage outage is observable.
    return myCatJson({}, 503);
  }
}

export const GET = handleUnlink;
export const POST = handleUnlink;
