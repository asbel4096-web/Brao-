"use client";

/** What staff can do on the page of a shop or a part. The buttons follow the role; the server checks it again. */
import { useState } from "react";
import { Package } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { smallButton } from "@/components/electronics/owner-tools";
import { Compare, Panel, Papers, RED, ReasonSheet, reportId, useCanReview, type Look, type Why } from "@/components/electronics/staff-tools";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useWatch } from "@/hooks/electronics/use-electronics";
import { errorMessage } from "@/lib/electronics/client";
import { STATUSES, type PartsItem, type PartsShop } from "@/lib/parts-stores/core";
import type { PartsReview } from "@/lib/parts-stores/desk";
import { watchReview } from "@/lib/parts-stores/my-client";
import { LIMIT_MAX, parseLimit, reasonOf, reviewPayload, shopDecisions, type ShopDecision } from "@/lib/parts-stores/staff";
import { openShopPaper, removeItem, restoreItem, reviewShop, setLimit } from "@/lib/parts-stores/staff-client";
import { cn } from "@/lib/utils";

const SHOP: Record<ShopDecision, Look> = {
  approve: { label: "اعتماد المحل", done: "المحل ظاهر الآن للزبائن", className: "btn-success" },
  reject: { label: "رفض المحل", done: "رُفض المحل وأُبلغ صاحبه", className: "btn-secondary" },
  suspend: { label: "إيقاف المحل", done: "أُوقف المحل وأُبلغ صاحبه", className: RED },
  restore: { label: "إعادة المحل", done: "عاد المحل إلى حالته السابقة", className: "btn-secondary" },
};
const CHANGE: Partial<Record<ShopDecision, Look>> = {
  approve: { label: "قبول التعديل", done: "يظهر المحل الآن بالتعديل الجديد", className: "btn-success" },
  reject: { label: "رفض التعديل", done: "بقي المحل كما كان وأُبلغ صاحبه", className: "btn-secondary" },
};
const ALERT = "text-sm font-bold text-rose-600 dark:text-rose-400";

function useRuns() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await what();
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/** Decisions about a shop, its papers, a waiting name or pictures, and its limit. */
export function ShopStaffPanel({ shop: s }: { shop: PartsShop }) {
  const reviewer = useCanReview(s.uid);
  const { role } = useAdminRole();
  const confirm = useConfirm();
  const { busy, run } = useRuns();
  const review = useWatch<PartsReview>(reviewer ? `staff parts review ${s.uid}` : null, (cb, onErr) => watchReview(s.uid, cb, onErr));
  // The decision is about the shop that was on the page when it was pressed: the owner may save another one while the sheet is open.
  const [asking, setAsking] = useState<{ d: ShopDecision; s: PartsShop; look: Look } | null>(null);
  const [limit, setLimitText] = useState<string | null>(null);
  if (!reviewer) return null;
  const r = review.value, waiting = s.status === "approved" ? r?.waiting : null;
  const look = (d: ShopDecision): Look => (waiting && CHANGE[d]) || SHOP[d];
  const send = async (a: { d: ShopDecision; s: PartsShop; look: Look }, why: Why | null) => {
    if (await run(() => reviewShop(reviewPayload(a.s, a.d, why, reportId())), a.look.done)) setAsking(null);
  };
  const decide = async (d: ShopDecision) => {
    const a = { d, s, look: look(d) };
    if (d === "reject" || d === "suspend") return setAsking(a);
    if (d === "restore" && !(await confirm({ title: "إعادة المحل؟", message: "يعود المحل إلى حالته قبل الإيقاف.", confirmLabel: "إعادة" }))) return;
    await send(a, null);
  };
  const wanted = limit === null ? null : parseLimit(limit);
  return (
    <Panel>
      <p className="text-sm font-black">{STATUSES[s.status]}</p>
      {(s.status === "rejected" || s.status === "suspended") && r?.reason && <p className="whitespace-pre-line break-words text-sm">{r.reason}</p>}
      {(review.failed || (!review.loading && !r)) && <p role="alert" className={ALERT}>تعذّر تحميل الطلب. حدّث الصفحة.</p>}
      {waiting && <Compare store={s} change={waiting} />}
      {r && r.documents.length > 0 && <Papers open={(i) => openShopPaper(s.uid, i)} count={r.documents.length} label="المستند" />}
      <div className="flex flex-wrap gap-2">
        {shopDecisions(s.status, r).map((d) => <button key={d} type="button" disabled={busy} onClick={() => void decide(d)} className={cn(look(d).className, "px-4 py-2.5")}>{look(d).label}</button>)}
      </div>
      {r && (role === "super_admin" || role === "admin") && (
        <button type="button" disabled={busy} className={smallButton} onClick={() => setLimitText(String(r.itemsLimit))}><Package size={15} /> القطع: {r.itemsTotal} من {r.itemsLimit}</button>
      )}
      <ReasonSheet key={asking?.d ?? ""} title={asking?.look.label ?? ""} decision={asking?.d ?? null} busy={busy} onClose={() => setAsking(null)} onSend={(w) => asking && void send(asking, w)} />
      <Sheet open={limit !== null} title="الحد الأعلى للقطع" onClose={() => setLimitText(null)} busy={busy}>
        <form className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (wanted) void run(() => setLimit(s.uid, wanted), "تغيّر الحد الأعلى للمحل").then((ok) => ok && setLimitText(null));
        }}>
          <label className="block"><span className="label">عدد القطع</span>
            <input className="input" dir="ltr" inputMode="numeric" maxLength={6} value={limit ?? ""} aria-invalid={!wanted} onChange={(e) => setLimitText(e.target.value)} />
          </label>
          {!wanted && <p className={ALERT}>اكتب رقماً من 1 إلى {LIMIT_MAX}</p>}
          <button type="submit" disabled={busy || !wanted} className="btn-primary w-full">حفظ</button>
        </form>
      </Sheet>
    </Panel>
  );
}

/** Takes a part away from the shop, or puts it back. */
export function ItemStaffPanel({ item: i, onChanged }: { item: PartsItem; onChanged: () => void }) {
  const reviewer = useCanReview(i.ownerId);
  const confirm = useConfirm();
  const { busy, run } = useRuns();
  const [asking, setAsking] = useState(false);
  if (!reviewer) return null;
  const restore = async () => {
    if (!(await confirm({ title: "إعادة القطعة؟", message: "تعود القطعة إلى المحل كما كانت.", confirmLabel: "إعادة" }))) return;
    if (await run(() => restoreItem(i.id), "عادت القطعة إلى المحل")) onChanged();
  };
  const remove = async (w: Why) => {
    if (!(await run(() => removeItem(i.id, reasonOf(w, reportId())), "أُزيلت القطعة وأُبلغ صاحبها"))) return;
    setAsking(false);
    onChanged();
  };
  return (
    <Panel>
      {i.removed ? <p className="text-sm font-bold">أزالتها الإدارة{i.removal && `: ${i.removal}`}</p> : !i.shown && <p className="text-sm font-bold">لا يراها الزبائن الآن</p>}
      {i.removed ? <button type="button" disabled={busy} onClick={() => void restore()} className="btn-secondary">إعادة القطعة</button>
        : <button type="button" disabled={busy} onClick={() => setAsking(true)} className={RED}>إزالة القطعة بسبب</button>}
      <ReasonSheet title="إزالة القطعة بسبب" decision={asking ? "remove" : null} busy={busy} onClose={() => setAsking(false)} onSend={(w) => void remove(w)} />
    </Panel>
  );
}
