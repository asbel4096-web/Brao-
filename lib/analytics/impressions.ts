import { onAnalyticsSession, track } from "./track";

type Delay = (fn: () => void, ms: number) => () => void;

/** ظهور البطاقة: ثانية متصلة على الشاشة، مرة واحدة في الجلسة لكل إعلان. */
export function createImpressionLog(delay: Delay) {
  const reported = new Set<string>();
  return {
    reset: () => reported.clear(),
    watch(listingId: string) {
      let cancel: (() => void) | null = null;
      return {
        visible(on: boolean) {
          if (!on) {
            cancel?.();
            cancel = null;
            return;
          }
          if (cancel || reported.has(listingId)) return;
          cancel = delay(() => {
            cancel = null;
            if (reported.has(listingId)) return;
            reported.add(listingId);
            track("listing_impression", { listingId });
          }, 1000);
        },
      };
    },
  };
}

export const impressions = createImpressionLog((fn, ms) => {
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
});

onAnalyticsSession(impressions.reset);
