"use client";
import clsx from "clsx";
import { Check, CircleAlert, LoaderCircle, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { ApiError } from "@/lib/ui/api";
import { errorL } from "@/lib/i18n/labels";
import { useI18n } from "@/lib/i18n/client";
import type { Platform } from "@/types";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "plain" | "danger" | "quiet"; busy?: boolean; small?: boolean };
export const btn = (kind: BtnProps["kind"] = "plain", small = false) => clsx(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
  small ? "h-9 px-3 text-sm" : "h-11 px-5 text-[15px]",
  { primary: "bg-royal-600 text-white hover:bg-royal-700", plain: "border border-[#8a91a3] bg-white text-ink hover:border-royal-600 hover:text-royal-700", danger: "bg-bad-mark text-white hover:bg-bad-ink", quiet: "text-royal-700 hover:bg-royal-50" }[kind],
);
export function Button({ kind, busy, small, className, children, disabled, ...p }: BtnProps) {
  return <button type="button" {...p} disabled={disabled || busy} aria-busy={busy || undefined} className={clsx(btn(kind, small), className)}>{busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}{children}</button>;
}

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string | false; children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => React.ReactNode; className?: string }) {
  const id = useId(), note = error || hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children({ id, ...(note && { "aria-describedby": `${id}-n` }), ...(error && { "aria-invalid": true as const }) })}
      {note && <p id={`${id}-n`} className={clsx("mt-1.5 text-sm leading-6", error ? "text-bad-ink" : "text-ink-soft")}>{note}</p>}
    </div>
  );
}

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div><label htmlFor={id} className="font-medium">{label}</label>{hint && <p id={`${id}-n`} className="text-sm leading-6 text-ink-soft">{hint}</p>}</div>
      <button id={id} type="button" role="switch" aria-checked={checked} aria-describedby={hint ? `${id}-n` : undefined} disabled={disabled} onClick={() => onChange(!checked)}
        className={clsx("relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50", checked ? "bg-royal-600" : "bg-[#8a91a3]")}>
        <span className={clsx("absolute top-1 size-5 rounded-full bg-white transition-[inset-inline-start]", checked ? "start-6" : "start-1")} />
      </button>
    </div>
  );
}

export const Tag = ({ tone = "plain", children }: { tone?: "plain" | "wait" | "ok" | "bad" | "blue"; children: React.ReactNode }) => (
  <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] font-medium leading-6", { plain: "bg-[#eef0f5] text-ink", wait: "bg-wait-bg text-wait-ink", ok: "bg-ok-bg text-ok-ink", bad: "bg-bad-bg text-bad-ink", blue: "bg-royal-50 text-royal-700" }[tone])}>{children}</span>
);

export const PlatformIcon = ({ platform, className = "size-5" }: { platform: Platform; className?: string }) => platform === "facebook"
  ? <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor"><path d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.6-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z" /></svg>
  : <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="2"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.4" /><circle cx="17.4" cy="6.6" r=".7" fill="currentColor" /></svg>;

export function PageHead({ title, children, note }: { title: string; note?: string; children?: React.ReactNode }) {
  useEffect(() => { document.title = title; }, [title]);
  return <header className="mb-7 flex flex-wrap items-end justify-between gap-4"><div className="max-w-2xl"><h1>{title}</h1>{note && <p className="mt-1.5 text-ink-soft">{note}</p>}</div>{children && <div className="flex flex-wrap gap-2">{children}</div>}</header>;
}
export const Section = ({ title, note, children, aside }: { title: string; note?: string; children: React.ReactNode; aside?: React.ReactNode }) => (
  <section className="border-t border-line py-7 first-of-type:border-t-0 first-of-type:pt-0">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div className="max-w-2xl"><h2>{title}</h2>{note && <p className="mt-1 text-sm leading-6 text-ink-soft">{note}</p>}</div>{aside}</div>
    {children}
  </section>
);

export const useErrorText = () => { const { pick } = useI18n(); return useCallback((e: unknown) => pick(errorL[e instanceof ApiError ? e.code : "server_error"] ?? errorL.server_error!), [pick]); };

