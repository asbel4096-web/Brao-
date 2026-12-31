"use client";

/** What staff can do on a listing or an advertiser card. The buttons follow the role; the server checks it again. */
import { useState } from "react";
import { Eye, EyeOff, ShieldCheck, Star } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { MODERATION_REASONS } from "@/lib/moderation/content";
import { errorMessage, grantFeature, PropertyCallError, reviewAgent, reviewListing } from "@/lib/real-estate/client";
import { isPropertyVisible, reviewDecisions, reviewProblem, type Property, type PropertyAgent, type ReviewDecision } from "@/lib/real-estate/core";
import { cn } from "@/lib/utils";
import { Chip } from "./ui";

const DECISIONS: Record<ReviewDecision, { label: string; done: string; className: string }> = {
  approve: { label: "قبول ونشر", done: "نُشر الإعلان", className: "btn-success" },
  requestChanges: { label: "طلب تعديل", done: "أُرسل طلب التعديل إلى المالك", className: "btn-secondary" },
  reject: { label: "رفض", done: "رُفض الإعلان", className: "btn-secondary text-rose-600 dark:text-rose-400" },
  remove: { label: "حذف الإعلان بسبب", done: "حُذف الإعلان وأُبلغ المالك", className: "btn-secondary text-rose-600 dark:text-rose-400" },
  restore: { label: "إعادة الإعلان", done: "عاد الإعلان إلى حالته السابقة", className: "btn-secondary" },
};

/** Nobody reviews what they published, except the super admin. */
export function useCanReview(ownerId: string) {
  const { user } = useAuth();
  const { can, isSuperAdmin } = useAdminRole();
  return can("listings.approve") && (user?.uid !== ownerId || isSuperAdmin);
}

export type Why = { reasonCode: string; note: string };
export function ReasonSheet({ title, decision, busy, onClose, onSend, owner = "المالك" }: {
  title: string;
  decision: ReviewDecision | null;
  busy: boolean;
  onClose: () => void;
  onSend: (w: Why) => void;
  /** Who gets the text. */
  owner?: string;
}) {
  const [reasonCode, setCode] = useState("");
  const [note, setNote] = useState("");
  const withReasons = decision !== "requestChanges";
  const problem = decision && reviewProblem(decision, reasonCode, note);
  return (
    <Sheet open={decision !== null} title={title} onClose={onClose} busy={busy}>
      <div className="space-y-4">
        {withReasons && (
          <div className="flex flex-wrap gap-2">
            {MODERATION_REASONS.map((r) => <Chip key={r.code} selected={reasonCode === r.code} onClick={() => setCode(r.code)}>{r.label}</Chip>)}
          </div>
        )}
        <label className="block">
          <span className="label">{withReasons ? `توضيح يصل إلى ${owner} (اختياري)` : `التعديل المطلوب من ${owner}`}</span>
          <textarea className="input" rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="button" className="btn-primary w-full" disabled={!!problem || busy} onClick={() => onSend({ reasonCode, note: note.trim() })}>
          {problem ?? "إرسال القرار"}
        </button>
      </div>
    </Sheet>
  );
}

export const staffBox = "rounded-3xl border border-brand-200 bg-brand-50/60 p-4 dark:border-brand-800 dark:bg-brand-900/20";
export const StaffHead = () => (
  <p className="mb-3 flex items-center gap-2 text-sm font-black text-brand-800 dark:text-brand-200"><ShieldCheck size={17} /> إجراءات الإدارة</p>
);

