"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])";

/** The open dialogs, the newest last: only that one listens to the keyboard. */
const open: symbol[] = [];

/**
 * A modal dialog for the admin pages: focus goes in, stays in (Tab) and returns to where it was;
 * Escape, the backdrop and × close it, except while `busy`. A dialog may open another one.
 */
export function AdminDialog({
  title,
  subtitle,
  onClose,
  busy = false,
  alert = false,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  busy?: boolean;
  /** A warning or a confirmation, announced as such. */
  alert?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef<() => void>(() => {});
  close.current = () => {
    if (!busy) onClose();
  };

  useEffect(() => {
    const me = Symbol();
    open.push(me);
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (open[open.length - 1] !== me || !box.current) return;
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab") return;
      const all = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const at = document.activeElement as HTMLElement;
      const inside = box.current.contains(at) && at !== box.current;
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (inside && at !== edge) return;
      if (!inside && !e.shiftKey && at === box.current) return; // the browser goes to the first one
      e.preventDefault();
      (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      open.splice(open.indexOf(me), 1);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  return (
    // !m-0: a parent's space-y would push it down
    <div className="fixed inset-0 z-[60] !m-0 flex items-center justify-center p-3" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => close.current()} />
      <div
        ref={box}
        role={alert ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative max-h-[calc(100dvh-24px)] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl outline-none dark:border-slate-800 dark:bg-slate-950"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-black text-slate-900 dark:text-white">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-300">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => close.current()}
            disabled={busy}
            aria-label="إغلاق"
            className="-me-1.5 -mt-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X size={16} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
