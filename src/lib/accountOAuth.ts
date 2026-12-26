import { NextRequest } from "next/server";
import { accountProvider, accountProviderName, type AccountProvider } from "@/lib/accountProvider";
import { googleAuthorizeUrl, googleUser } from "@/lib/googleOAuth";
import { isAccountPrivacyNotice, type AccountPrivacyNotice } from "@/lib/privacy";
import type { SavedCat } from "@/lib/myCat";
import {
  accountConfig, accountRedirect, buildSavedCat, callbackUri, cookieOptions, createAccountSession,
  FLOW_COOKIE, FLOW_SECONDS, kakaoCredentials, kakaoUser, myCatJson, newAccountToken, readAccountValue,
  saveAccountProfile, SESSION_COOKIE, SESSION_SECONDS, sessionUser, validAccountUser, writeAccountValue,
} from "@/lib/myCatServer";

const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
type Config = ReturnType<typeof accountConfig>;
type OAuthFlow = { kind?: string; provider?: AccountProvider; profile: SavedCat | null; fromStep1?: boolean; privacy?: unknown; verifier?: string; nonce?: string };
type ConfirmationFlow = { kind?: string; user?: string; authenticatedAt?: number; profile?: SavedCat | null; fromStep1?: boolean };

function currentPrivacy(raw: string | null, provider: AccountProvider): (AccountPrivacyNotice & { confirmedAt: string }) | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isAccountPrivacyNotice(value, provider)) return null;
    const confirmedAt = (value as { confirmedAt?: unknown }).confirmedAt;
    return typeof confirmedAt === "string" && Number.isFinite(Date.parse(confirmedAt)) ? { ...value, confirmedAt } : null;
  } catch { return null; }
}

async function destination(config: Config, token: string, user: string, profile?: SavedCat | null, fromStep1?: boolean) {
  if (profile) {
    try {
      await saveAccountProfile(config, token, user, profile);
      return "/my-cat?status=saved";
    } catch { return "/my-cat?status=save-failed"; }
  }
  if (fromStep1 && !await readAccountValue(config, "profile", user)) return "/step1?status=signed-in";
  return "/my-cat";
}

export async function startAccountLogin(request: NextRequest, provider: AccountProvider) {
  try {
    const config = accountConfig();
    if (request.headers.get("origin") !== config.origin) return myCatJson({}, 403);
    const raw = await request.text();
    if (raw.length > 40_000) return myCatJson({}, 413);
    let input: { wizard?: unknown; entry?: unknown; privacy?: unknown; completePrivacy?: unknown } | null;
    try { input = JSON.parse(raw); } catch { return myCatJson({}, 400); }
    if (!input || typeof input !== "object" || Array.isArray(input)) return myCatJson({}, 400);
    const privacy = isAccountPrivacyNotice(input.privacy, provider) ? input.privacy : null;
    if (input.privacy !== undefined && !privacy) return myCatJson({ code: "privacy_notice_required", error: "가입 개인정보 안내를 확인해 주세요." }, 422);

    if (input.completePrivacy === true) {
      if (!privacy) return myCatJson({ code: "privacy_notice_required", error: "개인정보 안내를 확인해 주세요." }, 422);
      const state = request.cookies.get(FLOW_COOKIE)?.value;
      const expired = () => {
        const response = myCatJson({ error: "로그인 확인 시간이 만료됐어요. 다시 로그인해 주세요." }, 401);
        response.cookies.set(FLOW_COOKIE, "", cookieOptions(config, 0));
        return response;
      };
      if (!state || !tokenPattern.test(state)) return expired();
      const stored = await readAccountValue(config, "flow", state, true);
      const pending = stored ? JSON.parse(stored) as ConfirmationFlow : null;
      const user = pending?.user ?? null;
      if (!pending || pending.kind !== "privacy-confirmation" || !validAccountUser(user) || accountProvider(user) !== provider ||
          typeof pending.authenticatedAt !== "number" || !Number.isFinite(pending.authenticatedAt) ||
          pending.authenticatedAt > Date.now() || Date.now() - pending.authenticatedAt > FLOW_SECONDS * 1000) return expired();
      const token = newAccountToken();
      const existing = currentPrivacy(await readAccountValue(config, "privacy", user), provider);
      await createAccountSession(config, token, user, pending.authenticatedAt, existing ?? privacy, existing?.confirmedAt);
      const response = myCatJson({ url: await destination(config, token, user, pending.profile, pending.fromStep1) });
      response.cookies.set(FLOW_COOKIE, "", cookieOptions(config, 0));
      response.cookies.set(SESSION_COOKIE, token, cookieOptions(config, SESSION_SECONDS));
      return response;
    }

    const user = await sessionUser(config, request);
    const fromStep1 = input.entry === "step1" && input.wizard === undefined;
    const profile = input.wizard === undefined ? null : await buildSavedCat(input.wizard);
    if (input.wizard !== undefined && !profile) return myCatJson({ error: "계산 정보를 확인하지 못했어요. 결과 화면에서 다시 계산해 주세요." }, 422);
    if (user) return myCatJson({ url: await destination(config, request.cookies.get(SESSION_COOKIE)!.value, user, profile, fromStep1) });

    const state = newAccountToken();
    const flow: OAuthFlow = { kind: "oauth", provider, profile, fromStep1, privacy };
    let authorize: URL;
    if (provider === "google") {
      flow.verifier = newAccountToken();
      flow.nonce = newAccountToken();
      authorize = googleAuthorizeUrl(config, state, flow.verifier, flow.nonce);
    } else {
      authorize = new URL("https://kauth.kakao.com/oauth/authorize");
      authorize.search = new URLSearchParams({ client_id: kakaoCredentials().clientId, redirect_uri: callbackUri(config), response_type: "code", state }).toString();
    }
    await writeAccountValue(config, "flow", state, JSON.stringify(flow), FLOW_SECONDS);
    const response = myCatJson({ url: authorize.toString() });
    response.cookies.set(FLOW_COOKIE, state, cookieOptions(config, FLOW_SECONDS));
    return response;
  } catch {
    return myCatJson({ error: `고양이 저장과 ${accountProviderName(provider)} 로그인을 잠시 사용할 수 없어요.` }, 503);
  }
}

