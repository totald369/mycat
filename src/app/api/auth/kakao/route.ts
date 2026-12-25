import { NextRequest } from "next/server";
import { isAccountPrivacyNotice, PRIVACY_VERSION } from "@/lib/privacy";
import {
  accountConfig, buildSavedCat, callbackUri, cookieOptions, FLOW_COOKIE, FLOW_SECONDS,
  myCatJson, newAccountToken, readAccountValue, saveAccountProfile, SESSION_COOKIE, sessionUser, writeAccountValue,
} from "@/lib/myCatServer";

export async function POST(request: NextRequest) {
  try {
    const config = accountConfig();
    if (request.headers.get("origin") !== config.origin) return myCatJson({}, 403);

    const raw = await request.text();
    if (raw.length > 40_000) return myCatJson({}, 413);
    let input: { wizard?: unknown; entry?: unknown; privacy?: unknown } | null;
    try {
      input = JSON.parse(raw);
    } catch {
      return myCatJson({}, 400);
    }
    if (!input || typeof input !== "object" || Array.isArray(input)) return myCatJson({}, 400);

    const user = await sessionUser(config, request);
    if (!user && !isAccountPrivacyNotice(input.privacy)) {
      return myCatJson({ code: "privacy_notice_required", error: "카카오 가입 개인정보 안내를 확인해 주세요." }, 422);
    }
    const fromStep1 = input.entry === "step1" && input.wizard === undefined;
    const profile = input.wizard === undefined ? null : await buildSavedCat(input.wizard);
    if (input.wizard !== undefined && !profile) {
      return myCatJson({ error: "계산 정보를 확인하지 못했어요. 결과 화면에서 다시 계산해 주세요." }, 422);
    }

    if (user) {
      if (profile) await saveAccountProfile(config, request.cookies.get(SESSION_COOKIE)!.value, user, profile);
      if (fromStep1 && !await readAccountValue(config, "profile", user)) {
        return myCatJson({ url: "/step1?status=signed-in" });
      }
      return myCatJson({ url: profile ? "/my-cat?status=saved" : "/my-cat" });
    }

    const state = newAccountToken();
    await writeAccountValue(config, "flow", state, JSON.stringify({ profile, fromStep1, privacy: { version: PRIVACY_VERSION, ageConfirmed: true } }), FLOW_SECONDS);
    const authorize = new URL("https://kauth.kakao.com/oauth/authorize");
    authorize.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: callbackUri(config),
      response_type: "code",
      state,
    }).toString();
    const response = myCatJson({ url: authorize.toString() });
    response.cookies.set(FLOW_COOKIE, state, cookieOptions(config, FLOW_SECONDS));
    return response;
  } catch {
    return myCatJson({ error: "고양이 저장과 카카오 로그인을 잠시 사용할 수 없어요." }, 503);
  }
}
