"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { WizardHeader } from "@/components/design/WizardHeader";
import { wizardHeaderOffsetClass } from "@/components/design/wizardLayoutClasses";
import { accountProviderName, type AccountProvider } from "@/lib/accountProvider";
import type { SavedCat } from "@/lib/myCat";
import { AccountPrivacyNoticeDialog } from "@/components/privacy/AccountPrivacyNoticeDialog";
import type { AccountPrivacyNotice } from "@/lib/privacy";
import { startMyCatLogin } from "@/lib/startMyCatLogin";
import { formatKcal } from "@/lib/wizardCalories";
import { clearWizardState, writeWizardState } from "@/lib/wizardStorage";

const messages: Record<string, string> = {
  saved: "고양이 정보와 계산 결과를 저장했어요.",
  cancelled: "로그인이 취소됐어요. 입력한 결과로 돌아가 다시 저장할 수 있어요.",
  "login-failed": "로그인을 완료하지 못했어요. 결과로 돌아가 다시 시도해 주세요.",
  "save-failed": "로그인은 완료됐지만 계산 결과를 저장하지 못했어요. 결과로 돌아가 다시 시도해 주세요.",
};

const actionClass = "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#6f4425] px-4 py-2 text-sm font-semibold text-[#6f4425] disabled:opacity-60";