export async function finishAccountLogin(request: NextRequest, provider: AccountProvider) {
  let config: Config;
  try { config = accountConfig(); } catch { return myCatJson({ error: "로그인을 잠시 사용할 수 없어요." }, 503); }
  const state = request.nextUrl.searchParams.get("state");
  if (!state || state !== request.cookies.get(FLOW_COOKIE)?.value || !tokenPattern.test(state)) return accountRedirect(config, "?status=login-failed");

  let url = "/my-cat?status=login-failed";
  let session: string | undefined;
  let confirmationState: string | undefined;
  try {
    const stored = await readAccountValue(config, "flow", state, true);
    const pending = stored ? JSON.parse(stored) as OAuthFlow : null;
    const code = request.nextUrl.searchParams.get("code");
    const error = request.nextUrl.searchParams.get("error");
    if (pending?.fromStep1) url = "/step1?status=login-failed";
    // Existing Kakao flows predate the provider field.
    if (pending && (!pending.kind || pending.kind === "oauth") && (pending.provider ?? "kakao") === provider) {
      if (code && !error) {
        const authenticatedAt = Date.now();
        const user = provider === "google"
          ? await googleUser(config, code, pending.verifier ?? "", pending.nonce ?? "")
          : await kakaoUser(config, code);
        const existing = currentPrivacy(await readAccountValue(config, "privacy", user), provider);
        const privacy = existing ?? (isAccountPrivacyNotice(pending.privacy, provider) ? pending.privacy : null);
        if (!privacy) {
          confirmationState = newAccountToken();
          await writeAccountValue(config, "flow", confirmationState, JSON.stringify({ kind: "privacy-confirmation", user, authenticatedAt, profile: pending.profile, fromStep1: pending.fromStep1 }), FLOW_SECONDS);
          url = `/my-cat?status=privacy-required&provider=${provider}`;
        } else {
          const token = newAccountToken();
          await createAccountSession(config, token, user, authenticatedAt, privacy, existing?.confirmedAt);
          session = token;
          url = await destination(config, token, user, pending.profile, pending.fromStep1);
        }
      } else if (error === "access_denied") {
        url = `${pending.fromStep1 ? "/step1" : "/my-cat"}?status=cancelled`;
      }
    }
  } catch { /* Keep the retry destination selected before the failing operation. */ }
  const [page, query] = url.split("?") as ["/my-cat" | "/step1", string?];
  const response = accountRedirect(config, query ? `?${query}` : "", page);
  response.cookies.set(FLOW_COOKIE, confirmationState ?? "", cookieOptions(config, confirmationState ? FLOW_SECONDS : 0));
  if (session) response.cookies.set(SESSION_COOKIE, session, cookieOptions(config, SESSION_SECONDS));
  return response;
}
