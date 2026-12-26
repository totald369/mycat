"use client";

import { useEffect, useRef, useState } from "react";
import { accountProviderName, type AccountProvider } from "@/lib/accountProvider";
import { accountPrivacyVersion, type AccountPrivacyNotice } from "@/lib/privacy";

export function AccountPrivacyNoticeDialog({ provider, busy, onCancel, onContinue }: {
  provider: AccountProvider;
  busy: boolean;
  onCancel: () => void;
  onContinue: (notice: AccountPrivacyNotice) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  return (
    <dialog ref={ref} onCancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }}
      aria-labelledby="account-privacy-title"
      className="m-auto w-[min(343px,calc(100%-32px))] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-3xl bg-white p-6 text-[#171717] shadow-xl backdrop:bg-black/40">
      <h2 id="account-privacy-title" className="text-xl font-bold">{accountProviderName(provider)} 간편가입 안내</h2>
      <p className="mt-3 text-sm leading-relaxed text-[#555]">우리 아이 정보를 저장하고 다음에 바로 불러올 수 있어요.</p>
      <dl className="mt-4 space-y-3 rounded-xl bg-[#f5f1ed] p-4 text-sm">
        <div><dt className="font-semibold">처리 항목</dt><dd className="mt-1 text-[#555]">{provider === "google" ? "Google 계정 식별자 (이메일은 저장하지 않음)" : "카카오 회원번호"}, 저장하기로 선택한 고양이 정보 및 급여량 계산 결과</dd></div>
        <div><dt className="font-semibold">이용 목적 및 보유 기간</dt><dd className="mt-1 text-[#555]">회원 식별, 급여 기록 및 재사용. 회원 탈퇴{provider === "kakao" ? " 또는 카카오 연결 해제" : ""}까지 보관</dd></div>
        <div><dt className="font-semibold">국외 처리</dt><dd className="mt-1 text-[#555]">미국의 Vercel 및 Upstash 서버에서 로그인·저장 기능을 처리해요.</dd></div>
      </dl>
      <a href="/privacy" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-[#6f4425] underline">개인정보처리방침 자세히 보기</a>
      <label className="mt-4 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={ageConfirmed} onChange={(event) => setAgeConfirmed(event.target.checked)} className="mt-1 size-4" />
        <span>만 14세 이상이며 개인정보 처리 안내를 확인했어요.</span>
      </label>
      <p className="mt-2 text-xs text-[#555]">가입하지 않아도 급여량 계산을 이용할 수 있어요.</p>
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="min-h-12 flex-1 rounded-xl border border-[#d9d9d9] text-sm font-semibold text-[#555]">취소</button>
        <button type="button" disabled={!ageConfirmed || busy} onClick={() => onContinue({ version: accountPrivacyVersion(provider), ageConfirmed: true })}
          className={`min-h-12 flex-1 rounded-xl ${provider === "kakao" ? "bg-[#fee500] text-[#191919]" : "bg-[#f8620c] text-white"} px-2 text-sm font-bold disabled:opacity-50`}>가입 완료</button>
      </div>
    </dialog>
  );
}
