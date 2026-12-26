import { NextRequest } from "next/server";
import {
  accountConfig, cookieOptions, eraseAccount, FLOW_COOKIE, kakaoAdminConfig,
  myCatJson, SESSION_COOKIE, sessionUser, unlinkKakaoUser, validKakaoUser,
} from "@/lib/myCatServer";

export async function POST(request: NextRequest) {
  try {
    const config = accountConfig();
    if (request.headers.get("origin") !== config.origin) return myCatJson({}, 403);
    const user = await sessionUser(config, request);
    if (!user) return myCatJson({}, 401);
    if (validKakaoUser(user)) {
      const { adminKey } = kakaoAdminConfig();
      await unlinkKakaoUser(user, adminKey);
    }
    await eraseAccount(config, user);
    const response = myCatJson({ ok: true });
    response.cookies.set(SESSION_COOKIE, "", cookieOptions(config, 0));
    response.cookies.set(FLOW_COOKIE, "", cookieOptions(config, 0));
    return response;
  } catch {
    return myCatJson({ error: "회원 탈퇴를 완료하지 못했어요. 잠시 후 다시 시도해 주세요." }, 503);
  }
}