export function Notice({ tone = "blue", children, action }: { tone?: "blue" | "wait" | "bad" | "ok"; children: React.ReactNode; action?: React.ReactNode }) {
  const Icon = tone === "ok" ? Check : CircleAlert;
  return <div role={tone === "bad" ? "alert" : "status"} className={clsx("mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg px-4 py-3", { blue: "bg-royal-50 text-royal-800", wait: "bg-wait-bg text-wait-ink", bad: "bg-bad-bg text-bad-ink", ok: "bg-ok-bg text-ok-ink" }[tone])}><Icon className="size-5 shrink-0" aria-hidden /><div className="min-w-0 flex-1 basis-52">{children}</div>{action}</div>;
}
export const Empty = ({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) => (
  <div className="rounded-xl border border-dashed border-[#b4bccd] px-6 py-10"><p className="text-lg font-semibold">{title}</p>{children && <p className="mt-1 max-w-xl text-ink-soft">{children}</p>}{action && <div className="mt-5">{action}</div>}</div>
);

/** Loading, failed and ready states in one place. */
export function Load<T>({ q, children, rows = 4 }: { q: { data: T | null; error: ApiError | null; loading: boolean; reload: () => void }; children: (d: T) => React.ReactNode; rows?: number }) {
  const { t } = useI18n(), text = useErrorText();
  if (q.data) return <>{children(q.data)}</>;
  if (q.error) return <Notice tone="bad" action={q.error instanceof ApiError && q.error.status === 403 ? undefined : <Button small onClick={() => q.reload()}>{t("حاول مرة أخرى", "Try again")}</Button>}>{text(q.error)}</Notice>;
  return <div role="status" aria-label={t("جار التحميل", "Loading")} className="space-y-3">{Array.from({ length: rows }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-[#eef0f5]" />)}</div>;
}

export function Dialog({ title, onClose, children, side }: { title: string; onClose: () => void; children: React.ReactNode; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), { t } = useI18n();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      className={clsx("bg-white p-0 text-ink", side ? "my-0 me-0 ms-auto h-dvh max-h-none w-full max-w-xl" : "m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg rounded-xl")}>
      <div className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-white px-5 py-3"><h2 id={id}>{title}</h2><button type="button" onClick={onClose} aria-label={t("إغلاق", "Close")} className="grid size-10 place-items-center rounded-lg hover:bg-royal-50"><X className="size-5" /></button></div>
        <div className="flex-1 p-5">{children}</div>
      </div>
    </dialog>
  );
}
export function Confirm({ title, children, yes, danger, onYes, onClose }: { title: string; children: React.ReactNode; yes: string; danger?: boolean; onYes: () => Promise<unknown>; onClose: () => void }) {
  const { t } = useI18n(), act = useAction();
  return <Dialog title={title} onClose={onClose}><div className="text-ink-soft">{children}</div><div className="mt-6 flex flex-wrap gap-2"><Button kind={danger ? "danger" : "primary"} busy={act.busy} onClick={async () => { if (await act.run(onYes)) onClose(); }}>{yes}</Button><Button onClick={onClose}>{t("تراجع", "Cancel")}</Button></div></Dialog>;
}

type Toast = { id: number; text: string; bad: boolean };
const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<Toast[]>([]), ref = useRef<HTMLDivElement>(null);
  const push = useCallback((text: string, bad = false) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-2), { id, text, bad }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), bad ? 8000 : 4000);
  }, []);
  // A popover sits above open dialogs.
  useEffect(() => { const el = ref.current; if (!el?.showPopover) return; if (list.length) { try { el.hidePopover(); } catch { /* closed */ } el.showPopover(); } else try { el.hidePopover(); } catch { /* closed */ } }, [list]);
  return <ToastCtx.Provider value={push}>{children}<div ref={ref} popover="manual" aria-live="polite" className="inset-x-0 bottom-20 top-auto m-auto w-fit max-w-[92vw] space-y-2 bg-transparent p-0 lg:bottom-6">{list.map((x) => <div key={x.id} className={clsx("rounded-lg px-4 py-2.5 text-white shadow-lg", x.bad ? "bg-bad-ink" : "bg-black")}>{x.text}</div>)}</div></ToastCtx.Provider>;
}

/** Runs a change: shows progress, says what happened, and explains a failure. */
export function useAction() {
  const [busy, setBusy] = useState(false), toast = useToast(), text = useErrorText();
  const run = useCallback(async (f: () => Promise<unknown>, done?: string): Promise<boolean> => {
    setBusy(true);
    try { await f(); if (done) toast(done); return true; } catch (e) { toast(text(e), true); return false; } finally { setBusy(false); }
  }, [toast, text]);
  return { busy, run };
}