/** On a card of the review queue pass [onDone]: only the decisions show there, and it runs after one is taken. */
export function PropertyStaffPanel({ property: p, reportId, onDone }: { property: Property; reportId?: string | null; onDone?: () => void }) {
  const { user } = useAuth();
  const { can } = useAdminRole();
  const toast = useToast(), confirm = useConfirm();
  const [asking, setAsking] = useState<ReviewDecision | null>(null);
  const [busy, setBusy] = useState(false);
  const decisions = useCanReview(p.ownerId) ? reviewDecisions(p) : [];
  const feature = !onDone && can("listings.feature") && user?.uid !== p.ownerId && isPropertyVisible(p.status, p.expiresAt, Date.now());
  if (!decisions.length && !feature) return null;

  const send = async (decision: ReviewDecision, why: Partial<Why> = {}) => {
    setBusy(true);
    try {
      try {
        await reviewListing(p, decision, { ...why, reportId });
      } catch (e) {
        if (!(e instanceof PropertyCallError) || e.code !== "paid-content") throw e;
        const ok = await confirm({
          title: "إعلان مميز", tone: "danger", confirmLabel: "حذف",
          message: "لهذا الإعلان تمييز سارٍ. تُحفظ مدته الباقية وتعود إن أعدت الإعلان.",
        });
        if (!ok) return;
        await reviewListing(p, decision, { ...why, reportId, confirmPaid: true });
      }
      toast.success(DECISIONS[decision].done);
      setAsking(null);
      onDone?.();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const decide = async (d: ReviewDecision) => {
    if (d === "approve") return send(d);
    if (d !== "restore") return setAsking(d);
    if (await confirm({ title: "إعادة الإعلان؟", message: "يعود الإعلان إلى حالته قبل الحذف.", confirmLabel: "إعادة" })) await send(d);
  };
  const grant = async (days: number) => {
    setBusy(true);
    try {
      await grantFeature(p.id, days);
      toast.success("مُيّز الإعلان وأُبلغ المالك");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };

  return (
    <section className={onDone ? "border-t border-slate-100 p-3 dark:border-slate-800" : staffBox}>
      {!onDone && <StaffHead />}
      <div className="flex flex-wrap gap-2">
        {decisions.map((d) => (
          <button key={d} type="button" disabled={busy} onClick={() => decide(d)} className={cn(DECISIONS[d].className, "px-4 py-2.5")}>
            {DECISIONS[d].label}
          </button>
        ))}
        {feature && (
          <label className="btn-secondary px-4 py-2.5">
            <Star size={15} className="text-action-600" />
            <select aria-label="تمييز مجاني" value="" disabled={busy} onChange={(e) => grant(Number(e.target.value))} className="bg-transparent outline-none dark:bg-slate-900">
              <option value="" disabled>تمييز مجاني</option>
              {[3, 7, 15, 30].map((d) => <option key={d} value={d}>{d < 11 ? `${d} أيام` : `${d} يوماً`}</option>)}
            </select>
          </label>
        )}
      </div>
      <ReasonSheet key={asking ?? ""} title={asking ? DECISIONS[asking].label : ""} decision={asking} busy={busy}
        onClose={() => setAsking(null)} onSend={(w) => asking && send(asking, w)} />
    </section>
  );
}

/** Hides an advertiser card from visitors, or shows it again. */
export function AgentStaffPanel({ card, reportId }: { card: PropertyAgent; reportId?: string | null }) {
  const toast = useToast(), confirm = useConfirm();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!useCanReview(card.uid)) return null;
  const send = async (hide: boolean, why?: Why) => {
    setBusy(true);
    try {
      await reviewAgent(card.uid, hide, why?.reasonCode, why?.note, reportId);
      toast.success(hide ? "أُخفيت البطاقة وأُبلغ صاحبها" : "عادت البطاقة للظهور");
      setAsking(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const toggle = async () => {
    if (!card.staffHidden) return setAsking(true);
    if (await confirm({ title: "إظهار البطاقة؟", message: "تعود بطاقة المعلن ظاهرة للزوار.", confirmLabel: "إظهار" })) await send(false);
  };
  return (
    <section className={staffBox}>
      <StaffHead />
      <button type="button" className="btn-secondary px-4 py-2.5" disabled={busy} onClick={toggle}>
        {card.staffHidden ? <><Eye size={16} /> إظهار بطاقة المعلن</> : <><EyeOff size={16} /> إخفاء بطاقة المعلن</>}
      </button>
      <ReasonSheet title="إخفاء بطاقة المعلن" decision={asking ? "remove" : null} busy={busy} onClose={() => setAsking(false)} onSend={(w) => send(true, w)} />
    </section>
  );
}
