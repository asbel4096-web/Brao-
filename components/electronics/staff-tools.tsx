"use client";

/** What staff can do on the page of a product or a store. The buttons follow the role; the server checks it again. */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { FileCheck2, Gauge, Link2Off, LockKeyhole, ShieldCheck, Star, X } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { SmartImage } from "@/components/listing-images/smart-image";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useWatch } from "@/hooks/electronics/use-electronics";
import { CallError, errorMessage, readPrivate, watchStoreChange, type MyStore, type StoreChange } from "@/lib/electronics/client";
import { isListingVisible, isStoreSlug } from "@/lib/electronics/core";
import type { Private } from "@/lib/electronics/form";
import type { Item } from "@/lib/electronics/query";
import {
  PROMO_KINDS, PROMO_LABELS, daysText, isBadgeDecision, listingDecisions, needsWords, reviewProblem, runningPromos, storeDecisions,
  type ListingDecision, type PromoKind, type StoreDecision,
} from "@/lib/electronics/staff";
import { grantPromo, openPaper, retireSlug, reviewListing, reviewStore, watchPapers, type BadgePapers } from "@/lib/electronics/staff-client";
import { MODERATION_REASONS } from "@/lib/moderation/content";
import { cn } from "@/lib/utils";
import { formatDay, smallButton } from "./owner-tools";
import { Chip, Chips } from "./ui";

export type Look = { label: string; done: string; className: string };
export const RED = "btn-secondary text-rose-600 dark:text-rose-400";
const LISTING: Record<ListingDecision, Look> = {
  approve: { label: "قبول ونشر", done: "نُشر الإعلان", className: "btn-success" },
  requestChanges: { label: "طلب تعديل", done: "أُرسل طلب التعديل إلى المالك", className: "btn-secondary" },
  reject: { label: "رفض", done: "رُفض الإعلان", className: "btn-secondary" },
  remove: { label: "حذف الإعلان بسبب", done: "حُذف الإعلان وأُبلغ المالك", className: RED },
  restore: { label: "إعادة الإعلان", done: "عاد الإعلان إلى حالته السابقة", className: "btn-secondary" },
};
const STORE: Record<StoreDecision, Look> = {
  approve: { label: "قبول المتجر", done: "المتجر ظاهر الآن للجميع", className: "btn-success" },
  reject: { label: "رفض المتجر", done: "رُفض المتجر وأُبلغ صاحبه", className: "btn-secondary" },
  verify: { label: "توثيق المتجر", done: "وُثّق المتجر", className: "btn-success" },
  refuse: { label: "رفض التوثيق", done: "رُفض طلب التوثيق وأُبلغ صاحبه", className: "btn-secondary" },
  unverify: { label: "سحب التوثيق", done: "سُحبت شارة التوثيق", className: RED },
  suspend: { label: "إيقاف المتجر", done: "أُوقف المتجر وأُبلغ صاحبه", className: RED },
  restore: { label: "إعادة المتجر", done: "عاد المتجر إلى حالته السابقة", className: "btn-secondary" },
};
const CHANGE: Partial<Record<StoreDecision, Look>> = {
  approve: { label: "قبول التعديل", done: "يظهر المتجر الآن بالتعديل الجديد", className: "btn-success" },
  reject: { label: "رفض التعديل", done: "بقي المتجر كما كان وأُبلغ صاحبه", className: "btn-secondary" },
};

/** The report that led here, read when the decision is sent. */
export const reportId = () => new URLSearchParams(window.location.search).get("report");

/** Nobody reviews what is their own, except the super admin. */
export function useCanReview(ownerId: string) {
  const { user } = useAuth();
  const { can, isSuperAdmin } = useAdminRole();
  return can("listings.approve") && (user?.uid !== ownerId || isSuperAdmin);
}

export type Why = { reasonCode: string; note: string };
/** Asks why. `decision` null keeps it closed. */
export function ReasonSheet({ title, decision, busy, onClose, onSend }: {
  title: string; decision: string | null; busy: boolean; onClose: () => void; onSend: (w: Why) => void;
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
          <span className="label">{withReasons ? "توضيح يصل إلى المالك (اختياري)" : "التعديل المطلوب من المالك"}</span>
          <textarea className="input" rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="button" className="btn-primary w-full" disabled={!!problem || busy} onClick={() => onSend({ reasonCode, note: note.trim() })}>
          {problem ?? "إرسال القرار"}
        </button>
      </div>
    </Sheet>
  );
}

