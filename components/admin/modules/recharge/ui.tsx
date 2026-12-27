"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { createPagedList } from "@/lib/wallet/recharge-admin";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";

/** Pieces shared by the recharge-card pages. */

export type Report = (e: unknown) => void;

/** Runs one action at a time: a second click is ignored. Errors go to `report`. */
export function useAction(report: Report) {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (action: () => Promise<void>) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      try {
        await action();
      } catch (e) {
        report(e);
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [report],
  );
  return { busy, run };
}

/** `round` changes when the page's «تحديث» is pressed: the loaded pages are asked for again. */
export function usePagedList<Q, T>(
  fetchPage: Parameters<typeof createPagedList<Q, T>>[0], report: Report, keyOf: (item: T) => string, round: number,
  /** Whether the list is loading or refreshing; false again when it leaves the page. */
  onBusy: (busy: boolean) => void,
) {
  const latest = useRef(report);
  latest.current = report;
  const [list] = useState(() => createPagedList<Q, T>(fetchPage, (e) => latest.current(e), keyOf));
  const seen = useRef(round);
  useEffect(() => {
    if (seen.current === round) return;
    seen.current = round;
    void list.refresh();
  }, [list, round]);
  const state = useSyncExternalStore(list.subscribe, list.getState, list.getState);
  const busy = state.status === "loading" || state.refreshing;
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy, onBusy]);
  return { list, state };
}

const button =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-[13px] font-black transition disabled:cursor-not-allowed disabled:opacity-50";
export const primaryButton = `${button} bg-brand-600 text-white shadow-sm hover:bg-brand-700`;
export const dangerButton = `${button} bg-rose-600 text-white shadow-sm hover:bg-rose-700`;
export const plainButton = `${button} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`;
export const quietDangerButton = `${button} border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-900/20 dark:text-rose-300`;
export const inputClass =
  "min-h-[42px] w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white";
export const labelClass = "block text-xs font-black text-slate-700 dark:text-slate-300";
export const cardClass = "rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";

export const Spinner = () => <Loader2 size={15} aria-hidden className="animate-spin" />;

export function Pill({ tone, children }: { tone: "slate" | "emerald" | "amber" | "rose" | "brand"; children: ReactNode }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    rose: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
    brand: "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300",
  };
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-black ${tones[tone]}`}>{children}</span>;
}

export function Note({ tone = "amber", children }: { tone?: "amber" | "rose"; children: ReactNode }) {
  const tones = {
    amber: "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200",
    rose: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200",
  };
  return <p className={`rounded-2xl p-3 text-[13px] font-bold leading-6 ${tones[tone]}`}>{children}</p>;
}

export function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/40 dark:bg-rose-900/20">
      <p className="text-[13px] font-black text-rose-700 dark:text-rose-300">{text}</p>
      <button type="button" onClick={onRetry} className={`${plainButton} shrink-0`}>
        <RefreshCw size={13} aria-hidden />
        إعادة المحاولة
      </button>
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-[13px] font-black text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
      {text}
    </p>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="جارٍ التحميل" className="space-y-2">
      {[...Array(rows)].map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" />
      ))}
    </div>
  );
}

export function MoreButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={busy} className={`${plainButton} w-full`}>
      {busy && <Spinner />}
      {busy ? "جارٍ التحميل..." : "عرض المزيد"}
    </button>
  );
}

/** A question with its consequences. `children` may hold more fields; `ready` is false until they are filled. */
export function ConfirmDialog({
  title,
  subtitle,
  children,
  confirmLabel,
  busyLabel,
  danger = false,
  ready = true,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  confirmLabel: string;
  busyLabel: string;
  danger?: boolean;
  ready?: boolean;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <AdminDialog title={title} subtitle={subtitle} onClose={onClose} busy={busy} alert>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) onConfirm();
        }}
      >
        <div className="space-y-3">{children}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={plainButton}>
            تراجع
          </button>
          <button type="submit" disabled={!ready || busy} className={danger ? dangerButton : primaryButton}>
            {busy && <Spinner />}
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}
