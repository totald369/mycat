import { NextRequest } from "next/server";
import { isAccountPrivacyNotice, type AccountPrivacyNotice } from "@/lib/privacy";
import type { SavedCat } from "@/lib/myCat";
import {
  accountConfig, accountRedirect, cookieOptions, createAccountSession,
  FLOW_COOKIE, FLOW_SECONDS, kakaoUser, myCatJson, newAccountToken, readAccountValue,
  SESSION_COOKIE, SESSION_SECONDS, saveAccountProfile, writeAccountValue,
} from "@/lib/myCatServer";

function currentPrivacy(raw: string | null): (AccountPrivacyNotice & { confirmedAt: string }) | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isAccountPrivacyNotice(value)) return null;
    const confirmedAt = (value as { confirmedAt?: unknown }).confirmedAt;
    if (typeof confirmedAt !== "string" || !Number.isFinite(Date.parse(confirmedAt))) return null;
    return { version: value.version, ageConfirmed: true, confirmedAt };
  } catch { return null; }
}

export async function GET(request: NextRequest) {
  let config: ReturnType<typeof accountConfig>;
  try { config = accountConfig(); } catch {
    return myCatJson({ error: "카카오 로그인을 잠시 사용할 수 없어요." }, 503);
  }
  const state = request.nextUrl.searchParams.get("state");
  const flowCookie = request.cookies.get(FLOW_COOKIE)?.value;
  if (!state || state !== flowCookie || !/^[A-Za-z0-9_-]{43}$/.test(state)) {
    return accountRedirect(config, "?status=login-failed");
  }
  let status = "?status=login-failed";
  let session: string | undefined;
  let confirmationState: string | undefined;
  let page: "/my-cat" | "/step1" = "/my-cat";
  try {
    const flow = await readAccountValue(config, "flow", state, true);
    const code = request.nextUrl.searchParams.get("code");
    const pending = flow ? JSON.parse(flow) as { kind?: string; profile: SavedCat | null; fromStep1?: boolean; privacy?: unknown } : null;
    if (pending?.fromStep1) page = "/step1";
    if (pending && (!pending.kind || pending.kind === "oauth") && code && !request.nextUrl.searchParams.has("error")) {
      const { profile } = pending;
      const authenticatedAt = Date.now();
      const user = await kakaoUser(config, code);
      const existing = currentPrivacy(await readAccountValue(config, "privacy", user));
      const privacy = existing ?? (isAccountPrivacyNotice(pending.privacy) ? pending.privacy : null);
      if (!privacy) {
        const nextState = newAccountToken();
        await writeAccountValue(config, "flow", nextState, JSON.stringify({
          kind: "privacy-confirmation", user, authenticatedAt, profile, fromStep1: pending.fromStep1,
        }), FLOW_SECONDS);
        confirmationState = nextState;
        page = "/my-cat";
        status = "?status=privacy-required";
      } else {
        const token = newAccountToken();
        await createAccountSession(config, token, user, authenticatedAt, privacy, existing?.confirmedAt);
        session = token;
        status = "";
        if (pending.fromStep1) {
          status = "?status=signed-in";
          if (await readAccountValue(config, "profile", user)) { page = "/my-cat"; status = ""; }
        }
        if (profile) {
          status = "?status=save-failed";
          await saveAccountProfile(config, token, user, profile);
          status = "?status=saved";
        }
      }
    } else if (flow && request.nextUrl.searchParams.get("error") === "access_denied") {
      status = "?status=cancelled";
    }
  } catch { // Keep the retry status selected before the failing operation.
  }
  const response = accountRedirect(config, status, page);
  response.cookies.set(FLOW_COOKIE, confirmationState ?? "", cookieOptions(config, confirmationState ? FLOW_SECONDS : 0));
  if (session) response.cookies.set(SESSION_COOKIE, session, cookieOptions(config, SESSION_SECONDS));
  return response;
}
