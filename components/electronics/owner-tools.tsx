"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheckBig, Eye, EyeOff, Loader2, Megaphone, Pencil, RefreshCw, Trash2, type LucideIcon } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { useToast } from "@/contexts/ToastContext";
import { errorMessage, ownerAction } from "@/lib/electronics/client";
import { LIFETIME_DAYS, isFlash, isListingVisible, listingStatusNow, ownerActionsNow, type Listing } from "@/lib/electronics/core";
import { statusLabel } from "@/lib/electronics/text";
import { cn } from "@/lib/utils";

export const formatDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
};
const DOTS: Record<string, string> = {
  pending: "bg-amber-500", approved: "bg-emerald-500", changesRequested: "bg-action-500", paused: "bg-slate-400", sold: "bg-brand-500",
};

/** Where something of the owner's stands, why, and what to do about it. */
export function Strip({ dot, title, why, note, className }: { dot?: string; title: string; why?: string | null; note?: string | null; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-6 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400", className)}>
      <p className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
        <span className={cn("h-2.5 w-2.5 rounded-full", dot ?? "bg-rose-500")} /> {title}
      </p>
      {why && <p className="whitespace-pre-line break-words text-sm text-slate-800 dark:text-slate-200">{why}</p>}
      {note && <p>{note}</p>}
    </div>
  );
}

export function StatusStrip({ listing: l, className }: { listing: Listing; className?: string }) {
  const now = Date.now();
  const status = listingStatusNow(l, now);
  const over = l.expiresAt !== null && l.expiresAt <= now;
  const byStaff = status === "removed" && l.removedBy === "staff";
  const note =
    status === "pending" ? "نراجع إعلانك قبل نشره"
      : status === "approved" && l.auctionId ? "عليه مزاد جارٍ. لا يتغيّر الإعلان حتى ينتهي."
      : status === "approved" ? `يبقى منشوراً حتى ${formatDay(l.expiresAt as number)}`
      : status === "changesRequested" || status === "rejected" ? "عدّل الإعلان ليعود إلى المراجعة"
      : byStaff ? "راسل الدعم إن أردت الاعتراض"
      : status === "expired" || (status === "paused" && over) ? "انتهت مدة الإعلان. جدّده ليظهر من جديد."
      : status === "paused" ? "لا يظهر الإعلان لأحد غيرك"
      : status === "sold" ? "لم يعد الإعلان ظاهراً لأحد غيرك" : null;
  const why = byStaff || status === "changesRequested" || status === "rejected" ? l.reviewReason : null;
  return <Strip dot={DOTS[status]} title={statusLabel(status, l.removedBy)} why={why} note={note} className={className} />;
}

const ACTIONS: Record<string, { label: string; icon: LucideIcon; done: string }> = {
  sold: { label: "تم البيع", icon: CircleCheckBig, done: "أصبح الإعلان في المبيعات" },
  pause: { label: "إخفاء", icon: EyeOff, done: "أُخفي الإعلان" },
  resume: { label: "إظهار", icon: Eye, done: "عاد الإعلان للظهور" },
  renew: { label: "تجديد", icon: RefreshCw, done: `جُدّد الإعلان ${LIFETIME_DAYS} يوماً` },
  delete: { label: "حذف", icon: Trash2, done: "حُذف الإعلان" },
};
export const smallButton =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 transition hover:border-brand-300 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200";

/** What the owner can do now. `onChanged` reads the listing again; awaited, so the bar stays busy until then. */
export function OwnerBar({ listing: l, onChanged }: { listing: Listing; onChanged?: () => Promise<void> }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  const can = ownerActionsNow(l, now);
  const visible = isListingVisible(l.status, l.expiresAt, now);
  if (!can.length && !visible) return null;

  const run = async (action: string) => {
    if (action === "sold" && !(await confirm({
      title: "هل بعت هذا المنتج؟", message: "يختفي الإعلان من القسم ولا يمكنك نشره من جديد.", confirmLabel: "نعم، تم البيع",
    }))) return;
    if (action === "delete") {
      const paid = [l.featuredUntil, l.pinnedUntil, l.urgentUntil, l.vipUntil].some((t) => t !== null && t > now) || isFlash(l, now);
      const ok = await confirm({
        title: "حذف الإعلان؟", confirmLabel: "حذف", tone: "danger",
        message: `يختفي الإعلان نهائياً ولا يمكنك استعادته${paid ? "، وتضيع مدة الترويج الباقية" : ""}.`,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await ownerAction(l.id, action);
      toast.success(ACTIONS[action].done);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    // After a failure too: the answer may be lost, or the listing changed elsewhere.
    await onChanged?.().catch(() => {});
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {visible && (
        <Link href={`/electronics-promote/${encodeURIComponent(l.id)}`} className={cn(smallButton, "border-action-300 text-action-700 dark:border-action-700 dark:text-action-300")}>
          <Megaphone size={15} /> ترويج
        </Link>
      )}
      {can.includes("edit") && <Link href={`/electronics/edit/${encodeURIComponent(l.id)}`} className={smallButton}><Pencil size={15} /> تعديل</Link>}
      {Object.entries(ACTIONS).filter(([a]) => can.includes(a)).map(([a, { label, icon: Icon }]) => (
        <button key={a} type="button" disabled={busy} onClick={() => run(a)} className={cn(smallButton, a === "delete" && "text-rose-600 dark:text-rose-400")}>
          <Icon size={15} /> {label}
        </button>
      ))}
      {busy && <Loader2 className="my-auto animate-spin text-brand-600" size={18} aria-label="جارٍ التنفيذ" />}
    </div>
  );
}
