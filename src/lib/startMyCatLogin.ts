import type { WizardPersistState } from "@/lib/wizardStorage";

export async function startMyCatLogin(wizard?: WizardPersistState, entry?: "step1") {
  const response = await fetch("/api/auth/kakao", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wizard, entry }),
  });
  const data = await response.json() as { url?: string; error?: string };
  if (!response.ok || !data.url) {
    throw new Error(data.error || "잠시 후 다시 시도해 주세요.");
  }
  window.location.assign(data.url);
}
