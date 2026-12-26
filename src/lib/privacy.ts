import type { AccountProvider } from "@/lib/accountProvider";

export const PRIVACY_VERSION = "2026-12-25";
export const GOOGLE_ACCOUNT_PRIVACY_VERSION = "2026-12-26";
export const accountPrivacyVersion = (provider: AccountProvider) => provider === "google" ? GOOGLE_ACCOUNT_PRIVACY_VERSION : PRIVACY_VERSION;
export const PRIVACY_PREFERENCES_KEY = "mycat-privacy-v1";

export type PrivacyPreferences = {
  version: string;
  analytics: boolean;
  advertising: boolean;
};

export type AccountPrivacyNotice = { version: string; ageConfirmed: true };

export function isAccountPrivacyNotice(value: unknown, provider: AccountProvider = "kakao"): value is AccountPrivacyNotice {
  if (!value || typeof value !== "object") return false;
  const notice = value as Partial<AccountPrivacyNotice>;
  return notice.version === accountPrivacyVersion(provider) && notice.ageConfirmed === true;
}

export function parsePrivacyPreferences(raw: string | null): PrivacyPreferences | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PrivacyPreferences> | null;
    if (value?.version !== PRIVACY_VERSION || typeof value.analytics !== "boolean" ||
        typeof value.advertising !== "boolean") return null;
    return { version: value.version, analytics: value.analytics, advertising: value.advertising };
  } catch {
    return null;
  }
}

/** Never send account pages, authentication callbacks or private/shared result URLs to optional tags. */
export function allowsAnalytics(pathname: string, search = "") {
  if (/^\/(my-cat|privacy|admin|api|r)(\/|$)/.test(pathname)) return false;
  return !search;
}

export function allowsAdvertising(pathname: string, search = "") {
  return allowsAnalytics(pathname, search) && !/^\/(step[123]|result)(\/|$)/.test(pathname);
}

// Google requires a certified CMP in the EEA, UK and Switzerland.
const CERTIFIED_CMP_REGIONS = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR",
  "HU", "IS", "IE", "IT", "LV", "LI", "LT", "LU", "MT", "NL", "NO", "PL",
  "PT", "RO", "SK", "SI", "ES", "SE", "GB", "UK", "CH",
]);

export function isAdvertisingRegionAllowed(country: string | null) {
  return !!country && /^[A-Z]{2}$/.test(country) && country !== "XX" &&
    country !== "ZZ" && !CERTIFIED_CMP_REGIONS.has(country);
}
