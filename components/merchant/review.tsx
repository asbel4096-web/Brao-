"use client";

/** New merchants and changed names, types or pictures of shown ones. The server checks every decision again. */
import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Search, Store as StoreIcon } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { formatDay, smallButton, Strip } from "@/components/electronics/owner-tools";
import { ReasonSheet, useCanReview, type Why } from "@/components/electronics/staff-tools";
import { Chips, FeedGrid, Loading, Message, Retry } from "@/components/electronics/ui";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useFeed } from "@/hooks/electronics/use-electronics";
import { errorMessage } from "@/lib/electronics/client";
import { fetchReviews, findReview, reviewMerchant, type Review } from "@/lib/merchant/client";
import { departmentLabel, paymentLabel, typeLabel, type Merchant } from "@/lib/merchant/core";
import { decisionsOf, type Decision, type Identity } from "@/lib/merchant/form";
import { cn } from "@/lib/utils";

const LISTS = { pending: "جديد", changes: "تعديلات", approved: "منشورة", rejected: "مرفوضة", suspended: "موقوفة" };
const STATUS: Record<string, string> = { pending: "بانتظار المراجعة", approved: "منشور", rejected: "مرفوض", suspended: "موقوف" };
const DOTS: Record<string, string> = { pending: "bg-amber-500", approved: "bg-emerald-500" };
const RED = "btn-secondary text-rose-600 dark:text-rose-400";
type Look = { label: string; done: string; className: string };
const LOOK: Record<Decision, Look> = {
  approve: { label: "قبول المتجر", done: "صفحة المتجر الموحّدة ظاهرة الآن", className: "btn-success" },
  reject: { label: "رفض المتجر", done: "رُفض المتجر وأُبلغ صاحبه", className: "btn-secondary" },
  suspend: { label: "إيقاف المتجر", done: "أُوقف المتجر وأُبلغ صاحبه", className: RED },
  restore: { label: "إعادة المتجر", done: "عاد المتجر إلى حالته السابقة", className: "btn-secondary" },
};
const CHANGE: Partial<Record<Decision, Look>> = {
  approve: { label: "قبول التعديل", done: "يظهر المتجر الآن بالتعديل الجديد", className: "btn-success" },
  reject: { label: "رفض التعديل", done: "بقي المتجر كما كان وأُبلغ صاحبه", className: "btn-secondary" },
};

export function MerchantReviews() {
  const { can, loading } = useAdminRole();
  if (loading) return <Loading />;
  if (!can("listings.approve")) return <Message icon={StoreIcon} text="لا تملك صلاحية مراجعة المتاجر" />;
  return <Queue />;
}

function Queue() {
  const toast = useToast();
  const [list, setList] = useState("pending");
  const [asked, setAsked] = useState("");
  const [found, setFound] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const feed = useFeed<Review>(`merchants ${list}`, (c) => fetchReviews(list, c), (r) => r.merchant.uid, () => true);
  const find = async () => {
    // A link of the page is accepted too.
    const uid = asked.trim().split(/[?#]/)[0].split("/").filter(Boolean).pop() ?? "";
    if (!uid) return setFound(null);
    setBusy(true);
    try {
      const r = await findReview(uid);
      setFound(r);
      if (!r) toast.info("لا يوجد متجر موحّد لهذا الحساب");
    } catch {
      toast.error("تعذّر البحث. تحقّق من اتصالك ثم حاول مجدداً.");
    }
    setBusy(false);
  };
  return (
    <div className="space-y-5" dir="rtl">
      <h1 className="text-xl font-black text-slate-900 dark:text-white">مراجعة المتاجر</h1>
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), void find())}>
        <input className="input flex-1" dir="ltr" value={asked} onChange={(e) => setAsked(e.target.value)} aria-label="رقم الحساب أو رابط صفحته" placeholder="رقم الحساب أو رابط صفحته" />
        <button type="submit" className="btn-secondary" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} بحث</button>
      </form>
      {found && (
        <section className="space-y-2" aria-label="نتيجة البحث">
          <Card key={`${found.merchant.uid} ${found.merchant.revision}`} review={found} onDone={() => (setFound(null), setAsked(""), feed.refresh())} />
          <button type="button" className={smallButton} onClick={() => setFound(null)}>إغلاق النتيجة</button>
        </section>
      )}
      <Chips options={LISTS} value={list} onChange={(s) => s && setList(s)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">الأقدم أولاً.</p>
        <Retry onClick={feed.refresh} label="تحديث" />
      </div>
      <FeedGrid feed={feed} idOf={(r) => r.merchant.uid} className="grid grid-cols-1 gap-4 xl:grid-cols-2"
        card={(r) => <Card review={r} onDone={feed.refresh} />}
        empty={<Message icon={StoreIcon} text={list === "pending" ? "لا توجد متاجر تنتظر المراجعة" : list === "changes" ? "لا توجد تعديلات تنتظر المراجعة" : "لا توجد متاجر هنا"} />} />
    </div>
  );
}

