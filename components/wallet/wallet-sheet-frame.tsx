"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, RefreshCw, X } from "lucide-react";

/**
 * Wallet Task 12: the bottom sheet shell shared by the top-up and transfer sheets
 * (backdrop, handle, title, back and close buttons), RTL, light and dark.
 */
export function WalletSheetFrame({
  open,
  title,
  onClose,
  onBack,
  busy,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  /** Shows a back button (on the right, RTL). */
  onBack?: () => void;
  /** While a money call runs the sheet cannot be closed. */
  busy?: boolean;
  children: ReactNode;
}) {
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={close}
            className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            dir="rtl"
            className="fixed inset-x-0 bottom-0 z-[60] mx-auto max-h-[92vh] max-w-lg overflow-hidden rounded-t-[28px] bg-white shadow-2xl dark:bg-slate-950"
          >
            <div className="flex justify-center pb-1 pt-2.5">
              <div className="h-1 w-10 rounded-full bg-slate-200 dark:bg-slate-700" />
            </div>
            <div className="relative flex h-12 items-center justify-between px-5">
              {onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  disabled={busy}
                  aria-label="رجوع"
                  className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <ChevronRight size={16} />
                </button>
              ) : (
                <span className="h-9 w-9" />
              )}
              <h2 className="absolute left-1/2 -translate-x-1/2 text-base font-black text-slate-900 dark:text-white">
                {title}
              </h2>
              <button
                type="button"
                onClick={close}
                disabled={busy}
                aria-label="إغلاق"
                className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <X size={16} />
              </button>
            </div>
            <div className="max-h-[calc(92vh-72px)] overflow-y-auto px-5 pb-8 pt-2">{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/** A form field label + control, shared by the wallet sheets. */
export function WalletField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-black text-slate-700 dark:text-slate-300">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[10px] text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  );
}

export const walletInputClass =
  "w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm font-bold text-slate-900 outline-none transition focus:border-brand-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white";

export const walletPrimaryButtonClass =
  "inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 py-3.5 text-sm font-black text-white shadow-lg transition hover:bg-brand-700 active:scale-[0.98] disabled:opacity-50";

/** A failed read: says so and offers a retry (never shown as an empty list). */
export function WalletLoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-2xl bg-rose-50 p-4 text-center dark:bg-rose-500/10">
      <p className="text-sm font-black text-rose-700 dark:text-rose-300">{text}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 inline-flex items-center gap-1 text-[12px] font-black text-brand-600 dark:text-brand-300"
      >
        <RefreshCw size={12} /> إعادة المحاولة
      </button>
    </div>
  );
}
