"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  PawPrimaryLink,
  PawSplitRow,
  PawWoodButton,
} from "@/components/design/PawButton";
import { WizardBottomBar } from "@/components/design/WizardBottomBar";
import { WizardHeader } from "@/components/design/WizardHeader";
import { FEED_CATALOG_PREFETCH_KEY } from "@/lib/feedCatalogPrefetch";
import { requestShortShareLink } from "@/lib/requestShortShareLink";
import type { SavedCat } from "@/lib/myCat";
import { CatAccountBanner } from "@/components/design/CatAccountBanner";
import { resolveShareShortId } from "@/lib/shareShortId";
import {
  decodeShareResultPayload,
  encodeShareResultPayload,
  sharePayloadToCalculatorSuccess,
} from "@/lib/shareResultPayload";
import {
  calorieIntakeComposition,
  computeCaloriesWithWizard,
  formatKcal,
  resultTaglineLines,
  statusHeadline,
  type FeedCatalogItem,
  type WizardCalorieOutput,
} from "@/lib/wizardCalories";
import type { CalculatorSuccess } from "@/lib/calculator";
import { designResource } from "@/components/design/designResourcePaths";
import {
  wizardPageColumnClass,
  wizardResultContentClass,
  wizardShellClassResult,
} from "@/components/design/wizardLayoutClasses";
import { RESULT_HERO_IMAGE } from "@/constants/resultHeroImages";
import { SESSION_SHOW_RESULT_COMPLETE_SPLASH } from "@/constants/resultNavigation";
import { DISPLAY_BUTTON, DISPLAY_TITLE } from "@/constants/displayTextSvg";
import { IMAGE_ALT, resultHeroAlt } from "@/constants/imageAlt";

const CheckCatLottie = dynamic(
  () =>
    import("@/components/design/CheckCatLottie").then((m) => ({
      default: m.CheckCatLottie,
    })),
  { ssr: false },
);

const ShareLoaderLottie = dynamic(
  () =>
    import("@/components/design/ShareLoaderLottie").then((m) => ({
      default: m.ShareLoaderLottie,
    })),
  { ssr: false },
);

const CORRECTION_LINKS = {
  1: { href: "/step1", label: "기본 정보 수정하기" },
  2: { href: "/step2", label: "체형·활동량 수정하기" },
  3: { href: "/step3", label: "급여 정보 수정하기" },
} as const;

function kcalBig(value: number, accent?: boolean) {
  const n = Math.round(value);
  return (
    <div className="flex items-end justify-center gap-0.5">
      <span
        className={`text-[1.75rem] font-bold leading-none min-[360px]:text-[2rem] ${accent ? "text-[#f8620c]" : "text-black"}`}
      >
        {n}
      </span>
      <span className="pb-1 text-base font-bold leading-none text-black">
        kcal
      </span>
    </div>
  );
}

function statusHeadlineSvg(status: CalculatorSuccess["status"]) {
  if (status === "balanced") return DISPLAY_TITLE.resultBalanced;
  if (status === "slightly_high" || status === "high") return DISPLAY_TITLE.resultHigh;
  return DISPLAY_TITLE.resultLow;
}

function CalorieIntakeDetail({ success }: { success: CalculatorSuccess }) {
  const composition = calorieIntakeComposition(success);

  if (composition.length === 0) return null;

  return (
    <div
      className="flex w-full flex-wrap justify-center gap-2"
      aria-label="섭취 구성"
    >
      {composition.map((item) => (
        <span
          key={item.label}
          className="inline-flex items-center rounded-full bg-white px-3.5 py-2 text-sm leading-none text-[#444444] shadow-[0px_4px_16px_0px_rgba(17,17,17,0.06)]"
        >
          {item.label} {formatKcal(item.calories)}
        </span>
      ))}
    </div>
  );
}

