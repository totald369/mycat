"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GA_MEASUREMENT_ID } from "@/constants/googleAnalytics";
import { CLARITY_PROJECT_ID } from "@/constants/microsoftClarity";
import { loadNonPersonalizedAdSense } from "@/components/analytics/AdSenseScript";
import { allowsAdvertising, allowsAnalytics, parsePrivacyPreferences, PRIVACY_PREFERENCES_KEY } from "@/lib/privacy";
import { PrivacyPreferences } from "./PrivacyPreferences";

type TrackingWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[][] };
};

function addScript(id: string, src: string) {
  if (document.getElementById(id)) return;
  const script = document.createElement("script");
  script.id = id;
  script.async = true;
  script.src = src;
  script.crossOrigin = "anonymous";
  script.referrerPolicy = "no-referrer";
  document.head.appendChild(script);
}

export function PrivacyAnalytics() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams?.toString() ?? "";
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    if (!pathname) return;
    const query = window.location.search;
    let prefs = null;
    try { prefs = parsePrivacyPreferences(localStorage.getItem(PRIVACY_PREFERENCES_KEY)); } catch { /* fail closed */ }
    setShowPrompt(!prefs && pathname === "/");
    const analytics = Boolean(prefs?.analytics && allowsAnalytics(pathname, query));
    const ads = Boolean(prefs?.advertising && allowsAdvertising(pathname, query));
    const runningAnalytics = !!document.getElementById("mycat-ga") || !!document.getElementById("mycat-clarity");
    const runningAds = !!document.getElementById("mycat-ads");
    if ((!analytics && runningAnalytics) || (!ads && runningAds)) {
      // Scripts persist across Next.js client routes. Reload without them on a restricted route.
      window.location.reload();
      return;
    }

    const w = window as TrackingWindow;
    if (analytics || ads) {
      if (!w.gtag) {
        w.dataLayer = w.dataLayer || [];
        // Preserve the arguments object expected by the Google tag bootstrap.
        // eslint-disable-next-line prefer-rest-params
        w.gtag = function () { w.dataLayer!.push(arguments); };
        w.gtag("consent", "default", {
          analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied",
        });
      }
      w.gtag("consent", "update", {
        analytics_storage: analytics ? "granted" : "denied",
        ad_storage: ads && runningAds ? "granted" : "denied",
        ad_user_data: "denied", ad_personalization: "denied",
      });
    }
    if (analytics) {
      const location = window.location.origin + pathname;
      if (!runningAnalytics) {
        w.gtag!("js", new Date());
        w.gtag!("config", GA_MEASUREMENT_ID, {
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          page_location: location,
          page_referrer: "",
        });
        addScript("mycat-ga", "https://www.googletagmanager.com/gtag/js?id=" + GA_MEASUREMENT_ID);
        const clarity = ((...args: unknown[]) => { (clarity.q ||= []).push(args); }) as NonNullable<TrackingWindow["clarity"]>;
        w.clarity = w.clarity || clarity;
        w.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
        addScript("mycat-clarity", "https://www.clarity.ms/tag/" + CLARITY_PROJECT_ID);
      }
      w.gtag!("event", "page_view", { page_location: location, page_referrer: "", page_title: document.title });
    }
    const controller = new AbortController();
    if (ads && !runningAds) {
      fetch("/api/privacy/advertising", { cache: "no-store", signal: controller.signal })
        .then((response) => response.ok ? response.json() : null)
        .then((region) => {
          if (controller.signal.aborted || region?.allowed !== true ||
              !allowsAdvertising(window.location.pathname, window.location.search)) return;
          w.gtag?.("consent", "update", { ad_storage: "granted", ad_user_data: "denied", ad_personalization: "denied" });
          loadNonPersonalizedAdSense();
        })
        .catch(() => {});
    }

    function enforceNavigation(event: MouseEvent) {
      if (!analytics && !ads) return;
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!anchor || anchor.target || anchor.hasAttribute("download")) return;
      const target = new URL(anchor.href, window.location.href);
      if (target.origin !== window.location.origin) return;
      if ((analytics && !allowsAnalytics(target.pathname, target.search)) ||
          (ads && !allowsAdvertising(target.pathname, target.search))) {
        event.preventDefault();
        event.stopPropagation();
        window.location.assign(target.href);
      }
    }
    function preferencesChanged(event: StorageEvent) {
      if (event.key === PRIVACY_PREFERENCES_KEY || event.key === null) window.location.reload();
    }
    document.addEventListener("click", enforceNavigation, true);
    window.addEventListener("storage", preferencesChanged);
    return () => {
      controller.abort();
      document.removeEventListener("click", enforceNavigation, true);
      window.removeEventListener("storage", preferencesChanged);
    };
  }, [pathname, search]);

  return showPrompt ? <PrivacyPreferences compact /> : null;
}
