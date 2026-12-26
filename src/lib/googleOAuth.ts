import { createHash, createPublicKey, verify } from "node:crypto";
import { accountConfig, callbackUri, validAccountUser } from "@/lib/myCatServer";

export function googleLoginEnabled() {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

function googleCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new Error("Google account configuration is incomplete");
  return { clientId, clientSecret };
}

type Config = ReturnType<typeof accountConfig>;

export function googleAuthorizeUrl(config: Config, state: string, verifier: string, nonce: string) {
  const { clientId } = googleCredentials();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId, redirect_uri: callbackUri(config, "google"), response_type: "code",
    scope: "openid email", state, nonce, code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    access_type: "online", prompt: "select_account",
  }).toString();
  return url;
}

export async function googleUser(config: Config, code: string, verifier: string, nonce: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(verifier) || !/^[A-Za-z0-9_-]{43}$/.test(nonce)) throw new Error("Invalid Google authentication flow");
  const { clientId, clientSecret } = googleCredentials();
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code", client_id: clientId, client_secret: clientSecret,
      redirect_uri: callbackUri(config, "google"), code, code_verifier: verifier,
    }),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Google token exchange failed");
  const { id_token: token } = await response.json();
  if (typeof token !== "string" || token.length > 16000) throw new Error("Missing Google ID token");
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw new Error("Invalid Google ID token");
  const [encodedHeader, encodedClaims, signature] = parts;
  const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8"));
  const claims = JSON.parse(Buffer.from(encodedClaims, "base64url").toString("utf8"));
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid ||
      !["https://accounts.google.com", "accounts.google.com"].includes(claims.iss) ||
      claims.aud !== clientId || (claims.azp !== undefined && claims.azp !== clientId) ||
      claims.nonce !== nonce || typeof claims.exp !== "number" || claims.exp <= Date.now() / 1000 ||
      typeof claims.iat !== "number" || claims.iat > Date.now() / 1000 + 60 ||
      typeof claims.sub !== "string" || !validAccountUser(`google:${claims.sub}`)) {
    throw new Error("Invalid Google ID token claims");
  }
  const certificates = await fetch("https://www.googleapis.com/oauth2/v3/certs", {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
  });
  if (!certificates.ok) throw new Error("Google signing keys unavailable");
  const { keys } = await certificates.json() as { keys?: Array<import("node:crypto").JsonWebKey & { kid?: string; alg?: string; use?: string }> };
  const key = keys?.find(candidate => candidate.kid === header.kid && candidate.kty === "RSA" && candidate.alg === "RS256" && candidate.use === "sig");
  if (!key || !verify("RSA-SHA256", Buffer.from(`${encodedHeader}.${encodedClaims}`), createPublicKey({ key, format: "jwk" }), Buffer.from(signature, "base64url"))) {
    throw new Error("Invalid Google ID token signature");
  }
  // Only the provider-specific subject is retained. Tokens and email are discarded.
  return `google:${claims.sub}`;
}
