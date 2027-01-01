"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ImagePlus, Store as StoreIcon, X } from "lucide-react";
import { Chip, LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { PhotoThumb } from "@/components/listing-images/photo-thumb";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useWatch } from "@/hooks/electronics/use-electronics";
import { useShop } from "@/hooks/parts-stores/use-parts";
import type { Files, Uploaded } from "@/lib/electronics/client";
import type { PartsShop } from "@/lib/parts-stores/core";
import { fieldError, type PartsReview } from "@/lib/parts-stores/desk";
import { watchReview } from "@/lib/parts-stores/my-client";

export const DESK = "/parts/my-store";

/** The signed-in account's shop for a page. Never an empty form after a failed read: saving it would replace the shop. */
export function MyShop({ title, back = true, children }: { title: string; back?: boolean; children: (uid: string, s: PartsShop | null, r: PartsReview | null) => ReactNode }) {
  const { user } = useAuth();
  const shop = useShop(user?.uid);
  const review = useWatch<PartsReview>(user && shop.value ? `parts review ${user.uid}` : null, (cb, onErr) => watchReview(user?.uid as string, cb, onErr));
  const failed = shop.failed || review.failed;
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5">
        {back && <Link href={DESK} className="text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">محلي</Link>}
        <h1 className="text-2xl font-black text-slate-950 dark:text-white">{title}</h1>
      </div>
      {failed ? <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />
        : !user || shop.loading || (shop.value && review.loading) ? <Loading /> : children(user.uid, shop.value, review.value)}
    </div>
  );
}
/** For pages that need a shop that works. */
export function NeedsShop({ shop, children }: { shop: PartsShop | null; children: ReactNode }) {
  if (!shop) return <Message icon={StoreIcon} text="افتح محلك أولاً ثم أضف قطعه" action={<Link href={`${DESK}/edit`} className="btn-primary">افتح محل قطع غيار</Link>} />;
  if (shop.status === "suspended") return <Message icon={StoreIcon} text="أوقفت الإدارة هذا المحل. راسل الدعم للاعتراض." />;
  return <>{children}</>;
}

/** The browser asks before closing a page with something unsaved. */
export function useLeaveWarning(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [on]);
}

/** What the two forms share: the files chosen here, and the problems shown beside their fields. */
export function useFormState() {
  const toast = useToast();
  const files = useRef<Files>({});
  const uploaded = useRef<Uploaded>({});
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  useLeaveWarning(dirty);
  const keep = (file: File) => {
    const key = `local:${crypto.randomUUID()}`;
    files.current[key] = file;
    return key;
  };
  return {
    files: files.current, uploaded: uploaded.current, busy, setBusy, setRefused, setDirty,
    tried: () => setTried(true),
    touched: (field: string) => {
      setDirty(true);
      setRefused(({ [field]: _, ...rest }) => rest);
    },
    codeOf: (problems: Record<string, string>, field: string): string | undefined => refused[field] ?? (tried ? problems[field] : undefined),
    /** Keys of pictures already checked. */
    keep: (list: File[], room: number): string[] => {
      const kept = list.slice(0, Math.max(0, room));
      if (kept.length < list.length) toast.warning(`أضفنا ${kept.length} فقط`);
      return kept.map(keep);
    },
    /** Keys of the chosen pictures. */
    take: (list: FileList | null, room: number): string[] => {
      const all = [...(list ?? [])], good = all.filter((f) => f.type.startsWith("image/")).slice(0, room);
      if (good.length < all.length) toast.warning(all.length > room ? `أضفنا ${good.length} فقط` : "اختر صوراً فقط");
      return good.map(keep);
    },
  };
}
export type FormState = ReturnType<typeof useFormState>;

export const Problem = ({ field, code }: { field: string; code: string | undefined }) =>
  code ? <p role="alert" className="mt-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">{fieldError(field, code)}</p> : null;

export function TextField({ field, label, value, code, onChange, hint, help, max, lines, mode }: {
  field: string; label: string; value: string; code: string | undefined; onChange: (v: string) => void; hint?: string; help?: string; max?: number; lines?: number;
  mode?: "tel" | "numeric" | "decimal" | "ltr";
}) {
  const props = {
    className: "input", value, placeholder: hint, maxLength: max, "aria-invalid": !!code, dir: mode ? "ltr" : "auto",
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };
  return (
    <label className="block">
      <span className="label">{label}</span>
      {lines ? <textarea rows={lines} {...props} /> : <input {...props} type={mode === "tel" ? "tel" : "text"} inputMode={mode && mode !== "ltr" ? mode : undefined} />}
      {help && !code && <span className="mt-1.5 block text-xs text-slate-600 dark:text-slate-300">{help}</span>}
      <Problem field={field} code={code} />
    </label>
  );
}

export function Choices({ field, label, all, value, code, onPick }: {
  field: string; label: string; all: Record<string, string>; value: string | null; code: string | undefined; onPick: (id: string) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <p className="label">{label}</p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(all).map(([id, name]) => <Chip key={id} selected={value === id} onClick={() => onPick(id)}>{name}</Chip>)}
      </div>
      <Problem field={field} code={code} />
    </div>
  );
}

/** A picture online, or a file chosen here. */
export const Picture = ({ at, files, alt, ratio = 1 }: { at: string; files: Files; alt: string; ratio?: number }) =>
  files[at] ? <PhotoThumb file={files[at]} alt={alt} boxRatio={ratio} /> : <SmartImage src={at} alt={alt} boxRatio={ratio} sizes={ratio > 1 ? "640px" : "120px"} />;

export const PickImages = ({ label, multiple = false, onPick }: { label: string; multiple?: boolean; onPick: (f: FileList | null) => void }) => (
  <label className="btn-secondary cursor-pointer focus-within:ring-4 focus-within:ring-brand-100">
    <ImagePlus size={17} aria-hidden="true" /> {label}
    <input type="file" accept="image/*" multiple={multiple} className="sr-only" onChange={(e) => (onPick(e.target.files), (e.target.value = ""))} />
  </label>
);
/** `place`: its position in a list that can be dragged into another order. */
export const Thumb = ({ children, onRemove, label, place, over = false, tools }: {
  children: ReactNode; onRemove: () => void; label: string; place?: number; over?: boolean; tools?: ReactNode;
}) => (
  <div data-photo-index={place} className={`relative h-28 w-28 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 ${over ? "ring-4 ring-brand-400" : ""}`}>
    {children}
    {tools}
    <button type="button" onClick={onRemove} aria-label={label} className="absolute left-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-black/65 text-white"><X size={16} /></button>
  </div>
);
/** A chosen brand or car that can be taken off. */
export const Tag = ({ children, onRemove, label }: { children: ReactNode; onRemove: () => void; label: string }) => (
  <span className="inline-flex min-h-10 items-center gap-1 rounded-full border border-slate-200 bg-white pr-3 text-sm font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
    <bdi className="min-w-0 break-words">{children}</bdi>
    <button type="button" onClick={onRemove} aria-label={label} className="grid h-10 w-9 place-items-center text-slate-500"><X size={15} /></button>
  </span>
);
