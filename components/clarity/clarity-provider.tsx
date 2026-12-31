"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { onTrack } from "@/lib/analytics/track";
import { CLARITY_PROJECT_ID, onConsent, readConsent, type Consent } from "@/lib/clarity/consent";
import { clarityEvent, setClaritySink } from "@/lib/clarity/event";
import { FROM_TRACK } from "@/lib/clarity/policy";
import type { Recorder } from "@/lib/clarity/recorder";

const ConsentBanner = dynamic(() => import("./consent-banner").then((m) => m.ConsentBanner), { ssr: false });

let recorder: Recorder | null = null;

/** بعد اكتمال الصفحة وخمول المتصفح، كي لا يزاحم تحميلها. */
function whenIdle(run: () => void) {
  let cancelled = false;
  const go = () => !cancelled && run();
  const idle = () => (window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 4000 }) : setTimeout(go, 1500));
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", idle);
  };
}

/** أول لمسة أو تمرير أو كتابة. شريط يظهر قبلها يُحسب «أكبر عنصر» ويرفع LCP نحو ثانيتين. */
const GESTURES = ["pointerdown", "keydown", "scroll"] as const;
function afterGesture(run: () => void) {
  let timer: number | undefined;
  const drop = () => GESTURES.forEach((name) => window.removeEventListener(name, go, true));
  const go = () => {
    drop();
    timer = window.setTimeout(run, 800); // كي لا يظهر تحت الإصبع أثناء النقر.
  };
  GESTURES.forEach((name) => window.addEventListener(name, go, { capture: true, passive: true }));
  return () => {
    drop();
    window.clearTimeout(timer);
  };
}

const inNativeApp = () =>
  (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;

/** بلا NEXT_PUBLIC_CLARITY_PROJECT_ID لا يوجد شريط ولا تتبّع. */
export function ClarityProvider() {
  return CLARITY_PROJECT_ID ? <Enabled projectId={CLARITY_PROJECT_ID} /> : null;
}

function Enabled({ projectId }: { projectId: string }) {
  const { profile, loading } = useAuth();
  const path = usePathname();
  const [consent, setConsent] = useState<Consent | "unknown">("unknown");
  // حسابات الإدارة لا تُسجَّل: ترى بيانات الآخرين، وتشوّه الأرقام.
  // «loading» يعود أثناء الدخول؛ لا نوقف التسجيل من أجله.
  const [ready, setReady] = useState(false);
  useEffect(() => { if (!loading) setReady(true); }, [loading]);
  const [engaged, setEngaged] = useState(false);
  useEffect(() => afterGesture(() => setEngaged(true)), []);
  const visitor = ready && profile?.isAdmin !== true;
  const record = visitor && consent === "granted";

  useEffect(() => {
    if (inNativeApp()) return;
    const sync = () => setConsent(readConsent());
    const cancel = whenIdle(sync);
    const off = onConsent(sync);
    return () => {
      cancel();
      off();
    };
  }, []);

  useEffect(() => {
    if (!record) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    void import("@/lib/clarity/recorder").then(({ createRecorder }) => {
      if (cancelled) return;
      // واحد لعمر الصفحة: يعترض التنقل مرة واحدة فقط.
      recorder ??= createRecorder(window, projectId);
      const current = recorder;
      setClaritySink(current.emit);
      current.allow();
      const off = onTrack((name) => {
        if (Object.prototype.hasOwnProperty.call(FROM_TRACK, name)) clarityEvent(FROM_TRACK[name]);
      });
      stop = () => {
        off();
        setClaritySink(null);
        current.revoke();
      };
    }).catch(() => { /* فشل تحميل الجزء: الموقع يعمل بلا تسجيل. */ });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [record, projectId]);

  if (!visitor || !engaged || consent !== null || path.startsWith("/admin")) return null;
  return <ConsentBanner />;
}
