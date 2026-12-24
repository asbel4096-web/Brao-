"use client";

import { useEffect, type RefObject } from "react";
import { impressions } from "@/lib/analytics/impressions";

/** يسجّل ظهور البطاقة عندما يكون نصفها على الأقل ظاهراً مدة ثانية. */
export function useImpression(ref: RefObject<HTMLElement | null>, listingId: string) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const card = impressions.watch(listingId);
    let inView = false;
    const update = () => card.visible(inView && document.visibilityState === "visible");
    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[entries.length - 1].intersectionRatio >= 0.5;
        update();
      },
      { threshold: [0, 0.5] },
    );
    observer.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      card.visible(false);
    };
  }, [ref, listingId]);
}
