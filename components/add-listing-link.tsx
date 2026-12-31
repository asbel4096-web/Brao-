"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Building2, Car, ChevronLeft, Smartphone, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { addSections, type AddSectionId } from "@/lib/add-sections";

const ICONS = { main: Car, real_estate: Building2, electronics: Smartphone } satisfies Record<AddSectionId, typeof Car>;

/**
 * The "add a listing" button. Each section has its own form, so it asks which one first.
 * While no other section is open to this account, it is a plain link to the main form.
 */
export function AddListingLink({ children, ...link }: { children: ReactNode; className?: string; style?: CSSProperties; "aria-label"?: string }) {
  const { isAdmin } = useAuth();
  const { flags } = useAllFeatureFlags();
  const [asking, setAsking] = useState(false);
  const sections = addSections((key) => isAdmin || flags.get(key)?.enabled === true);

  const onClick = (e: MouseEvent) => {
    // A new tab or window still opens the main form.
    if (sections.length < 2 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setAsking(true);
  };

  return (
    <>
      <Link href="/add-listing" prefetch={false} onClick={onClick} aria-haspopup={sections.length > 1 ? "dialog" : undefined} {...link}>
        {children}
      </Link>
      {/* On <body>: the bottom bar is moved with a transform, which would trap a fixed dialog inside it. */}
      {asking && createPortal(<SectionDialog sections={sections} onClose={() => setAsking(false)} />, document.body)}
    </>
  );
}

function SectionDialog({ sections, onClose }: { sections: ReturnType<typeof addSections>; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !box.current) return;
      const items = Array.from(box.current.querySelectorAll<HTMLElement>("a, button"));
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? items[items.length - 1] : items[0]).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus();
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-section-title"
      dir="rtl"
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={box}
        className="max-h-[90dvh] w-full max-w-md animate-slide-up overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-3xl"
        style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="add-section-title" className="text-lg font-black text-slate-900 dark:text-white">ماذا تريد أن تضيف؟</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>
        <ul className="space-y-2">
          {sections.map((s) => {
            const Icon = ICONS[s.id];
            return (
              <li key={s.id}>
                <Link
                  href={s.href}
                  prefetch={false}
                  onClick={onClose}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3 transition hover:border-brand-300 hover:bg-brand-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">
                    <Icon size={22} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-black text-slate-900 dark:text-white">{s.title}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{s.hint}</span>
                  </span>
                  <ChevronLeft size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
