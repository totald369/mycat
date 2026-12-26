import { randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getFeedCatalogItems } from "@/lib/feedCatalogServer";
import type { AccountPrivacyNotice } from "@/lib/privacy";
import type { SavedCat } from "@/lib/myCat";
import { redisCommand, redisConfig } from "@/lib/redisRest";
import { computeCaloriesForWizard } from "@/lib/wizardCalories";
import { defaultStep3, type WizardPersistState } from "@/lib/wizardStorage";

export const FLOW_COOKIE = "mycat_kakao_flow";
export const SESSION_COOKIE = "mycat_account";
export const FLOW_SECONDS = 900;
export const SESSION_SECONDS = 30 * 24 * 3600;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const USER_PATTERN = /^[1-9]\d{0,19}$/;
const GOOGLE_USER_PATTERN = /^google:[A-Za-z0-9_-]{1,255}$/;
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export function myCatJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS });
}

export function accountConfig() {
  const origin = process.env.MYCAT_ACCOUNT_ORIGIN?.trim();
  const redis = redisConfig();
  if (!origin || !redis) {
    throw new Error("Account configuration is incomplete");
  }
  const url = new URL(origin);
  const local = process.env.NODE_ENV !== "production" && url.hostname === "localhost";
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.origin !== origin) {
    throw new Error("Invalid account origin");
  }
  return { origin, redis, secure: url.protocol === "https:" };
}

type Config = ReturnType<typeof accountConfig>;

export function cookieOptions(config: Config, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: config.secure,
    path: "/",
    maxAge,
  };
}

export function accountRedirect(config: Config, query: string, page: "/my-cat" | "/step1" = "/my-cat") {
  return NextResponse.redirect(new URL(page + query, config.origin), {
    status: 303,
    headers: PRIVATE_HEADERS,
  });
}

type KeyKind = "flow" | "session" | "profile" | "sessions" | "withdrawn" | "privacy";
const key = (kind: KeyKind, id: string) => `mycat:account:v1:${kind}:${id}`;
export const newAccountToken = () => randomBytes(32).toString("base64url");

export async function writeAccountValue(
  config: Config, kind: KeyKind, id: string, value: string, ttl?: number,
) {
  const command = ["SET", key(kind, id), value];
  if (ttl) command.push("EX", String(ttl));
  if (await redisCommand(config.redis, command) !== "OK") {
    throw new Error("Account storage did not confirm the write");
  }
}

export async function readAccountValue(
  config: Config, kind: KeyKind, id: string, consume = false,
) {
  const value = await redisCommand(config.redis, [consume ? "GETDEL" : "GET", key(kind, id)]);
  if (typeof value === "number") throw new Error("Invalid account storage response");
  return value;
}

export async function sessionUser(config: Config, request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token || !TOKEN_PATTERN.test(token)) return null;
  const id = await readAccountValue(config, "session", token);
  return validAccountUser(id) ? id : null;
}

// Session index and profile changes are atomic so an old session cannot
// recreate data after withdrawal, including requests from another device.
const CREATE_SESSION = `-- create-session
local withdrawn = redis.call("GET", KEYS[3])
if withdrawn and tonumber(withdrawn) >= tonumber(ARGV[4]) then return 0 end
redis.call("SET", KEYS[1], ARGV[1], "EX", ARGV[2])
redis.call("ZREMRANGEBYSCORE", KEYS[2], "-inf", ARGV[4])
redis.call("ZADD", KEYS[2], ARGV[3], KEYS[1])
redis.call("EXPIRE", KEYS[2], ARGV[2])
redis.call("SET", KEYS[4], ARGV[5])
return 1`;

export async function createAccountSession(config: Config, token: string, user: string, authenticatedAt: number, privacy: AccountPrivacyNotice, confirmedAt = new Date().toISOString()) {
  const expires = Date.now() + SESSION_SECONDS * 1000;
  const result = await redisCommand(config.redis, [
    "EVAL", CREATE_SESSION, "4", key("session", token), key("sessions", user), key("withdrawn", user), key("privacy", user),
    user, String(SESSION_SECONDS), String(expires), String(authenticatedAt), JSON.stringify({ version: privacy.version, ageConfirmed: privacy.ageConfirmed, confirmedAt }),
  ]);
  if (result !== 1) throw new Error("Account session could not be created");
}

export async function saveAccountProfile(config: Config, token: string, user: string, profile: SavedCat) {
  const result = await redisCommand(config.redis, [
    "EVAL", `-- save-profile
if redis.call("GET", KEYS[1]) ~= ARGV[1] then return 0 end
redis.call("SET", KEYS[2], ARGV[2])
return 1`, "2", key("session", token), key("profile", user), user, JSON.stringify(profile),
  ]);
  if (result !== 1) throw new Error("Account session is no longer active");
}

export async function revokeSession(config: Config, request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token && TOKEN_PATTERN.test(token)) {
    await redisCommand(config.redis, ["DEL", key("session", token)]);
  }
}

