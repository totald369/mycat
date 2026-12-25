"use client";

import { useState } from "react";
import { clearWizardState } from "@/lib/wizardStorage";

export function ClearCalculatorData() {
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="mt-4 rounded-xl border border-[#e8e4df] p-4">
      <p className="text-sm text-[#555]">이 브라우저에 보관된 계산 입력값을 지울 수 있어요. 회원 계정에 저장한 급여 정보는 계정에서 관리할 수 있어요.</p>
      {confirming ? (
        <div className="mt-3 space-y-2">
          <p className="text-sm font-semibold">이 기기의 계산 입력 정보를 삭제할까요?</p>
          <div className="flex gap-2">
            <button type="button" className="min-h-11 rounded-xl border border-[#d9d9d9] px-4 text-sm" onClick={() => setConfirming(false)}>취소</button>
            <button type="button" className="min-h-11 rounded-xl bg-[#b42318] px-4 text-sm font-semibold text-white"
              onClick={() => { setMessage(clearWizardState() ? "이 기기의 계산 정보를 삭제했어요." : "삭제하지 못했어요. 브라우저 설정을 확인해 주세요."); setConfirming(false); }}>삭제하기</button>
          </div>
        </div>
      ) : (
        <button type="button" className="mt-3 min-h-11 rounded-xl border border-[#6f4425] px-4 text-sm font-semibold text-[#6f4425]" onClick={() => setConfirming(true)}>이 기기 계산 정보 삭제</button>
      )}
      {message && <p role="status" className="mt-2 text-sm">{message}</p>}
    </div>
  );
}
