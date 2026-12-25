import type { Viewport } from "next";
import { Suspense } from "react";
import localFont from "next/font/local";
import { buildRootMetadata } from "@/lib/seo";
import { PrivacyAnalytics } from "@/components/privacy/PrivacyAnalytics";
import { WizardShellBackground } from "@/components/design/WizardShellBackground";
import { ScrollToTopOnNavigate } from "@/components/navigation/ScrollToTopOnNavigate";
import "./globals.css";

/** Pretendard subset woff2 — UI에 쓰는 굵기만 (피그마와 동일 스택, next/font로 FOIT 완화) */
const pretendard = localFont({
  src: [
    {
      path: "../fonts/pretendard/Pretendard-Regular.subset.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/pretendard/Pretendard-Medium.subset.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../fonts/pretendard/Pretendard-SemiBold.subset.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../fonts/pretendard/Pretendard-Bold.subset.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-pretendard",
  display: "swap",
  /** 여러 서브셋 preload는 초기 대역폭·우선순위 경쟁을 키움 — swap으로 시스템 폰트 먼저 표시 */
  preload: false,
  /** 폰트 교체 시 글리프 크기 차이로 인한 CLS 완화 */
  adjustFontFallback: "Arial",
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Apple SD Gothic Neo",
    "Malgun Gothic",
    "sans-serif",
  ],
});

/** 최소 레이아웃 기준 320px 폭(논리 CSS px) — 모바일 퍼스트 대응 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f8f5f2",
};

export const metadata = buildRootMetadata();

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={pretendard.variable}>
      <body className="font-sans antialiased">
        <WizardShellBackground />
        <ScrollToTopOnNavigate />
        {children}
        <Suspense fallback={null}><PrivacyAnalytics /></Suspense>
      </body>
    </html>
  );
}
