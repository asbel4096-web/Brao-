/** قرار الزائر بشأن تسجيل الجلسات. بلا قرار = لا تتبّع. */
const KEY = "bratsho:session-replay-consent";
const CHANGED = "bratsho:session-replay-consent";

export type Consent = "granted" | "denied" | null;

export const CLARITY_PROJECT_ID = /^[a-z0-9]{6,20}$/i.exec(process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID ?? "")?.[0] ?? null;

/** إشارة المتصفح «لا تشارك بياناتي» (Global Privacy Control) رفضٌ مسبق. */
export const privacySignal = () => (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

export function readConsent(): Consent {
  if (privacySignal()) return "denied";
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return "denied"; // التخزين محظور: لا يمكن حفظ قراره، فلا نسأله ولا نتتبّعه.
  }
}

export function writeConsent(value: "granted" | "denied") {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    /* التخزين محظور */
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** يشمل تغيير القرار في لسان آخر. */
export function onConsent(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", listener);
  };
}
