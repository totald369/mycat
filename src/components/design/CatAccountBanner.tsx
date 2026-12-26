"use client";

import { useEffect, useState } from "react";
import type { AccountProvider } from "@/lib/accountProvider";
import { startMyCatLogin } from "@/lib/startMyCatLogin";
import { readWizardState } from "@/lib/wizardStorage";

export function CatAccountBanner({ stage, onVisibilityChange }: {
  stage: "step1" | "result";
  onVisibilityChange?: (visible: boolean) => void;
}) {
  const [signedIn, setSignedIn] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const visible = stage === "result" || !signedIn;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/my-cat", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const data = await response.json() as { googleEnabled?: boolean };
        if (!controller.signal.aborted) {
          setSignedIn(response.ok);
          setGoogleEnabled(data.googleEnabled === true);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    onVisibilityChange?.(visible);
  }, [visible, onVisibilityChange]);

  async function activate(provider: AccountProvider = "kakao") {
    setBusy(true);
    setError("");
    try {
      if (stage === "step1") await startMyCatLogin(undefined, "step1", undefined, false, provider);
      else await startMyCatLogin(readWizardState(), undefined, undefined, false, provider);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해 주세요.");
      setBusy(false);
    }
  }

  if (!visible) return null;

  return (
    <div className={`result-account-actions ${stage === "step1" ? "step1-account-banner" : ""}`}>
      <div className="result-account-signup-row">
        <p className="result-account-hint">
          {signedIn ? "입력한 우리 아이 정보를" : "간편 로그인으로"}<br />
          <strong>{stage === "step1" ? "다음엔 입력 없이 바로 계산하기" : "우리 아이 급여 정보 기록하기"}</strong>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" className="result-account-signup" onClick={() => activate("kakao")} disabled={busy} aria-busy={busy} aria-label={signedIn ? "급여 정보 저장하기" : "카카오로 로그인"}>
            <span className="result-account-kakao-icon" aria-hidden="true">
              {signedIn ? "저장" : (
                <svg viewBox="26 15.5 15 15" width="28" height="28" fill="#191919">
                  <path d="m33.501 16.5225c-3.5788 0-6.4785 2.4812-6.4785 5.5416 0 1.9671 1.1994 3.6955 3.0067 4.6782l-.6111 2.469c-.0227.0737-.0049.1527.0438.2071.0356.0386.0842.0596.1312.0596.0406 0 .0811-.014.1151-.0439l2.6258-1.9197c.3777.0579.7667.0895 1.1654.0895 3.5773 0 6.4786-2.4813 6.4786-5.5416s-2.8997-5.5398-6.477-5.5398z" />
                </svg>
              )}
            </span>
            {!signedIn && googleEnabled && <span>카카오</span>}
          </button>
          {!signedIn && googleEnabled && (
            <button type="button" className="result-account-signup" onClick={() => activate("google")} disabled={busy} aria-busy={busy} aria-label="Continue with Google">
              <span className="grid size-[52px] place-items-center rounded-full border border-[#dadce0] bg-white text-xl font-bold text-[#4285f4]" aria-hidden="true">G</span>
              <span>Google</span>
            </button>
          )}
        </div>
      </div>
      {error && <p role="alert" className="result-account-error">{error}</p>}
    </div>
  );
}
