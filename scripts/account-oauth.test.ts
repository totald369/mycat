import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { POST as startGoogle } from "@/app/api/auth/google/route";
import { GET as finishGoogle } from "@/app/api/auth/google/callback/route";
import { POST as startKakao } from "@/app/api/auth/kakao/route";
import { GET as finishKakao } from "@/app/api/auth/kakao/callback/route";
import { GET as getAccount, DELETE as logout } from "@/app/api/my-cat/route";
import { POST as withdraw } from "@/app/api/my-cat/withdraw/route";
import { FLOW_COOKIE, SESSION_COOKIE } from "@/lib/myCatServer";
import { GOOGLE_ACCOUNT_PRIVACY_VERSION, PRIVACY_VERSION } from "@/lib/privacy";

test("Google and Kakao identities stay separate; Google signup, login, logout and withdrawal work", async (context) => {
  const origin = "https://mycat.test";
  const state = new Map<string, string>();
  const prefix = "mycat:account:v1:";
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  Object.assign(process.env, {
    MYCAT_ACCOUNT_ORIGIN: origin, KAKAO_REST_API_KEY: "kakao-client", KAKAO_CLIENT_SECRET: "kakao-secret",
    GOOGLE_CLIENT_ID: "google-client", GOOGLE_CLIENT_SECRET: "google-secret",
    UPSTASH_REDIS_REST_URL: "https://redis.test", UPSTASH_REDIS_REST_TOKEN: "test-token",
  });
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  let nonce = "";
  let expectedVerifier = "";
  let badSignature = false;
  const oldKakaoConsent = JSON.stringify({ version: PRIVACY_VERSION, ageConfirmed: true, confirmedAt: "2026-12-25T00:00:00Z" });
  state.set(prefix + "privacy:123", oldKakaoConsent);
  state.set(prefix + "profile:123", JSON.stringify({ savedAt: "kakao-record" }));
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      const body = init?.body as URLSearchParams;
      assert.equal(body.get("code_verifier"), expectedVerifier);
      assert.equal(body.get("redirect_uri"), `${origin}/api/auth/google/callback`);
      const header = encode({ alg: "RS256", kid: "test-key" });
      const claims = encode({ iss: "https://accounts.google.com", aud: "google-client", sub: "123", nonce,
        exp: Date.now() / 1000 + 3600, iat: Date.now() / 1000, email: "test@example.test" });
      const signature = badSignature ? "invalid" : sign("RSA-SHA256", Buffer.from(`${header}.${claims}`), privateKey).toString("base64url");
      return Response.json({ id_token: `${header}.${claims}.${signature}` });
    }
    if (url === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "test-key", alg: "RS256", use: "sig" }] });
    if (url === "https://kauth.kakao.com/oauth/token") return Response.json({ access_token: "kakao-token" });
    if (url.startsWith("https://kapi.kakao.com/v2/user/me")) return Response.json({ id: 123 });
    assert.equal(new URL(url).hostname, "redis.test");
    const [operation, key, value, ...args] = JSON.parse(String(init?.body)) as string[];
    if (operation === "SET") { state.set(key, value); return Response.json({ result: "OK" }); }
    if (operation === "GET" || operation === "GETDEL") {
      const result = state.get(key) ?? null;
      if (operation === "GETDEL") state.delete(key);
      return Response.json({ result });
    }
    if (operation === "DEL") { state.delete(key); return Response.json({ result: 1 }); }
    assert.equal(operation, "EVAL");
    if (key.includes("create-session")) {
      const [sessionKey, , , privacyKey, user, , , , privacy] = args;
      state.set(sessionKey, user);
      state.set(privacyKey, privacy);
      return Response.json({ result: 1 });
    }
    if (key.includes("erase-account")) {
      const [, profileKey, , privacyKey] = args;
      const user = privacyKey.slice((prefix + "privacy:").length);
      state.delete(profileKey); state.delete(privacyKey);
      for (const [key, value] of state.entries()) if (key.startsWith(prefix + "session:") && value === user) state.delete(key);
      return Response.json({ result: 1 });
    }
    throw new Error("Unexpected Redis command");
  };

  const request = (path: string, body: object, cookies = "") => new NextRequest(origin + path, {
    method: "POST", headers: { origin, cookie: cookies }, body: JSON.stringify(body),
  });
  async function authenticate(provider: "google" | "kakao", entry?: "step1") {
    const start = provider === "google" ? startGoogle : startKakao;
    const finish = provider === "google" ? finishGoogle : finishKakao;
    const result = await start(request(`/api/auth/${provider}`, { entry }));
    assert.equal(result.status, 200);
    const flow = result.cookies.get(FLOW_COOKIE)!.value;
    const authorization = new URL((await result.json()).url);
    assert.equal(authorization.searchParams.get("state"), flow);
    if (provider === "google") {
      nonce = authorization.searchParams.get("nonce")!;
      assert.ok(nonce);
      assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
      expectedVerifier = JSON.parse(state.get(prefix + "flow:" + flow)!).verifier;
    }
    return finish(new NextRequest(`${origin}/api/auth/${provider}/callback?code=test&state=${flow}`, { headers: { cookie: `${FLOW_COOKIE}=${flow}` } }));
  }

  const kakao = await authenticate("kakao");
  assert.equal(kakao.headers.get("location"), `${origin}/my-cat`);
  const kakaoSession = kakao.cookies.get(SESSION_COOKIE)!.value;
  assert.equal(state.get(prefix + "privacy:123"), oldKakaoConsent);

  const newGoogle = await authenticate("google", "step1");
  assert.equal(newGoogle.headers.get("location"), `${origin}/my-cat?status=privacy-required&provider=google`);
  assert.equal(newGoogle.cookies.get(SESSION_COOKIE), undefined);
  const pendingCookie = `${FLOW_COOKIE}=${newGoogle.cookies.get(FLOW_COOKIE)!.value}`;
  const signup = await startGoogle(request("/api/auth/google", { completePrivacy: true, privacy: { version: GOOGLE_ACCOUNT_PRIVACY_VERSION, ageConfirmed: true } }, pendingCookie));
  assert.equal(signup.status, 200);
  assert.equal((await signup.json()).url, "/step1?status=signed-in");
  const firstGoogleSession = signup.cookies.get(SESSION_COOKIE)!.value;
  assert.equal(state.get(prefix + "session:" + firstGoogleSession), "google:123");
  assert.equal(state.get(prefix + "session:" + kakaoSession), "123");
  assert.ok(![...state.values()].some(value => value.includes("test@example.test")));
  const originalGoogleConsent = state.get(prefix + "privacy:google:123");
  const accountRequest = (token: string, method = "GET") => new NextRequest(origin + "/api/my-cat", { method, headers: { origin, cookie: `${SESSION_COOKIE}=${token}` } });
  assert.equal((await (await getAccount(accountRequest(firstGoogleSession))).json()).provider, "google");
  assert.equal((await logout(accountRequest(firstGoogleSession, "DELETE"))).status, 200);
  assert.equal((await getAccount(accountRequest(firstGoogleSession))).status, 401);

  const returningGoogle = await authenticate("google");
  assert.equal(returningGoogle.headers.get("location"), `${origin}/my-cat`);
  assert.equal(state.get(prefix + "privacy:google:123"), originalGoogleConsent);
  const returningToken = returningGoogle.cookies.get(SESSION_COOKIE)!.value;
  assert.equal((await withdraw(request("/api/my-cat/withdraw", {}, `${SESSION_COOKIE}=${returningToken}`))).status, 200);
  assert.equal(state.get(prefix + "privacy:google:123"), undefined);
  assert.equal(state.get(prefix + "privacy:123"), oldKakaoConsent);
  assert.equal((await getAccount(accountRequest(kakaoSession))).status, 200);

  badSignature = true;
  const invalidGoogle = await authenticate("google");
  assert.equal(invalidGoogle.headers.get("location"), `${origin}/my-cat?status=login-failed`);
  assert.equal(invalidGoogle.cookies.get(SESSION_COOKIE), undefined);
});
