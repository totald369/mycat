import type { AccountProvider } from "@/lib/accountProvider";
import type { AccountPrivacyNotice } from "@/lib/privacy";
import type { WizardPersistState } from "@/lib/wizardStorage";

export class AccountPrivacyNoticeRequiredError extends Error {}

export async function startMyCatLogin(wizard?: WizardPersistState, entry?: "step1", privacy?: AccountPrivacyNotice, completePrivacy = false, provider: AccountProvider = "kakao") {
  const response = await fetch(`/api/auth/${provider}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wizard, entry, privacy, completePrivacy }),
  });
  const data = await response.json() as { url?: string; error?: string; code?: string };
  if (!response.ok || !data.url) {
    if (data.code === "privacy_notice_required") throw new AccountPrivacyNoticeRequiredError(data.error);
    throw new Error(data.error || "잠시 후 다시 시도해 주세요.");
  }
  window.location.assign(data.url);
}
