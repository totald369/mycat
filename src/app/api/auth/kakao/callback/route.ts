import { NextRequest } from "next/server";
import { isAccountPrivacyNotice } from "@/lib/privacy";
import type { SavedCat } from "@/lib/myCat";
import {
  accountConfig, accountRedirect, cookieOptions, createAccountSession, FLOW_COOKIE, kakaoUser, myCatJson,
  newAccountToken, readAccountValue, SESSION_COOKIE, SESSION_SECONDS, saveAccountProfile,
} from "@/lib/myCatServer";

export async function GET(request: NextRequest) {
  let config: ReturnType<typeof accountConfig>;
  try {
    config = accountConfig();
  } catch {
    return myCatJson({ error: "카카오 로그인을 잠시 사용할 수 없어요." }, 503);
  }
  const state = request.nextUrl.searchParams.get("state");
  const flowCookie = request.cookies.get(FLOW_COOKIE)?.value;
  if (!state || state !== flowCookie || !/^[A-Za-z0-9_-]{43}$/.test(state)) {
    return accountRedirect(config, "?status=login-failed");
  }

  let status = "?status=login-failed";
  let session: string | undefined;
  let page: "/my-cat" | "/step1" = "/my-cat";
  try {
    const flow = await readAccountValue(config, "flow", state, true);
    const code = request.nextUrl.searchParams.get("code");
    const pending = flow ? JSON.parse(flow) as { profile: SavedCat | null; fromStep1?: boolean; privacy?: unknown } : null;
    if (pending?.fromStep1) page = "/step1";
    if (pending && isAccountPrivacyNotice(pending.privacy) && code && !request.nextUrl.searchParams.has("error")) {
      const { profile } = pending;
      const authenticatedAt = Date.now();
      const user = await kakaoUser(config, code);
      const token = newAccountToken();
      await createAccountSession(config, token, user, authenticatedAt, pending.privacy);
      session = token;
      status = "";
      if (pending.fromStep1) {
        status = "?status=signed-in";
        if (await readAccountValue(config, "profile", user)) {
          page = "/my-cat";
          status = "";
        }
      }
      if (profile) {
        status = "?status=save-failed";
        await saveAccountProfile(config, token, user, profile);
        status = "?status=saved";
      }
    } else if (flow && request.nextUrl.searchParams.get("error") === "access_denied") {
      status = "?status=cancelled";
    }
  } catch {
    // Keep the retry status selected before the failing operation.
  }
  const response = accountRedirect(config, status, page);
  response.cookies.set(FLOW_COOKIE, "", cookieOptions(config, 0));
  if (session) response.cookies.set(SESSION_COOKIE, session, cookieOptions(config, SESSION_SECONDS));
  return response;
}
