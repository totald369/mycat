import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { POST as start } from "@/app/api/auth/kakao/route";
import { POST as unlinkWebhook } from "@/app/api/auth/kakao/unlink/route";
import { POST as withdraw } from "@/app/api/my-cat/withdraw/route";
import { GET as callback } from "@/app/api/auth/kakao/callback/route";
import { DELETE as logout, GET as load } from "@/app/api/my-cat/route";
import { getFeedCatalogItems } from "@/lib/feedCatalogServer";
import { FLOW_COOKIE, SESSION_COOKIE } from "@/lib/myCatServer";
import { PRIVACY_VERSION } from "@/lib/privacy";
import { defaultWizardState } from "@/lib/wizardStorage";

test("Kakao saves the pending calculation and restores it in a new session for the same account", async (t) => {
  const origin = "https://mycat.example";
  const env = {
    MYCAT_ACCOUNT_ORIGIN: origin,
    KAKAO_REST_API_KEY: "test-app",
    KAKAO_CLIENT_SECRET: "test-secret",
    KAKAO_ADMIN_KEY: "test-admin",
    KAKAO_APP_ID: "1234567",
    UPSTASH_REDIS_REST_URL: "https://redis.example",
    UPSTASH_REDIS_REST_TOKEN: "test-redis",
  };
  const previous = Object.fromEntries(Object.keys(env).map((name) => [name, process.env[name]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  const stored = new Map<string, string>();
  const sessionIndex = new Map<string, Set<string>>();
  let unlinked: string | null = null;
  t.mock.method(globalThis, "fetch", async (url: string | URL, init?: RequestInit) => {
    const endpoint = new URL(String(url));
    if (endpoint.hostname === "kauth.kakao.com") {
      const body = init?.body as URLSearchParams;
      assert.equal(body.get("redirect_uri"), origin + "/api/auth/kakao/callback");
      return Response.json({ access_token: body.get("code") });
    }
    if (endpoint.pathname === "/v1/user/unlink") {
      assert.equal(new Headers(init?.headers).get("Authorization"), "KakaoAK test-admin");
      unlinked = (init?.body as URLSearchParams).get("target_id");
      return Response.json({ id: Number(unlinked) });
    }
    if (endpoint.hostname === "kapi.kakao.com") {
      return Response.json({ id: Number(String(new Headers(init?.headers).get("Authorization")).split(" ")[1]) });
    }
    assert.equal(endpoint.hostname, "redis.example");
    const [command, key, value, expiration, ttl, ...args] = JSON.parse(String(init?.body));
    if (command === "EVAL") {
      if (key.startsWith("-- create-session")) {
        const [withdrawn, privacyKey, user, , , authenticatedAt, notice] = args;
        assert.equal(value, "4");
        if (Number(stored.get(withdrawn) ?? 0) >= Number(authenticatedAt)) return Response.json({ result: 0 });
        stored.set(expiration, user);
        stored.set(privacyKey, notice);
        if (!sessionIndex.has(ttl)) sessionIndex.set(ttl, new Set());
        sessionIndex.get(ttl)!.add(expiration);
      } else if (key.startsWith("-- save-profile")) {
        const [user, profile] = args;
        if (stored.get(expiration) !== user) return Response.json({ result: 0 });
        stored.set(ttl, profile);
      } else if (key.startsWith("-- erase-account")) {
        const [withdrawn, privacyKey, time] = args;
        for (const token of sessionIndex.get(expiration) ?? []) stored.delete(token);
        sessionIndex.delete(expiration);
        stored.delete(ttl);
        stored.delete(privacyKey);
        stored.set(withdrawn, time);
      } else throw new Error("Unexpected Redis script");
      return Response.json({ result: 1 });
    }
    if (command === "SET") {
      if (!key.includes(":profile:")) {
        assert.equal(expiration, "EX");
        assert.ok(Number(ttl) > 0);
      }
      stored.set(key, value);
      return Response.json({ result: "OK" });
    }
    const result = stored.get(key) ?? null;
    if (command === "DEL" || command === "GETDEL") stored.delete(key);
    return Response.json({ result: command === "DEL" ? Number(result !== null) : result });
  });

  const wizard = defaultWizardState();
  wizard.step1 = { ...wizard.step1, name: "페퍼", ageMode: "years", ageYears: "3", gender: "여(중성화)", weight: "4" };
  const feed = (await getFeedCatalogItems()).find((item) => item.feedKind === "건식" && item.kcalPer100g);
  assert.ok(feed);
  wizard.step3.chips = [{ id: "one", text: `${feed.label}/30g/2회`, tone: "purple" }];

  async function begin(payload: object) {
    const res = await start(new NextRequest(origin + "/api/auth/kakao", {
      method: "POST", headers: { Origin: origin }, body: JSON.stringify({ ...payload, privacy: { version: PRIVACY_VERSION, ageConfirmed: true } }),
    }));
    assert.equal(res.status, 200);
    const auth = new URL((await res.json()).url);
    assert.equal(auth.host, "kauth.kakao.com");
    const state = auth.searchParams.get("state");
    assert.ok(state);
    assert.equal(res.cookies.get(FLOW_COOKIE)?.value, state);
    assert.equal(res.cookies.get(FLOW_COOKIE)?.httpOnly, true);
    return state;
  }

  function finish(state: string, user: number, cookie = state) {
    return callback(new NextRequest(origin + `/api/auth/kakao/callback?code=${user}&state=${state}`, {
      headers: { Cookie: `${FLOW_COOKIE}=${cookie}` },
    }));
  }

  function profile(session?: string) {
    return load(new NextRequest(origin + "/api/my-cat", {
      headers: session ? { Cookie: `${SESSION_COOKIE}=${session}` } : {},
    }));
  }

  const missingNotice = await start(new NextRequest(origin + "/api/auth/kakao", {
    method: "POST", headers: { Origin: origin }, body: JSON.stringify({ wizard }),
  }));
  assert.equal(missingNotice.status, 422);
  assert.equal(stored.size, 0);
  const outdatedNotice = await start(new NextRequest(origin + "/api/auth/kakao", {
    method: "POST", headers: { Origin: origin }, body: JSON.stringify({
      privacy: { version: "old", ageConfirmed: true },
    }),
  }));
  assert.equal(outdatedNotice.status, 422);
  const state = await begin({ wizard });
  assert.match((await finish(state, 123, "wrong")).headers.get("location") ?? "", /login-failed$/);
  const saved = await finish(state, 123);
  assert.match(saved.headers.get("location") ?? "", /status=saved$/);
  assert.match((await finish(state, 123)).headers.get("location") ?? "", /login-failed$/);
  const session = saved.cookies.get(SESSION_COOKIE)?.value;
  assert.ok(session);
  assert.equal(JSON.parse(stored.get("mycat:account:v1:privacy:123")!).version, PRIVACY_VERSION);
  const first = await profile(session);
  assert.equal(first.headers.get("cache-control"), "private, no-store");
  const data = await first.json();
  assert.equal(data.profile.wizard.step1.name, "페퍼");
  assert.equal(data.profile.wizard.step3.chips[0].text, wizard.step3.chips[0].text);
  assert.equal(data.profile.result.ok, true);

  assert.equal((await profile()).status, 401);
  const otherSession = (await finish(await begin({}), 456)).cookies.get(SESSION_COOKIE)?.value;
  assert.ok(otherSession);
  assert.equal((await (await profile(otherSession)).json()).profile, null);
  const restored = (await finish(await begin({}), 123)).cookies.get(SESSION_COOKIE)?.value;
  assert.ok(restored);
  assert.deepEqual(await (await profile(restored)).json(), data);

  const earlyNew = await finish(await begin({ entry: "step1" }), 789);
  assert.equal(earlyNew.headers.get("location"), origin + "/step1?status=signed-in");
  const earlySession = earlyNew.cookies.get(SESSION_COOKIE)?.value;
  assert.ok(earlySession);
  assert.equal((await (await profile(earlySession)).json()).profile, null);
  const earlyExisting = await finish(await begin({ entry: "step1" }), 123);
  assert.equal(earlyExisting.headers.get("location"), origin + "/my-cat");
  assert.deepEqual(await (await profile(earlyExisting.cookies.get(SESSION_COOKIE)?.value)).json(), data);
  const cancelledState = await begin({ entry: "step1" });
  const cancelled = await callback(new NextRequest(origin + "/api/auth/kakao/callback?error=access_denied&state=" + cancelledState, {
    headers: { Cookie: `${FLOW_COOKIE}=${cancelledState}` },
  }));
  assert.equal(cancelled.headers.get("location"), origin + "/step1?status=cancelled");

  const logoutResponse = await logout(new NextRequest(origin + "/api/my-cat", {
    method: "DELETE", headers: { Origin: origin, Cookie: `${SESSION_COOKIE}=${restored}` },
  }));
  assert.equal(logoutResponse.status, 200);
  assert.equal((await profile(restored)).status, 401);

  const crossOrigin = await withdraw(new NextRequest(origin + "/api/my-cat/withdraw", {
    method: "POST", headers: { Origin: "https://other.example", Cookie: `${SESSION_COOKIE}=${session}` },
  }));
  assert.equal(crossOrigin.status, 403);
  const withdrawn = await withdraw(new NextRequest(origin + "/api/my-cat/withdraw", {
    method: "POST", headers: { Origin: origin, Cookie: `${SESSION_COOKIE}=${session}` },
  }));
  assert.equal(withdrawn.status, 200);
  assert.equal(unlinked, "123");
  assert.equal(withdrawn.cookies.get(SESSION_COOKIE)?.maxAge, 0);
  assert.equal((await profile(session)).status, 401);
  assert.equal((await profile(earlyExisting.cookies.get(SESSION_COOKIE)?.value)).status, 401);
  assert.equal(stored.has("mycat:account:v1:profile:123"), false);
  assert.equal(stored.has("mycat:account:v1:privacy:123"), false);
  assert.equal((await profile(otherSession)).status, 200);

  const otherSaved = await finish(await begin({ wizard }), 456);
  const otherSavedSession = otherSaved.cookies.get(SESSION_COOKIE)?.value;
  assert.ok(otherSavedSession);
  const webhookBody = new URLSearchParams({ app_id: "1234567", user_id: "456", referrer_type: "UNLINK_FROM_APPS" });
  const webhook = (authorization: string) => unlinkWebhook(new NextRequest(origin + "/api/auth/kakao/unlink", {
    method: "POST", headers: { Authorization: authorization }, body: webhookBody,
  }));
  assert.equal((await webhook("KakaoAK wrong")).status, 401);
  assert.equal((await profile(otherSavedSession)).status, 200);
  assert.equal((await webhook("KakaoAK test-admin")).status, 200);
  assert.equal((await webhook("KakaoAK test-admin")).status, 200);
  assert.equal((await profile(otherSavedSession)).status, 401);
  assert.equal((await profile(otherSession)).status, 401);
  assert.equal(stored.has("mycat:account:v1:profile:456"), false);
  assert.equal(stored.has("mycat:account:v1:privacy:456"), false);

});
