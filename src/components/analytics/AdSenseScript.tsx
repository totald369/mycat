"use client";

import { ADSENSE_SCRIPT_SRC } from "@/constants/googleAdSense";

export function loadNonPersonalizedAdSense() {
  if (document.getElementById("mycat-ads")) return;
  const w = window as Window & {
    adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number };
  };
  w.adsbygoogle = w.adsbygoogle || [];
  w.adsbygoogle.requestNonPersonalizedAds = 1;
  const script = document.createElement("script");
  script.id = "mycat-ads";
  script.async = true;
  script.src = ADSENSE_SCRIPT_SRC;
  script.crossOrigin = "anonymous";
  script.referrerPolicy = "no-referrer";
  document.head.appendChild(script);
}