function Face({ title, of: x }: { title: string; of: Identity }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
      {title && <p className="px-3 py-2 text-xs font-bold text-slate-500 dark:text-slate-400">{title}</p>}
      <div className="relative h-28 bg-slate-200 dark:bg-slate-800">{x.cover && <SmartImage src={x.cover} alt={`غلاف المتجر ${title}`} boxRatio={3} sizes="500px" />}</div>
      <div className="flex items-center gap-3 p-3">
        <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          {x.logo && <SmartImage src={x.logo} alt={`شعار المتجر ${title}`} boxRatio={1} sizes="56px" />}
        </span>
        <span className="min-w-0">
          <b className="block break-words text-slate-900 dark:text-white">{x.name}</b>
          <span className="block text-xs text-slate-500 dark:text-slate-400">{typeLabel(x.type)}</span>
        </span>
      </div>
    </div>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-wrap gap-x-2">
    <dt className="font-bold text-slate-500 dark:text-slate-400">{label}:</dt>
    <dd className="min-w-0 break-words text-slate-800 dark:text-slate-100">{children}</dd>
  </div>
);
const Phones = ({ of: x }: { of: { phone: string; whatsapp: string } }) => <span dir="ltr">{[...new Set([x.phone, x.whatsapp])].filter(Boolean).join(" / ")}</span>;

function Details({ merchant: m }: { merchant: Merchant }) {
  return (
    <dl className="space-y-1.5 text-sm leading-6">
      <Row label="الأقسام">{m.departments.map(departmentLabel).join("، ")}</Row>
      <Row label="المدينة">{m.city}</Row>
      {(m.phone || m.whatsapp) && <Row label="الأرقام"><Phones of={m} /></Row>}
      {m.bio && <Row label="النبذة"><span className="whitespace-pre-line">{m.bio}</span></Row>}
      {Object.entries(m.social).map(([k, url]) => <Row key={k} label={k}><span dir="ltr" className="break-all">{url}</span></Row>)}
      {m.paymentMethods.length > 0 && <Row label="الدفع">{m.paymentMethods.map(paymentLabel).join("، ")}</Row>}
      {m.branches.map((b) => <Row key={b.id} label="فرع">{[b.name, b.city, b.address].filter(Boolean).join("، ")} {(b.phone || b.whatsapp) && <Phones of={b} />}</Row>)}
    </dl>
  );
}

function Card({ review: { merchant: m, change }, onDone }: { review: Review; onDone: () => void }) {
  const toast = useToast(), confirm = useConfirm();
  const reviewer = useCanReview(m.uid);
  const [asking, setAsking] = useState<Decision | null>(null);
  const [busy, setBusy] = useState(false);
  // Two quick presses come before the button is disabled.
  const sending = useRef(false);
  const recheck = m.status === "approved" && m.needsRecheck, waiting = recheck && change && !change.rejected ? change : null;
  const look = (d: Decision) => (recheck && CHANGE[d]) || LOOK[d];
  // What was asked for has to be seen before a decision about it.
  const decisions = decisionsOf(m).filter((d) => !(recheck && !waiting && (d === "approve" || d === "reject")));
  const send = async (d: Decision, why?: Why) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await reviewMerchant(m, d, why);
      toast.success(look(d).done);
      setAsking(null);
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    sending.current = false;
    setBusy(false);
  };
  const decide = async (d: Decision) => {
    if (d === "reject" || d === "suspend") return setAsking(d);
    if (d === "restore" && !(await confirm({ title: "إعادة المتجر؟", message: "يعود المتجر إلى حالته قبل الإيقاف.", confirmLabel: "إعادة" }))) return;
    await send(d);
  };
  return (
    <article className="card space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-2 font-bold"><i className={cn("h-2.5 w-2.5 rounded-full", DOTS[m.status] ?? "bg-rose-500")} /> {STATUS[m.status] ?? m.status}{m.createdAt ? `، ${formatDay(m.createdAt)}` : ""}</span>
        <Link href={`/traders/${encodeURIComponent(m.uid)}`} target="_blank" className={smallButton}><ExternalLink size={14} /> صفحة الحساب</Link>
      </div>
      {waiting ? <div className="grid gap-3 sm:grid-cols-2"><Face title="الظاهر الآن" of={m} /><Face title="المطلوب" of={waiting} /></div> : <Face title="" of={m} />}
      <Details merchant={m} />
      <p dir="ltr" className="break-all text-left text-[11px] text-slate-400">{m.uid}</p>
      {m.reviewReason && <Strip title="سبب القرار السابق" why={m.reviewReason} />}
      {!reviewer ? <p className="text-xs font-bold text-slate-500 dark:text-slate-400">هذا متجرك، يراجعه مشرف آخر.</p> : (
        <>
          <div className="flex flex-wrap gap-2">
            {decisions.map((d) => <button key={d} type="button" disabled={busy} onClick={() => decide(d)} className={cn(look(d).className, "px-4 py-2.5")}>{look(d).label}</button>)}
          </div>
          {decisions.includes("suspend") && (
            <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">«إيقاف المتجر» يلغي الصفحة الموحّدة فقط. لإخفاء الحساب وإعلاناته استخدم حظر الحساب.</p>
          )}
        </>
      )}
      <ReasonSheet title={asking ? look(asking).label : ""} decision={asking} busy={busy} onClose={() => setAsking(null)} onSend={(w) => asking && void send(asking, w)} />
    </article>
  );
}
