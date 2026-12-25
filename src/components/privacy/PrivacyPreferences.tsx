"use client";

import { useEffect, useState } from "react";
import { PRIVACY_PREFERENCES_KEY, PRIVACY_VERSION, parsePrivacyPreferences } from "@/lib/privacy";

const button = "min-h-11 rounded-xl px-4 py-2 text-sm font-semibold";

function removeOptionalCookies(analytics: boolean, advertising: boolean) {
  const analysisCookie = /^(?:_ga(?:_|$)|_gid$|_gat(?:_|$)|_clck$|_clsk$)/;
  const adCookie = /^(?:__gads$|__gpi$|__eoi$)/;
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.split("=")[0].trim();
    if (!(!analytics && analysisCookie.test(name)) && !(!advertising && adCookie.test(name))) continue;
    document.cookie = name + "=; Max-Age=0; Path=/";
    document.cookie = name + "=; Max-Age=0; Path=/; Domain=" + location.hostname;
    if (location.hostname.endsWith("meowdiet.com")) {
      document.cookie = name + "=; Max-Age=0; Path=/; Domain=.meowdiet.com";
    }
  }
}

export function PrivacyPreferences({ compact = false }: { compact?: boolean }) {
  const [ready, setReady] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);
  const [chosen, setChosen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const prefs = parsePrivacyPreferences(localStorage.getItem(PRIVACY_PREFERENCES_KEY));
      if (prefs) {
        setChosen(true);
        setAnalytics(prefs.analytics);
        setAdvertising(prefs.advertising);
      }
    } catch { /* 선택을 저장할 수 없는 기기에서는 선택적 태그를 로드하지 않습니다. */ }
    setReady(true);
  }, []);

  function save(nextAnalytics: boolean, nextAdvertising: boolean) {
    try {
      localStorage.setItem(PRIVACY_PREFERENCES_KEY, JSON.stringify({
        version: PRIVACY_VERSION, analytics: nextAnalytics, advertising: nextAdvertising,
      }));
      if (!nextAnalytics || !nextAdvertising) removeOptionalCookies(nextAnalytics, nextAdvertising);
      // Full navigation stops any third-party scripts already running on this document.
      window.location.reload();
    } catch {
      setError("이 브라우저에서 선택을 저장할 수 없어요. 브라우저의 쿠키 및 사이트 데이터 설정을 확인해 주세요.");
    }
  }

  if (!ready || (compact && chosen)) return null;

  return (
    <section aria-label="개인정보 및 쿠키 설정" className={compact
      ? "fixed bottom-4 left-1/2 z-30 w-[min(343px,calc(100%-32px))] -translate-x-1/2 rounded-2xl border border-[#e8e4df] bg-white p-4 shadow-lg"
      : "rounded-2xl border border-[#e8e4df] bg-white p-4"}>
      <h2 className="text-base font-bold">개인정보 및 쿠키 설정</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#555]">
        필수 저장 기능은 계산과 로그인에 사용해요. 서비스 분석과 광고는 선택할 수 있어요.
      </p>
      {!compact && (
        <div className="my-4 space-y-3 text-sm">
          <label className="flex gap-3">
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} />
            <span><strong>서비스 분석 (선택)</strong><br />Google Analytics·Microsoft Clarity를 통한 이용 통계 및 화면 개선</span>
          </label>
          <label className="flex gap-3">
            <input type="checkbox" checked={advertising} onChange={(e) => setAdvertising(e.target.checked)} />
            <span><strong>광고 (선택)</strong><br />Google AdSense의 콘텐츠 기반 광고 및 광고 측정</span>
          </label>
        </div>
      )}
      {!compact && <p className="text-xs text-[#555]">선택 시 이용 정보가 미국 등 해외 처리시설로 이전될 수 있어요. <a href="#international-transfer" className="underline">국외 이전 세부 안내</a></p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => save(false, false)} className={button + " flex-1 border border-[#6f4425] text-[#6f4425]"}>필수만 허용</button>
        {compact ? (
          <a href="/privacy#cookie-settings" className={button + " flex-1 bg-[#f5f1ed] text-center text-[#6f4425]"}>설정하기</a>
        ) : (
          <button type="button" onClick={() => save(analytics, advertising)} className={button + " flex-1 bg-[#f8620c] text-white"}>선택 저장</button>
        )}
      </div>
      {compact && <a href="/privacy" className="mt-3 block text-xs text-[#555] underline">개인정보처리방침</a>}
      {error && <p role="alert" className="mt-2 text-sm text-[#b42318]">{error}</p>}
    </section>
  );
}