export function kakaoAdminConfig() {
  const adminKey = process.env.KAKAO_ADMIN_KEY?.trim();
  const appId = process.env.KAKAO_APP_ID?.trim();
  if (!adminKey || !appId || !USER_PATTERN.test(appId)) throw new Error("Kakao withdrawal configuration is incomplete");
  return { adminKey, appId };
}

export function validKakaoWebhook(authorization: string | null, adminKey: string) {
  const actual = Buffer.from(authorization ?? "");
  const expected = Buffer.from("KakaoAK " + adminKey);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function validAccountUser(user: string | null): user is string {
  return !!user && (USER_PATTERN.test(user) || GOOGLE_USER_PATTERN.test(user));
}

export function validKakaoUser(user: string | null): user is string {
  return !!user && USER_PATTERN.test(user);
}

export async function unlinkKakaoUser(user: string, adminKey: string) {
  const response = await fetch("https://kapi.kakao.com/v1/user/unlink", {
    method: "POST",
    headers: { Authorization: "KakaoAK " + adminKey },
    body: new URLSearchParams({ target_id_type: "user_id", target_id: user }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  const payload = await response.json() as { id?: number; code?: number };
  // -101 is Kakao's already-unlinked/no-such-user error; retry local cleanup.
  if (!response.ok && payload.code === -101) return;
  if (!response.ok || String(payload.id) !== user) throw new Error("Kakao unlink failed");
}

export async function eraseAccount(config: Config, user: string, timeoutMs?: number) {
  const result = await redisCommand(config.redis, [
    "EVAL", `-- erase-account
local sessions = redis.call("ZRANGE", KEYS[1], 0, -1)
for _, session in ipairs(sessions) do redis.call("DEL", session) end
redis.call("DEL", KEYS[1], KEYS[2], KEYS[4])
redis.call("SET", KEYS[3], ARGV[1], "EX", ARGV[2])
return 1`, "4", key("sessions", user), key("profile", user), key("withdrawn", user), key("privacy", user),
    String(Date.now()), String(FLOW_SECONDS),
  ], timeoutMs);
  if (result !== 1) throw new Error("Account deletion was not confirmed");
}

export function kakaoCredentials() {
  const clientId = process.env.KAKAO_REST_API_KEY?.trim();
  const clientSecret = process.env.KAKAO_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new Error("Kakao account configuration is incomplete");
  return { clientId, clientSecret };
}

export function callbackUri(config: Config, provider: "kakao" | "google" = "kakao") {
  return `${config.origin}/api/auth/${provider}/callback`;
}

export async function kakaoUser(config: Config, code: string) {
  const { clientId, clientSecret } = kakaoCredentials();
  const tokenResponse = await fetch("https://kauth.kakao.com/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: callbackUri(config),
      code,
    }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!tokenResponse.ok) throw new Error("Kakao token exchange failed");
  const { access_token: token } = await tokenResponse.json();
  if (typeof token !== "string" || !token) throw new Error("Missing Kakao access token");
  const response = await fetch(
    "https://kapi.kakao.com/v2/user/me?property_keys=%5B%5D",
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!response.ok) throw new Error("Kakao user lookup failed");
  const { id } = await response.json();
  if (!Number.isSafeInteger(id) || !USER_PATTERN.test(String(id))) {
    throw new Error("Invalid Kakao user identifier");
  }
  return String(id);
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function field(value: unknown, max = 120) {
  return typeof value === "string" && value.length <= max ? value : "";
}

export async function buildSavedCat(input: unknown): Promise<SavedCat | null> {
  const { step1, step2, step3 } = object(input);
  const cat = object(step1);
  const body = object(step2);
  const diet = object(step3);
  const ageMode = cat.ageMode;
  if (!Array.isArray(diet.chips) || diet.chips.length > 50 ||
      (ageMode !== undefined && ageMode !== "years" && ageMode !== "months" && ageMode !== "birthday")) {
    return null;
  }
  const wizard: WizardPersistState = {
    step1: {
      name: field(cat.name), breed: field(cat.breed), weight: field(cat.weight, 32),
      gender: field(cat.gender), birthDate: field(cat.birthDate, 10), ageMode,
      ageYears: field(cat.ageYears, 10), ageMonths: field(cat.ageMonths, 10),
    },
    step2: { bcs: field(body.bcs), activity: field(body.activity) },
    step3: {
      ...defaultStep3(),
      snack: field(diet.snack) || null,
      chips: diet.chips.map((value, index) => {
        const chip = object(value);
        return {
          id: String(index),
          text: field(chip.text, 600),
          tone: chip.tone === "peach" ? "peach" : "purple",
        };
      }),
    },
  };
  const result = computeCaloriesForWizard(wizard, await getFeedCatalogItems());
  return result.ok ? { wizard, result, savedAt: new Date().toISOString() } : null;
}
