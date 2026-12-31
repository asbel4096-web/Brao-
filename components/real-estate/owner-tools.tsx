"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2, Pencil, RefreshCw, Star, Trash2, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/components/confirm-dialog";
import { useToast } from "@/contexts/ToastContext";
import { errorMessage, ownerAction, PropertyCallError } from "@/lib/real-estate/client";
import { BUSINESS_ERROR, BUSINESS_PATH, isFeatured, isPropertyVisible, LIFETIME_DAYS, ownerActionsNow, promotePath, propertyStatusNow, type Property } from "@/lib/real-estate/core";
import { useFeatureFlag } from "@/hooks/features/use-feature-flag";
import { cn } from "@/lib/utils";
import { CalendarButton } from "./calendar";
import { FeatureFromPackage } from "./package-use";

export const formatDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
};

export const STATUS_LABELS: Record<string, string> = {
  pending: "قيد المراجعة", approved: "منشور", changesRequested: "يحتاج تعديلاً", rejected: "مرفوض", paused: "مخفي", expired: "منتهي",
  removed: "أزالته الإدارة",
};
const DOTS: Record<string, string> = {
  pending: "bg-amber-500", approved: "bg-emerald-500", changesRequested: "bg-action-500", paused: "bg-slate-400",
};

/** Where the listing stands, and what its owner has to know about it. */
export function StatusStrip({ property: p, className }: { property: Property; className?: string }) {
  const now = Date.now(), status = propertyStatusNow(p, now);
  const over = p.expiresAt !== null && p.expiresAt <= now;
  const deleted = status === "removed" && p.removedBy === "owner";
  const note =
    deleted ? "حذفه صاحبه"
      : status === "pending" ? "نراجع إعلانك قبل نشره"
      : status === "approved" ? `يبقى منشوراً حتى ${formatDay(p.expiresAt!)}`
      : status === "changesRequested" || status === "rejected" ? "عدّل الإعلان ليعود إلى المراجعة"
      : status === "removed" ? "راسل الدعم إن أردت الاعتراض"
      : status === "expired" || (status === "paused" && over) ? "انتهت مدة الإعلان. جدّده ليظهر من جديد."
      : status === "paused" ? "لا يظهر الإعلان لأحد غيرك" : null;
  const why = !deleted && ["changesRequested", "rejected", "removed"].includes(status) ? p.reviewReason : null;
  return (
    <div className={cn("rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-6 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400", className)}>
      <p className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
        <span className={cn("h-2.5 w-2.5 rounded-full", DOTS[status] ?? "bg-rose-500")} /> {deleted ? "محذوف" : STATUS_LABELS[status] ?? status}
      </p>
      {why && <p className="whitespace-pre-line text-sm text-slate-800 dark:text-slate-200">{why}</p>}
      {note && <p>{note}</p>}
      {isFeatured(p, now) ? <p>مميز حتى {formatDay(p.featuredUntil!)}</p>
        : p.featuredWaiting && !deleted && <p>توقفت مدة التمييز، وتكمل عندما يظهر الإعلان من جديد</p>}
    </div>
  );
}

const ACTIONS: Record<string, { label: string; icon: LucideIcon; done: string }> = {
  pause: { label: "إخفاء", icon: EyeOff, done: "أُخفي الإعلان" },
  resume: { label: "إظهار", icon: Eye, done: "عاد الإعلان للظهور" },
  renew: { label: "تجديد", icon: RefreshCw, done: `جُدّد الإعلان ${LIFETIME_DAYS} يوماً` },
  delete: { label: "حذف", icon: Trash2, done: "حُذف الإعلان" },
};
export const ownerButton =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 transition hover:border-brand-300 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200";

/** What the owner can do now. `onChanged` reads the listing again; awaited, so the bar stays busy until then. */
export function OwnerBar({ property: p, onChanged }: { property: Property; onChanged?: () => Promise<void> }) {
  const router = useRouter();
  const toast = useToast(), confirm = useConfirm();
  const walletOn = useFeatureFlag("wallet");
  const [busy, setBusy] = useState(false);
  const now = Date.now(), can = ownerActionsNow(p, now);
  if (!can.length) return null;

  const run = async (action: string) => {
    if (action === "delete") {
      const paid = p.featuredWaiting || isFeatured(p, now);
      const ok = await confirm({
        title: "حذف الإعلان؟", confirmLabel: "حذف", tone: "danger",
        message: `يختفي الإعلان نهائياً ولا يمكنك استعادته${paid ? "، وتضيع مدة التمييز الباقية" : ""}.`,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await ownerAction(p.id, action);
      toast.success(ACTIONS[action].done);
    } catch (e) {
      toast.error(errorMessage(e));
      if (e instanceof PropertyCallError && e.code === BUSINESS_ERROR) return router.push(BUSINESS_PATH);
    }
    // After a failure too: the answer may be lost, or the listing changed elsewhere.
    await onChanged?.().catch(() => {});
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {can.includes("edit") && (
        <Link href={`/real-estate/edit/${encodeURIComponent(p.id)}`} className={ownerButton}><Pencil size={15} /> تعديل</Link>
      )}
      {Object.entries(ACTIONS).filter(([a]) => can.includes(a)).map(([a, { label, icon: Icon }]) => (
        <button key={a} type="button" disabled={busy} onClick={() => run(a)} className={cn(ownerButton, a === "delete" && "text-rose-600 dark:text-rose-400")}>
          <Icon size={15} /> {label}
        </button>
      ))}
      {p.daily && can.includes("edit") && <CalendarButton property={p} className={ownerButton} onSaved={onChanged} />}
      {isPropertyVisible(p.status, p.expiresAt, now) && <FeatureFromPackage property={p} className={ownerButton} onDone={onChanged} />}
      {walletOn && isPropertyVisible(p.status, p.expiresAt, now) && (
        <Link href={promotePath(p.id)} className={cn(ownerButton, "border-action-300 bg-action-50 text-action-700 dark:border-action-700 dark:bg-action-700/20 dark:text-action-200")}>
          <Star size={15} /> {isFeatured(p, now) ? "تمديد التمييز" : "ميّز إعلانك"}
        </Link>
      )}
      {busy && <Loader2 className="my-auto animate-spin text-brand-600" size={18} aria-label="جارٍ التنفيذ" />}
    </div>
  );
}
