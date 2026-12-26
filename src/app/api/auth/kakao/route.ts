import { NextRequest } from "next/server";
import { isAccountPrivacyNotice } from "@/lib/privacy";
import type { SavedCat } from "@/lib/myCat";
import {
  accountConfig, buildSavedCat, callbackUri, cookieOptions, createAccountSession,
  FLOW_COOKIE, FLOW_SECONDS, myCatJson, newAccountToken, readAccountValue,
  saveAccountProfile, SESSION_COOKIE, SESSION_SECONDS, sessionUser, validKakaoUser,
  writeAccountValue,
} from "@/lib/myCatServer";

export async function POST(request: NextRequest) {
  try {
    const config = accountConfig();
    if (request.headers.get("origin") !== config.origin) return myCatJson({}, 403);
    const raw = await request.text();
    if (raw.length > 40_000) return myCatJson({}, 413);
    let input: { wizard?: unknown; entry?: unknown; privacy?: unknown; completePrivacy?: unknown } | null;
    try { input = JSON.parse(raw); } catch { return myCatJson({}, 400); }
    if (!input || typeof input !== "object" || Array.isArray(input)) return myCatJson({}, 400);

    const privacy = isAccountPrivacyNotice(input.privacy) ? input.privacy : null;
    if (input.privacy !== undefined && !privacy) {
      return myCatJson({ code: "privacy_notice_required", error: "카카오 가입 개인정보 안내를 확인해 주세요." }, 422);
    }

    if (input.completePrivacy === true) {
      if (!privacy) return myCatJson({ code: "privacy_notice_required", error: "개인정보 안내를 확인해 주세요." }, 422);
      const state = request.cookies.get(FLOW_COOKIE)?.value;
      if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state)) {
        return myCatJson({ error: "로그인 확인 시간이 만료됐어요. 다시 로그인해 주세요." }, 401);
      }
      const stored = await readAccountValue(config, "flow", state, true);
      const pending = stored ? JSON.parse(stored) as { kind?: string; user?: string; authenticatedAt?: number; profile?: SavedCat | null; fromStep1?: boolean } : null;
      if (!pending || pending.kind !== "privacy-confirmation" || !validKakaoUser(pending.user ?? null) ||
          typeof pending.authenticatedAt !== "number" || !Number.isFinite(pending.authenticatedAt) ||
          pending.authenticatedAt > Date.now() || Date.now() - pending.authenticatedAt > FLOW_SECONDS * 1000) {
        const response = myCatJson({ error: "로그인 확인 시간이 만료됐어요. 다시 로그인해 주세요." }, 401);
        response.cookies.set(FLOW_COOKIE, "", cookieOptions(config, 0));
        return response;
      }
      const user = pending.user!;
      const token = newAccountToken();
      await createAccountSession(config, token, user, pending.authenticatedAt, privacy);
      let url = "/my-cat";
      if (pending.profile) {
        try {
          await saveAccountProfile(config, token, user, pending.profile);
          url = "/my-cat?status=saved";
        } catch { url = "/my-cat?status=save-failed"; }
      } else if (pending.fromStep1 && !await readAccountValue(config, "profile", user)) {
        url = "/step1?status=signed-in";
      }
      const response = myCatJson({ url });
      response.cookies.set(FLOW_COOKIE, "", cookieOptions(config, 0));
      response.cookies.set(SESSION_COOKIE, token, cookieOptions(config, SESSION_SECONDS));
      return response;
    }

    const user = await sessionUser(config, request);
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
    await writeAccountValue(config, "flow", state, JSON.stringify({ kind: "oauth", profile, fromStep1, privacy }), FLOW_SECONDS);
    const authorize = new URL("https://kauth.kakao.com/oauth/authorize");
    authorize.search = new URLSearchParams({
      client_id: config.clientId, redirect_uri: callbackUri(config), response_type: "code", state,
    }).toString();
    const response = myCatJson({ url: authorize.toString() });
    response.cookies.set(FLOW_COOKIE, state, cookieOptions(config, FLOW_SECONDS));
    return response;
  } catch {
    return myCatJson({ error: "고양이 저장과 카카오 로그인을 잠시 사용할 수 없어요." }, 503);
  }
}
