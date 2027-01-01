"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useFeatureFlag } from "@/hooks/features/use-feature-flag";
import type { Dashboard, Row } from "@/lib/merchant/dashboard";
import { actionError, fetchDashboard, runAction } from "@/lib/merchant/dashboard-client";

/** Both flags, or staff who try it before it opens. */
export function useDashboardOpen(): boolean {
  const { isAdmin } = useAuth();
  const merchants = useFeatureFlag("unified_merchant"), dashboard = useFeatureFlag("merchant_dashboard");
  return (merchants && dashboard) || isAdmin === true;
}

/** Older than this, the figures are read again when the seller comes back to them. */
const FRESH_MS = 2 * 60_000;
/** A write waits for the connection without an end; the buttons must not. */
const ANSWER_MS = 15_000;
const late = () => new Promise<"late">((done) => setTimeout(() => done("late"), ANSWER_MS));
/** Of the last account only: nobody is shown the store of whoever used this browser before. */
let kept: { uid: string; value: Dashboard; at: number } | null = null;

interface State { uid: string | null; value: Dashboard | null; loading: boolean; failed: boolean; stale: boolean }

/** `failed`: nothing to show. `stale`: the last answer is shown, and a newer one did not come. */
export function useDashboard(uid: string | null) {
  const toast = useToast();
  const start = useCallback((u: string | null): State => {
    const value = u && kept?.uid === u ? kept.value : null;
    return { uid: u, value, loading: u !== null && !value, failed: false, stale: false };
  }, []);
  const [s, set] = useState<State>(() => start(uid));
  const [busy, setBusy] = useState<string | null>(null);
  const run = useRef(0), acting = useRef(false), current = useRef(uid);
  current.current = uid;

  const reload = useCallback(async () => {
    if (!uid) return;
    const mine = ++run.current;
    set((x) => ({ ...(x.uid === uid ? x : start(uid)), loading: true }));
    const answer = await fetchDashboard().then((value) => ({ value }), () => null);
    if (run.current !== mine || current.current !== uid) return;
    if (answer) kept = { uid, value: answer.value, at: Date.now() };
    set((x) => answer ? { uid, value: answer.value, loading: false, failed: false, stale: false }
      : { uid, value: x.value, loading: false, failed: !x.value, stale: !!x.value });
  }, [uid, start]);

  useEffect(() => {
    set(start(uid));
    if (!uid) return;
    const old = () => kept?.uid !== uid || Date.now() - kept.at > FRESH_MS;
    if (old()) void reload();
    const back = () => { if (document.visibilityState === "visible" && old()) void reload(); };
    document.addEventListener("visibilitychange", back);
    return () => {
      run.current++;
      document.removeEventListener("visibilitychange", back);
    };
  }, [uid, start, reload]);

  const act = useCallback(async (r: Row, action: string) => {
    // Two quick presses come before the button is disabled.
    if (acting.current) return;
    acting.current = true;
    setBusy(r.id);
    try {
      if (navigator.onLine === false) throw new Error("offline");
      if ((await Promise.race([runAction(r, action), late()])) === "late") toast.warning("لم يصل الرد بعد. تحقّق من اتصالك ومن حالة الإعلان.");
      else toast.success(r.source === "listings" && action === "republish" ? "عاد الإعلان إلى المراجعة" : DONE[action] ?? "تم");
    } catch (e) {
      toast.error(actionError(e, r, action));
    }
    // Also after a failure: the listing may have changed somewhere else.
    if (current.current === uid) await reload();
    acting.current = false;
    setBusy(null);
  }, [uid, reload, toast]);

  const shown = s.uid === uid ? s : start(uid);
  return { value: shown.value, loading: shown.loading, failed: shown.failed, stale: shown.stale, reload, act, busy };
}
const DONE: Record<string, string> = {
  pause: "أُوقف الإعلان", republish: "عاد الإعلان للظهور", renew: "جُدِّد الإعلان", sold: "سُجّل الإعلان مباعاً", unsold: "عاد الإعلان للبيع",
};
