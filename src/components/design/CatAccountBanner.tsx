"use client";

import { useEffect, useState } from "react";
import { AccountPrivacyNoticeDialog } from "@/components/privacy/AccountPrivacyNoticeDialog";
import type { AccountPrivacyNotice } from "@/lib/privacy";
import { AccountPrivacyNoticeRequiredError, startMyCatLogin } from "@/lib/startMyCatLogin";
import { readWizardState } from "@/lib/wizardStorage";

export function CatAccountBanner({ stage, onVisibilityChange }: {
  stage: "step1" | "result";
  onVisibilityChange?: (visible: boolean) => void;
}) {
  const [signedIn, setSignedIn] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const visible = stage === "result" || !signedIn;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/my-cat", { cache: "no-store", signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted) setSignedIn(response.ok);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    onVisibilityChange?.(visible);
  }, [visible, onVisibilityChange]);

  async function activate(notice?: AccountPrivacyNotice) {
    if (!signedIn && !notice) {
      setNoticeOpen(true);
      return;
    }
    setNoticeOpen(false);
    setBusy(true);
    setError("");
    try {
      if (stage === "step1") await startMyCatLogin(undefined, "step1", notice);
      else await startMyCatLogin(readWizardState(), undefined, notice);
    } catch (failure) {
      if (failure instanceof AccountPrivacyNoticeRequiredError) {
        setSignedIn(false);
        setNoticeOpen(true);
      } else {
        setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해 주세요.");
      }
      setBusy(false);
    }
  }

  if (!visible) return null;

  return (
    <div className={`result-account-actions ${stage === "step1" ? "step1-account-banner" : ""}`}>
      <div className="result-account-signup-row">
        <p className="result-account-hint">
          {signedIn ? "입력한 우리 아이 정보를" : "카카오톡 간편가입으로"}<br />
          <strong>{stage === "step1" ? "다음엔 입력 없이 바로 계산하기" : "우리 아이 급여 정보 기록하기"}</strong>
        </p>
        <button type="button" className="result-account-signup" onClick={() => activate()} disabled={busy} aria-busy={busy} aria-label={signedIn ? "급여 정보 저장하기" : "카카오톡 간편 가입하기"}>
          <span className="result-account-kakao-icon" aria-hidden="true">
            {signedIn ? "저장" : (
              <svg viewBox="26 15.5 15 15" width="28" height="28" fill="#191919">
                <path d="m33.501 16.5225c-3.5788 0-6.4785 2.4812-6.4785 5.5416 0 1.9671 1.1994 3.6955 3.0067 4.6782l-.6111 2.469c-.0227.0737-.0049.1527.0438.2071.0356.0386.0842.0596.1312.0596.0406 0 .0811-.014.1151-.0439l2.6258-1.9197c.3777.0579.7667.0895 1.1654.0895 3.5773 0 6.4786-2.4813 6.4786-5.5416s-2.8997-5.5398-6.477-5.5398z" />
              </svg>
            )}
          </span>
        </button>
      </div>
      {noticeOpen && <AccountPrivacyNoticeDialog busy={busy} onCancel={() => setNoticeOpen(false)} onContinue={activate} />}
      {error && <p role="alert" className="result-account-error">{error}</p>}
    </div>
  );
}
