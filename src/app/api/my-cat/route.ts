import { NextRequest } from "next/server";
import { accountProvider } from "@/lib/accountProvider";
import { googleLoginEnabled } from "@/lib/googleOAuth";
import {
  accountConfig, cookieOptions, myCatJson, readAccountValue, revokeSession, SESSION_COOKIE,
  sessionUser,
} from "@/lib/myCatServer";

export async function GET(request: NextRequest) {
  try {
    const config = accountConfig();
    const user = await sessionUser(config, request);
    if (!user) return myCatJson({ googleEnabled: googleLoginEnabled() }, 401);
    const value = await readAccountValue(config, "profile", user);
    return myCatJson({ profile: value ? JSON.parse(value) : null, provider: accountProvider(user), googleEnabled: googleLoginEnabled() });
  } catch {
    return myCatJson({}, 503);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const config = accountConfig();
    if (request.headers.get("origin") !== config.origin) return myCatJson({}, 403);
    await revokeSession(config, request);
    const response = myCatJson({ ok: true });
    response.cookies.set(SESSION_COOKIE, "", cookieOptions(config, 0));
    return response;
  } catch {
    return myCatJson({}, 503);
  }
}
