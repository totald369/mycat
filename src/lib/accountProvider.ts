export type AccountProvider = "kakao" | "google";

export function accountProvider(user: string): AccountProvider {
  return user.startsWith("google:") ? "google" : "kakao";
}

export const accountProviderName = (provider: AccountProvider) => provider === "google" ? "Google" : "카카오";