export const Panel = ({ children }: { children: ReactNode }) => (
  <section dir="rtl" className="space-y-4 rounded-3xl border border-brand-200 bg-brand-50/60 p-4 dark:border-brand-800 dark:bg-brand-900/20">
    <p className="flex items-center gap-2 text-sm font-black text-brand-800 dark:text-brand-200"><ShieldCheck size={17} /> إجراءات الإدارة</p>
    {children}
  </section>
);

/** Opens private papers one at a time. Each opening is recorded by the server. */
export function Papers({ open: read, count, label }: { open: (index: number) => Promise<string>; count: number; label: string }) {
  const toast = useToast();
  const [shown, setShown] = useState<{ index: number; src: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const open = async (index: number) => {
    setBusy(true);
    try {
      setShown({ index, src: await read(index) });
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: count }, (_, i) => (
        <button key={i} type="button" disabled={busy} className={smallButton} onClick={() => open(i)}><FileCheck2 size={15} /> {label} {count > 1 && i + 1}</button>
      ))}
      {shown && (
        <div role="dialog" aria-modal="true" aria-label={`${label} ${shown.index + 1}`} className="fixed inset-0 z-[100] grid place-items-center bg-black p-4"
          onKeyDown={(e) => e.key === "Escape" && setShown(null)}>
          {/* The picture is inside the page: no link to it exists. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown.src} alt={`${label} ${shown.index + 1}`} className="max-h-full max-w-full object-contain" />
          <button type="button" autoFocus onClick={() => setShown(null)} aria-label="إغلاق" className="absolute left-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/20 text-white">
            <X size={22} />
          </button>
        </div>
      )}
    </div>
  );
}

const Fact = ({ label, value }: { label: string; value: string | null }) => (
  <div className="flex justify-between gap-4 py-1.5"><dt className="text-slate-500 dark:text-slate-400">{label}</dt><dd dir="ltr" className="break-all font-bold">{value ?? "-"}</dd></div>
);

/* ------------------------------ a listing ------------------------------ */
export function ListingStaffPanel({ listing: l }: { listing: Item }) {
  const { user } = useAuth();
  const { can } = useAdminRole();
  const toast = useToast(), confirm = useConfirm();
  // Each decision keeps the version it was pressed on: the owner may save another one while a sheet is open.
  const [asking, setAsking] = useState<{ d: ListingDecision; l: Item } | null>(null);
  // The server found bought time on it, and says what is left of its price.
  const [paid, setPaid] = useState<{ l: Item; why: Partial<Why>; message: string } | null>(null);
  const [invoice, setInvoice] = useState<Item | null>(null);
  const [read, setRead] = useState<{ revision: number; data: Private } | null>(null);
  const hidden = read?.revision === l.revision ? read.data : null;
  const [busy, setBusy] = useState(false);
  const reviewer = useCanReview(l.ownerId);
  const feature = can("listings.feature");
  if (!reviewer && !feature) return null;
  const decisions = reviewer ? listingDecisions(l) : [];

  const run = async (what: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await what();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const send = (l: Item, decision: ListingDecision, o: Partial<Why> & { invoiceVerified?: boolean; refund?: boolean } = {}) => run(async () => {
    try {
      await reviewListing(l, decision, { ...o, reportId: reportId() });
    } catch (e) {
      if (!(e instanceof CallError) || e.reason !== "paid-content") throw e;
      setAsking(null);
      return setPaid({ l, why: o, message: e.message });
    }
    toast.success(LISTING[decision].done);
    setPaid(null);
    setAsking(null);
    setInvoice(null);
  });
  const decide = (d: ListingDecision) => {
    if (needsWords(d)) return setAsking({ d, l });
    if (d === "approve") {
      return void run(async () => {
        // Someone has to say whether the invoice is good: the badge is shown to buyers.
        const papers = l.hasInvoice ? await readPrivate(l.id) : null;
        if (papers) setRead({ revision: l.revision, data: papers });
        if (papers?.invoicePaths.length) setInvoice(l);
        else await send(l, d);
      });
    }
    void confirm({ title: "إعادة الإعلان؟", message: "يعود الإعلان إلى حالته قبل الحذف.", confirmLabel: "إعادة" }).then((ok) => (ok ? send(l, d) : undefined));
  };

  return (
    <Panel>
      {decisions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {decisions.map((d) => (
            <button key={d} type="button" disabled={busy} onClick={() => decide(d)} className={cn(LISTING[d].className, "px-4 py-2.5")}>{LISTING[d].label}</button>
          ))}
        </div>
      )}
      {reviewer && (hidden ? (
        <div className="space-y-2">
          <dl className="card divide-y divide-slate-100 px-4 py-2 text-sm dark:divide-slate-800">
            <Fact label="IMEI" value={hidden.imei} />
            <Fact label="الرقم التسلسلي" value={hidden.serial} />
            <Fact label="هاتف البائع" value={hidden.contactPhone} />
          </dl>
          {hidden.invoicePaths.length ? <Papers open={(i) => openPaper({ listingId: l.id }, i)} count={hidden.invoicePaths.length} label="الفاتورة" />
            : <p className="text-xs text-slate-500 dark:text-slate-400">لم يرفع البائع فاتورة.</p>}
        </div>
      ) : (
        <button type="button" disabled={busy} className={smallButton} onClick={() => run(async () => setRead({ revision: l.revision, data: await readPrivate(l.id) }))}>
          <LockKeyhole size={15} /> البيانات الخاصة: IMEI والفاتورة
        </button>
      ))}
      {feature && <Promos listing={l} mine={user?.uid === l.ownerId} busy={busy} run={run} />}
      {can("settings.edit") && (
        <Link href={`/admin/electronics?tab=quotas&uid=${encodeURIComponent(l.ownerId)}`} className={smallButton}><Gauge size={15} /> حصة إعلانات هذا الحساب</Link>
      )}
      <ReasonSheet key={asking?.d ?? ""} title={asking ? LISTING[asking.d].label : ""} decision={asking?.d ?? null} busy={busy}
        onClose={() => setAsking(null)} onSend={(w) => asking && send(asking.l, asking.d, w)} />
      <Sheet open={paid !== null} title="لهذا الإعلان ترويج مدفوع" onClose={() => setPaid(null)} busy={busy}>
        <div className="space-y-4">
          <p className="text-sm font-bold leading-7 text-slate-700 dark:text-slate-200">{paid?.message}</p>
          <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">إن أعدت المبلغ انتهت المدة. وإن لم تعده بقيت المدة محفوظة وعادت إن أعدت الإعلان. يُسجَّل قرارك.</p>
          <button type="button" className="btn-danger w-full" disabled={busy} onClick={() => paid && send(paid.l, "remove", { ...paid.why, refund: true })}>احذف وأعد المبلغ إلى البائع</button>
          <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => paid && send(paid.l, "remove", { ...paid.why, refund: false })}>احذف دون إعادة المبلغ</button>
        </div>
      </Sheet>
      <Sheet open={invoice !== null} title="هل الفاتورة سليمة؟" onClose={() => setInvoice(null)} busy={busy}>
        <div className="space-y-4">
          <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">إن وثّقتها ظهرت للمشترين علامة «فاتورة موثّقة». افتحها وقارنها بالجهاز أولاً.</p>
          {hidden ? <Papers open={(i) => openPaper({ listingId: l.id }, i)} count={hidden.invoicePaths.length} label="الفاتورة" />
            : <p role="alert" className="text-sm font-bold text-rose-600">عدّل المالك الإعلان. أغلق هذه النافذة وراجعه من جديد.</p>}
          <button type="button" className="btn-success w-full" disabled={busy} onClick={() => invoice && send(invoice, "approve", { invoiceVerified: true })}>سليمة: انشر ووثّق الفاتورة</button>
          <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => invoice && send(invoice, "approve", { invoiceVerified: false })}>انشر دون توثيق الفاتورة</button>
        </div>
      </Sheet>
    </Panel>
  );
}

/** Free paid places: what runs now, more of it, or an end to it. */
export function Promos({ listing: l, mine, busy, run, onChanged }: {
  listing: Item; mine: boolean; busy: boolean; run: (what: () => Promise<unknown>) => Promise<void>; onChanged?: () => void;
}) {
  const toast = useToast();
  const [kind, setKind] = useState<PromoKind>("featuredUntil");
  const [stopping, setStopping] = useState<PromoKind | null>(null);
  const [reason, setReason] = useState("");
  const now = Date.now(), on = runningPromos(l, now);
  const give = !mine && isListingVisible(l.status, l.expiresAt, now);
  if (!on.length && !give) return null;
  const change = (k: PromoKind, days: number, why = "") => run(async () => {
    await grantPromo(l.id, k, days, why);
    toast.success(days ? "أُضيفت المدة وأُبلغ المالك" : "توقّف الترويج وأُبلغ المالك");
    setStopping(null);
    setReason("");
    onChanged?.();
  });
  return (
    <div className="space-y-2">
      {on.map(({ kind: k, until }) => (
        <p key={k} className="flex flex-wrap items-center gap-2 text-sm">
          <Star size={15} className="text-action-600" /> <b>{PROMO_LABELS[k]}</b> حتى {formatDay(until)}
          <button type="button" disabled={busy} className={cn(smallButton, "text-rose-600 dark:text-rose-400")} onClick={() => setStopping(k)}>إيقاف</button>
        </p>
      ))}
      {give && (
        <div className="space-y-2">
          <p className="label">ترويج مجاني</p>
          <Chips options={PROMO_LABELS} value={kind} onChange={(k) => k && setKind(k as PromoKind)} />
          <div className="flex flex-wrap gap-2">
            {[3, 7, 15, 30].map((d) => <button key={d} type="button" disabled={busy} className={smallButton} onClick={() => change(kind, d)}>أضف {daysText(d)}</button>)}
          </div>
        </div>
      )}
      <Sheet open={stopping !== null} title={stopping ? `إيقاف: ${PROMO_LABELS[stopping]}` : ""} onClose={() => setStopping(null)} busy={busy}>
        <div className="space-y-4">
          <label className="block">
            <span className="label">السبب، ويصل إلى المالك</span>
            <textarea className="input" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button type="button" className="btn-danger w-full" disabled={busy || reason.trim().length < 3} onClick={() => stopping && change(stopping, 0, reason.trim())}>إيقاف الترويج الآن</button>
        </div>
      </Sheet>
    </div>
  );
}

/* ------------------------------ a store ------------------------------ */
type Face = { name: string; logo: string | null; cover: string | null };
/** The new name and pictures beside the ones everybody sees now. */
export function Compare({ store: s, change: c }: { store: Face; change: Face }) {
  const side = (title: string, x: Face) => (
    <div className="card overflow-hidden p-0">
      <p className="px-3 py-2 text-xs font-bold text-slate-500 dark:text-slate-400">{title}</p>
      <div className="relative h-24 bg-slate-200 dark:bg-slate-800">{x.cover && <SmartImage src={x.cover} alt={`غلاف المتجر (${title})`} boxRatio={3} sizes="400px" />}</div>
      <div className="flex items-center gap-3 p-3">
        <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          {x.logo && <SmartImage src={x.logo} alt={`شعار المتجر (${title})`} boxRatio={1} sizes="56px" />}
        </span>
        <b className="min-w-0 break-words">{x.name}</b>
      </div>
    </div>
  );
  return <div className="grid gap-3 sm:grid-cols-2">{side("الظاهر الآن", s)}{side("المطلوب", c)}</div>;
}

type Asked = { d: "slug"; slug: string } | { d: StoreDecision; store: MyStore; request: number | null; look: Look };

export function StoreStaffPanel({ store: s }: { store: MyStore }) {
  const { can } = useAdminRole();
  const reviewer = useCanReview(s.uid);
  const toast = useToast(), confirm = useConfirm();
  const change = useWatch<StoreChange>(reviewer && s.needsRecheck ? `staff change ${s.uid}` : null, (cb, onErr) => watchStoreChange(s.uid, cb, onErr));
  const papers = useWatch<BadgePapers>(reviewer ? `staff papers ${s.uid}` : null, (cb, onErr) => watchPapers(s.uid, cb, onErr));
  // As for a listing: the decision is about what was on the page when it was pressed.
  const [asking, setAsking] = useState<Asked | null>(null);
  const [oldSlug, setOldSlug] = useState("");
  const [busy, setBusy] = useState(false);
  if (!reviewer) return null;
  const badge = papers.value;
  const recheck = s.status === "approved" && s.needsRecheck;
  const look = (d: StoreDecision): Look => (recheck && CHANGE[d]) || STORE[d];
  // The new pictures and the papers have to be seen before a decision about them.
  const unread = recheck && (change.loading || change.failed);
  const decisions = storeDecisions(s, badge?.status ?? null).filter((d) => !(unread && (d === "approve" || d === "reject")));

  const about = (d: StoreDecision): Asked => ({ d, store: s, request: isBadgeDecision(d) ? badge?.revision ?? null : null, look: look(d) });
  const send = async (a: Asked, w?: Why) => {
    setBusy(true);
    try {
      if (a.d === "slug") {
        await retireSlug(s.uid, a.slug, w?.reasonCode ?? "", w?.note ?? "");
        toast.success("أُزيل الرابط ولن يأخذه أحد من جديد");
        setOldSlug("");
      } else {
        await reviewStore(a.store, a.d, a.request, { ...w, reportId: reportId() });
        toast.success(a.look.done);
      }
      setAsking(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const decide = async (d: StoreDecision) => {
    const a = about(d);
    if (needsWords(d)) return setAsking(a);
    if (d === "restore" && !(await confirm({ title: "إعادة المتجر؟", message: "يعود المتجر إلى حالته قبل الإيقاف.", confirmLabel: "إعادة" }))) return;
    if (d === "verify" && !(await confirm({ title: "توثيق المتجر؟", message: "تظهر شارة التوثيق للجميع. تأكد من المستندات أولاً.", confirmLabel: "توثيق" }))) return;
    await send(a);
  };

  return (
    <Panel>
      {recheck && (change.value ? <Compare store={s} change={change.value} />
        : change.failed ? <p role="alert" className="text-sm font-bold text-rose-600">تعذّر تحميل التعديل المطلوب. حدّث الصفحة.</p> : null)}
      {papers.failed && <p role="alert" className="text-sm font-bold text-rose-600">تعذّر تحميل طلب التوثيق. حدّث الصفحة.</p>}
      {badge && (
        <div className="space-y-2">
          <p className="text-sm font-bold">{badge.status === "pending" ? "يطلب صاحب المتجر توثيقه" : "مستندات التوثيق"}</p>
          {badge.note && <p className="whitespace-pre-line break-words text-sm text-slate-600 dark:text-slate-300">{badge.note}</p>}
          <Papers open={(i) => openPaper({ storeId: s.uid }, i)} count={badge.documents} label="المستند" />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {decisions.map((d) => (
          <button key={d} type="button" disabled={busy} onClick={() => decide(d)} className={cn(look(d).className, "px-4 py-2.5")}>{look(d).label}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {s.slug && (
          <button type="button" disabled={busy} className={cn(smallButton, "text-rose-600 dark:text-rose-400")} onClick={() => setAsking({ d: "slug", slug: s.slug ?? "" })}>
            <Link2Off size={15} /> إزالة الرابط «<bdi>{s.slug}</bdi>»
          </button>
        )}
        {can("settings.edit") && (
          <Link href={`/admin/electronics?tab=quotas&uid=${encodeURIComponent(s.uid)}`} className={smallButton}><Gauge size={15} /> حصة إعلانات هذا الحساب</Link>
        )}
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setAsking({ d: "slug", slug: oldSlug.trim() }); }}>
        <label className="min-w-0 flex-1">
          <span className="label">رابط قديم ما زال يفتح هذا المتجر</span>
          <input className="input" dir="ltr" placeholder="old-name" value={oldSlug} onChange={(e) => setOldSlug(e.target.value)} />
        </label>
        <button type="submit" disabled={busy || !isStoreSlug(oldSlug.trim())} className={cn(smallButton, "min-h-[44px]")}><Link2Off size={15} /> إزالته</button>
      </form>
      <ReasonSheet key={asking?.d ?? ""} title={!asking ? "" : asking.d === "slug" ? `إزالة الرابط «${asking.slug}»` : asking.look.label} decision={!asking ? null : asking.d === "slug" ? "remove" : asking.d} busy={busy}
        onClose={() => setAsking(null)} onSend={(w) => asking && send(asking, w)} />
    </Panel>
  );
}