export default function ResultPage() {
  const [loadError, setLoadError] = useState<string | null>(null);
  const [output, setOutput] = useState<WizardCalorieOutput | null>(null);
  const usedPrefetchRef = useRef(false);
  /** 위저드에서 온 경우에만 true → 계산 완료 Lottie 후 결과 본문 */
  const [showCompleteSplash, setShowCompleteSplash] = useState(false);
  const resultCaptureRef = useRef<HTMLDivElement | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const shareInFlightRef = useRef(false);
  const [sharedView, setSharedView] = useState(false);
  const finishCompleteSplash = useCallback(() => {
    try {
      sessionStorage.removeItem(SESSION_SHOW_RESULT_COMPLETE_SPLASH);
    } catch {
      /* */
    }
    setShowCompleteSplash(false);
  }, []);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    const isSavedResult = params.get("myCat") === "1";
    setSharedView(params.has("sid") || params.has("s") || isSavedResult);
    if (isSavedResult) {
      usedPrefetchRef.current = true;
      const controller = new AbortController();
      fetch("/api/my-cat", { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error();
          const { profile } = await response.json() as { profile: SavedCat | null };
          if (!profile) throw new Error();
          if (!controller.signal.aborted) setOutput(profile.result);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setLoadError("저장한 결과를 불러오지 못했어요. 내 고양이에서 다시 확인해 주세요.");
          }
        });
      return () => controller.abort();
    }
    if (params.has("sid")) {
      // `sid`가 있으면 공유 모드: 실패 시에도 /api/feeds로 넘어가며 무한 로딩이 되지 않게 잠금.
      usedPrefetchRef.current = true;
      const shortId = resolveShareShortId(params.get("sid"));
      if (!shortId) {
        setLoadError(
          "공유 링크가 잘못되었거나 손상되었어요. 결과 화면에서 다시 공유해 주세요.",
        );
        return;
      }
      void (async () => {
        const controller = new AbortController();
        const timeoutMs = 15000;
        const tid = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(
            `/api/share/${encodeURIComponent(shortId)}`,
            { signal: controller.signal },
          );
          if (res.status === 503) {
            setLoadError("공유 결과를 잠시 불러올 수 없어요. 잠시 후 다시 시도해 주세요.");
            return;
          }
          if (!res.ok) {
            throw new Error("shared result not found");
          }
          const data = (await res.json()) as { encoded?: string };
          const encoded = (data.encoded ?? "").trim();
          if (!encoded) {
            throw new Error("empty shared payload");
          }
          const decoded = decodeShareResultPayload(encoded);
          if (!decoded.ok) {
            throw new Error("invalid shared payload");
          }
          setOutput(sharePayloadToCalculatorSuccess(decoded.value));
          setLoadError(null);
          usedPrefetchRef.current = true;
        } catch (e: unknown) {
          const aborted =
            e instanceof DOMException && e.name === "AbortError";
          setLoadError(
            aborted
              ? "공유 결과를 불러오는 데 시간이 너무 걸렸어요. 네트워크를 확인한 뒤 다시 시도해 주세요."
              : "공유 결과를 불러오지 못했어요. 링크를 다시 확인해 주세요.",
          );
        } finally {
          window.clearTimeout(tid);
        }
      })();
      return;
    }

    const share = params.get("s");
    if (share !== null) {
      usedPrefetchRef.current = true;
      const decoded = decodeShareResultPayload(share);
      if (decoded.ok) {
        setOutput(sharePayloadToCalculatorSuccess(decoded.value));
      } else {
        setLoadError(
          "공유 링크가 잘못되었거나 손상되었어요. 결과 화면에서 다시 공유해 주세요.",
        );
      }
      return;
    }

    const raw = sessionStorage.getItem(FEED_CATALOG_PREFETCH_KEY);
    if (!raw) return;
    try {
      const data = JSON.parse(raw) as { items?: FeedCatalogItem[] };
      sessionStorage.removeItem(FEED_CATALOG_PREFETCH_KEY);
      setOutput(computeCaloriesWithWizard(data.items ?? []));
      usedPrefetchRef.current = true;
    } catch {
      sessionStorage.removeItem(FEED_CATALOG_PREFETCH_KEY);
    }
  }, []);

  useEffect(() => {
    if (usedPrefetchRef.current) {
      return;
    }

    let cancelled = false;
    setLoadError(null);

    fetch("/api/feeds")
      .then(async (res) => {
        const data = (await res.json()) as {
          items?: FeedCatalogItem[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error ?? "사료 목록을 불러오지 못했습니다.");
        }
        return data.items ?? [];
      })
      .then((items) => {
        if (cancelled) return;
        setOutput(computeCaloriesWithWizard(items));
      })
      .catch((e: Error) => {
        if (!cancelled) setLoadError(e.message);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const success = output?.ok === true ? output : null;
  const errMsg =
    loadError ?? (output?.ok === false ? output.error : null);
  const correctionLink = output?.ok === false ? CORRECTION_LINKS[output.correctionStep] : null;

  useLayoutEffect(() => {
    if (!success) return;
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.has("s") || params.has("sid") || params.get("myCat") === "1") {
      setShowCompleteSplash(false);
      return;
    }
    try {
      setShowCompleteSplash(
        sessionStorage.getItem(SESSION_SHOW_RESULT_COMPLETE_SPLASH) === "1",
      );
    } catch {
      setShowCompleteSplash(false);
    }
  }, [success]);

  const handleShare = useCallback(async () => {
    if (!success || typeof window === "undefined") return;
    if (shareInFlightRef.current) return;
    shareInFlightRef.current = true;
    const encoded = encodeShareResultPayload(success);
    setShareBusy(true);
    setShareMessage(null);
    let shareUrl: string | null = null;
    try {
      shareUrl = await requestShortShareLink(
        encoded,
        window.location.origin,
      );
    } finally {
      shareInFlightRef.current = false;
      setShareBusy(false);
    }

    if (!shareUrl) {
      setShareMessage(
        "단축 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
      return;
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: document.title,
          text: "우리 냥이 칼로리 계산 결과를 확인해 보세요.",
          url: shareUrl,
        });
      } catch {
        /* 사용자 취소 등 */
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareMessage("단축 링크를 복사했어요.");
    } catch {
      setShareMessage("링크 복사에 실패했어요.");
    }
  }, [success]);

  const handleSaveImage = useCallback(async () => {
    if (!resultCaptureRef.current) return;
    const captureNode = resultCaptureRef.current;
    const exportPaddingX = 30;
    try {
      const { toCanvas } = await import("html-to-image");
      const pixelRatio = 2;
      const sourceCanvas = await toCanvas(captureNode, {
        cacheBust: true,
        pixelRatio,
        backgroundColor: "#ffffff",
        filter: (node) => !(node instanceof HTMLElement && node.hasAttribute("data-result-action")),
      });

      const paddingPx = exportPaddingX * pixelRatio;
      const outCanvas = document.createElement("canvas");
      outCanvas.width = sourceCanvas.width + paddingPx * 2;
      outCanvas.height = sourceCanvas.height;
      const ctx = outCanvas.getContext("2d");
      if (!ctx) throw new Error("canvas context unavailable");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      ctx.drawImage(sourceCanvas, paddingPx, 0);

      const dataUrl = outCanvas.toDataURL("image/jpeg", 0.95);
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = "our-cat-calorie-result.jpg";
      link.click();
      setSaveMessage("이미지를 저장했어요.");
    } catch {
      setSaveMessage("이미지 저장에 실패했어요. 다시 시도해 주세요.");
    }
  }, []);

  useEffect(() => {
    if (!saveMessage) return;
    const timer = setTimeout(() => setSaveMessage(null), 2000);
    return () => clearTimeout(timer);
  }, [saveMessage]);

  useEffect(() => {
    if (!shareMessage) return;
    const timer = setTimeout(() => setShareMessage(null), 2800);
    return () => clearTimeout(timer);
  }, [shareMessage]);

  const resultActions = (
    <PawSplitRow
      left={
        <PawPrimaryLink
          href="/step1"
          aria-label="다시하기"
          className="text-center"
          pawHalf="leading"
          labelSvg={DISPLAY_BUTTON.retry}
        >
          다시하기 ♧
        </PawPrimaryLink>
      }
      right={
        <PawWoodButton
          type="button"
          aria-label="공유하기"
          className="text-center"
          pawHalf="trailing"
          disabled={shareBusy}
          aria-busy={shareBusy}
          onClick={handleShare}
          labelSvg={shareBusy ? undefined : DISPLAY_BUTTON.share}
        >
          {shareBusy ? <ShareLoaderLottie size={40} /> : "공유하기 ♧"}
        </PawWoodButton>
      }
    />
  );

  return (
    <div className={wizardShellClassResult} data-clarity-mask="true">
      <div className={`${wizardPageColumnClass} ${success && !showCompleteSplash && !sharedView ? "result-account-content" : ""}`}>
        <WizardHeader
          trailing={
            success ? (
              <div className="flex h-[48px] w-[48px] shrink-0 items-center justify-center">
                {showCompleteSplash ? null : (
                  <button
                    type="button"
                    className="flex h-[48px] w-[48px] shrink-0 items-center justify-center overflow-hidden rounded-lg p-0 transition-opacity hover:opacity-80 active:opacity-60"
                    aria-label="결과 이미지 저장"
                    onClick={handleSaveImage}
                  >
                    {/* 피그마 45:1204 — 48×48 터치, 아이콘 24×24 중앙 (download-01) */}
                    {/* eslint-disable-next-line @next/next/no-img-element -- html-to-image 캡처 호환 */}
                    <img
                      src={designResource.imageDownTouchArea}
                      alt={IMAGE_ALT.saveResult}
                      width={48}
                      height={48}
                      className="block h-[48px] w-[48px] max-w-none shrink-0 object-contain"
                      decoding="async"
                    />
                  </button>
                )}
              </div>
            ) : undefined
          }
        />

        {loadError && !output ? (
          <p className="text-center text-sm text-red-600" role="alert">
            {loadError}
          </p>
        ) : null}

        {errMsg && output !== null ? (
          <p className="break-words text-center text-sm text-red-600" role="alert">
            {errMsg}
          </p>
        ) : null}

        {!output && !loadError ? (
          <p
            className="mt-8 text-center text-base text-[#555]"
            role="status"
            aria-live="polite"
          >
            결과를 불러오는 중이에요…
          </p>
        ) : null}

        {success && showCompleteSplash ? (
          <div
            className="flex min-h-[min(520px,70dvh)] w-full max-w-[min(327px,100%)] flex-col items-center justify-center gap-4 px-3 text-center min-[360px]:px-4"
            aria-busy="true"
            aria-live="polite"
          >
            <CheckCatLottie
              className="h-[140px] w-[140px] shrink-0 sm:h-[160px] sm:w-[160px]"
              onComplete={finishCompleteSplash}
            />
            <p className="text-center text-[1.875rem] leading-none text-[#111] min-[360px]:text-[2.5rem]">
              <Image
                src={DISPLAY_TITLE.resultComplete.src}
                alt={DISPLAY_TITLE.resultComplete.alt}
                width={DISPLAY_TITLE.resultComplete.width}
                height={DISPLAY_TITLE.resultComplete.height}
                className="mx-auto h-auto w-auto object-contain"
                unoptimized
                sizes="150px"
              />
            </p>
          </div>
        ) : null}

        {success && !showCompleteSplash ? (
          <div
            ref={resultCaptureRef}
            className={wizardResultContentClass}
          >
            <div className="flex w-full flex-col items-center gap-6">
              <div className="relative h-[219px] w-[176px] shrink-0 bg-transparent">
                {/* eslint-disable-next-line @next/next/no-img-element -- html-to-image 캡처 시 Next/Image 투명 WebP가 검은색으로 깨지는 이슈 방지 */}
                <img
                  src={RESULT_HERO_IMAGE[success.status]}
                  alt={resultHeroAlt(statusHeadline(success.status))}
                  width={528}
                  height={657}
                  className="h-full w-full object-contain object-bottom"
                  decoding="async"
                  fetchPriority="high"
                />
              </div>
              <div className="text-center">
                <h1 className="text-[1.875rem] leading-none text-[#111] min-[360px]:text-[2.5rem]">
                  {(() => {
                    const headlineSvg = statusHeadlineSvg(success.status);
                    return (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element -- 모바일 html-to-image 캡처 시 SVG 안정성 확보 */}
                        <img
                          src={headlineSvg.src}
                          alt={headlineSvg.alt}
                          width={headlineSvg.width}
                          height={headlineSvg.height}
                          className="mx-auto h-auto w-auto max-w-full object-contain"
                          decoding="async"
                        />
                        <span className="sr-only">{statusHeadline(success.status)}</span>
                      </>
                    );
                  })()}
                </h1>
                <p className="mt-3 text-lg leading-[1.4] text-[rgba(23,23,23,0.8)]">
                  {resultTaglineLines(success).map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </p>
              </div>

              <div className="flex w-full items-center justify-between rounded-2xl bg-white p-4 shadow-[0px_8px_32px_0px_rgba(17,17,17,0.06)]">
                <div className="flex w-[125px] flex-col items-center gap-2 text-center">
                  <p className="text-sm font-semibold leading-[1.4] text-black">
                    권장 칼로리
                  </p>
                  {kcalBig(success.recommendedCalories)}
                </div>
                <div
                  className="h-8 w-px shrink-0 bg-[rgba(23,23,23,0.1)]"
                  aria-hidden
                />
                <div className="flex w-[125px] flex-col items-center gap-2 text-center">
                  <p className="text-sm font-semibold leading-[1.4] text-black">
                    급여 칼로리
                  </p>
                  {kcalBig(success.totalCalories, true)}
                </div>
              </div>
              <CalorieIntakeDetail success={success} />
            </div>

            {!sharedView && (
              <div className="result-account-secondary" data-result-action>
                {resultActions}
              </div>
            )}

            <div className="w-full rounded-lg bg-[#f5f1ed] p-4 text-sm">
              <p className="font-bold leading-[1.4] text-[#171717]">
                계산 결과 가이드
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-[rgba(23,23,23,0.8)]">
                <li>
                  <span
                    className={
                      success.diffPercent <= -15
                        ? "font-semibold text-[#f8620c]"
                        : undefined
                    }
                  >
                    -15% 이하: 급여량을 늘려야 해요!
                  </span>
                </li>
                <li>
                  <span
                    className={
                      success.diffPercent > -15 && success.diffPercent < -5
                        ? "font-semibold text-[#f8620c]"
                        : undefined
                    }
                  >
                    -5% ~ -15%: 조금 더 늘려보세요.
                  </span>
                </li>
                <li>
                  <span
                    className={
                      success.diffPercent >= -5 && success.diffPercent <= 5
                        ? "font-semibold text-[#f8620c]"
                        : undefined
                    }
                  >
                    -5% ~ +5%: 지금 급여량이 적당해요.
                  </span>
                </li>
                <li>
                  <span
                    className={
                      success.diffPercent > 5 && success.diffPercent <= 15
                        ? "font-semibold text-[#f8620c]"
                        : undefined
                    }
                  >
                    +5% ~ +15%: 조금만 줄여보세요.
                  </span>
                </li>
                <li>
                  <span
                    className={
                      success.diffPercent > 15
                        ? "font-semibold text-[#f8620c]"
                        : undefined
                    }
                  >
                    +15% 이상: 급여량 조정이 필요해요.
                  </span>
                </li>
              </ul>
            </div>

          </div>
        ) : null}
      </div>

      {saveMessage || shareMessage ? (
        <div
          role="status"
          style={success && !sharedView ? { bottom: "calc(9rem + env(safe-area-inset-bottom, 0px))" } : undefined}
          className="pointer-events-none fixed bottom-[calc(7.25rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[25] w-[min(100%-32px,280px)] -translate-x-1/2 rounded-xl border border-[#dedee0] bg-white px-3 py-2 text-center text-xs font-medium text-[#6f4425] shadow-[0px_8px_24px_rgba(17,17,17,0.12)]"
        >
          {saveMessage ?? shareMessage}
        </div>
      ) : null}

      {correctionLink ? (
        <WizardBottomBar>
          <PawPrimaryLink href={correctionLink.href} className="text-center">
            {correctionLink.label}
          </PawPrimaryLink>
        </WizardBottomBar>
      ) : null}

      {success && !showCompleteSplash && sharedView ? (
        <WizardBottomBar>{resultActions}</WizardBottomBar>
      ) : null}

      {success && !showCompleteSplash && !sharedView ? (
        <CatAccountBanner stage="result" />
      ) : null}
    </div>
  );
}