export default function MyCatView() {
  const router = useRouter();
  const [profile, setProfile] = useState<SavedCat | null>(null);
  const [state, setState] = useState<"loading" | "guest" | "signed-in" | "error">("loading");
  const [notice, setNotice] = useState("");
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [provider, setProvider] = useState<AccountProvider>("kakao");
  const [busy, setBusy] = useState(false);
  const [confirmWithdrawal, setConfirmWithdrawal] = useState(false);
  const [returnToResult, setReturnToResult] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status") ?? "";
    if (status === "privacy-required") {
      setProvider(params.get("provider") === "google" ? "google" : "kakao");
      setNoticeOpen(true);
    } else if (Object.hasOwn(messages, status)) {
      setNotice(messages[status]);
      setReturnToResult(status !== "saved");
      window.history.replaceState(window.history.state, "", "/my-cat");
    }

    const controller = new AbortController();
    fetch("/api/my-cat", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) {
          const data = await response.json() as { googleEnabled?: boolean };
          setGoogleEnabled(data.googleEnabled === true);
          setState("guest");
        } else if (response.ok) {
          const data = await response.json() as { profile: SavedCat | null; provider: AccountProvider; googleEnabled?: boolean };
          setProvider(data.provider ?? "kakao");
          setGoogleEnabled(data.googleEnabled === true);
          setProfile(data.profile);
          setState("signed-in");
        } else {
          setState("error");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setState("error");
      });
    return () => controller.abort();
  }, []);

  async function login(selectedProvider: AccountProvider, notice?: AccountPrivacyNotice, completePrivacy = false) {
    setNoticeOpen(false);
    if (completePrivacy) window.history.replaceState(window.history.state, "", "/my-cat");
    setBusy(true);
    try {
      await startMyCatLogin(undefined, undefined, notice, completePrivacy, selectedProvider);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "로그인에 실패했어요.");
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      const response = await fetch("/api/my-cat", { method: "DELETE" });
      if (!response.ok) throw new Error();
      const cleared = clearWizardState();
      setProfile(null);
      setState("guest");
      setNotice(cleared ? "로그아웃했어요." : "로그아웃했어요. 이 기기의 계산 입력값은 브라우저 설정에서 삭제해 주세요.");
    } catch {
      setNotice("로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    setBusy(true);
    try {
      const response = await fetch("/api/my-cat/withdraw", { method: "POST" });
      if (!response.ok) throw new Error();
      const cleared = clearWizardState();
      setProfile(null);
      setState("guest");
      setConfirmWithdrawal(false);
      setNotice(cleared ? (provider === "kakao" ? "회원 탈퇴와 카카오 연결 해제가 완료됐어요." : "회원 탈퇴가 완료됐어요.") : "탈퇴했어요. 이 기기의 계산 입력값은 브라우저 설정에서 삭제해 주세요.");
    } catch {
      setNotice("회원 탈퇴를 완료하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  function restore() {
    if (!profile) return;
    if (!writeWizardState(profile.wizard)) {
      setNotice("이 브라우저에 입력 정보를 불러오지 못했어요. 저장 설정을 확인해 주세요.");
      return;
    }
    router.push("/step1");
  }

  return (
    <main className="min-h-dvh bg-[#fffcf9] text-[#111]">
      <WizardHeader />
      <div className={`mx-auto max-w-md px-5 pb-10 ${wizardHeaderOffsetClass}`}>
        <h1 className="mb-5 pt-6 text-2xl font-bold">내 고양이</h1>
        {notice && <p role="status" className="mb-4 rounded-xl bg-[#f5f1ed] p-3 text-sm">{notice}</p>}
        {state === "loading" && <p role="status">저장한 정보를 확인하는 중이에요.</p>}
        {state === "error" && <p role="alert">저장한 정보를 불러올 수 없어요. 잠시 후 다시 접속해 주세요.</p>}
        {state === "guest" && (
          <div className="space-y-2">
            <button type="button" className={`${actionClass} w-full border-[#fee500] bg-[#fee500] text-black`} onClick={() => void login("kakao")} disabled={busy}>
              카카오로 로그인
            </button>
            {googleEnabled && <button type="button" className={`${actionClass} w-full border-[#dadce0] bg-white text-[#1f1f1f]`} onClick={() => void login("google")} disabled={busy}>
              Google로 로그인
            </button>}
          </div>
        )}
        {state === "guest" && noticeOpen && (
          <AccountPrivacyNoticeDialog provider={provider} busy={busy} onCancel={() => {
            setNoticeOpen(false);
            window.history.replaceState(window.history.state, "", "/my-cat");
          }} onContinue={(notice) => login(provider, notice, true)} />
        )}
        {state === "signed-in" && (
          <div className="space-y-4" data-clarity-mask="true">
            <p className="text-sm text-[#555]">{accountProviderName(provider)} 계정으로 로그인했어요.</p>
            {profile ? (
              <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
                <h2 className="text-xl font-bold">{profile.wizard.step1.name}</h2>
                <dl className="space-y-2 text-sm">
                  <div><dt className="inline font-medium">체중 </dt><dd className="inline">{profile.wizard.step1.weight} kg</dd></div>
                  {profile.wizard.step1.breed && <div><dt className="inline font-medium">품종 </dt><dd className="inline">{profile.wizard.step1.breed}</dd></div>}
                  <div><dt className="inline font-medium">저장한 하루 권장 열량 </dt><dd className="inline">{formatKcal(profile.result.recommendedCalories)}</dd></div>
                  <div><dt className="inline font-medium">저장한 하루 급여 열량 </dt><dd className="inline">{formatKcal(profile.result.totalCalories)}</dd></div>
                </dl>
                <div className="flex flex-wrap gap-2">
                  <Link className={actionClass} href="/result?myCat=1">저장한 결과 보기</Link>
                  <button type="button" className={actionClass} onClick={restore}>정보 불러와 다시 계산하기</button>
                </div>
              </section>
            ) : <p>저장한 고양이가 없어요. 급여량을 계산한 뒤 결과 화면에서 급여 정보를 기록해 주세요.</p>}
            <button type="button" className={actionClass} disabled={busy} onClick={logout}>로그아웃</button>
            <div className="border-t border-[#e5ddd5] pt-4">
              {confirmWithdrawal ? (
                <section className="space-y-3 rounded-xl bg-white p-4" aria-label="회원 탈퇴 확인">
                  <h2 className="font-bold">회원 탈퇴하시겠어요?</h2>
                  <p className="text-sm text-[#555]">{provider === "kakao" ? "카카오 연결이 해제되고 " : ""}저장된 고양이 정보와 급여 기록이 삭제돼요. 삭제한 정보는 복구할 수 없어요.</p>
                  {provider === "google" && <p className="text-xs text-[#555]">Google 계정 연결은 <a className="underline" href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">Google 계정 설정</a>에서 관리할 수 있어요.</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={actionClass} disabled={busy} onClick={() => setConfirmWithdrawal(false)}>취소</button>
                    <button type="button" className="min-h-11 rounded-xl bg-[#a82d2d] px-4 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} onClick={withdraw}>탈퇴하기</button>
                  </div>
                </section>
              ) : (
                <button type="button" className="min-h-11 text-sm text-[#8e3636] underline" disabled={busy} onClick={() => setConfirmWithdrawal(true)}>{provider === "kakao" ? "회원 탈퇴 및 카카오 연결 해제" : "회원 탈퇴"}</button>
              )}
            </div>
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-4">
          {returnToResult && <Link href="/result" className="underline">계산 결과로 돌아가기</Link>}
          <Link href="/" className="underline">홈으로</Link>
          <a href="/privacy" className="underline">개인정보처리방침</a>
          <a href="/privacy#cookie-settings" className="underline">개인정보 설정</a>
        </div>
      </div>
    </main>
  );
}
