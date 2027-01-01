"use client";

/** The seller's listings of every section in one list. The server says which buttons each one has. */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarClock, ChevronRight, Eye, Loader2, Package, Search } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { Chip, LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useDashboard } from "@/hooks/merchant/use-dashboard";
import { departmentLabel, DEPARTMENTS } from "@/lib/merchant/core";
import {
  CAP, GROUPS, actionLabel, editHref, endsSoon, filterRows, groupOf, moreHref, rowHref, stateLabel, type Group, type Row, type State,
} from "@/lib/merchant/dashboard";
import { cn, formatNumber, formatPrice } from "@/lib/utils";

const TONES: Record<State, string> = {
  active: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200",
  review: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200",
  fix: "bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200",
  paused: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  quota: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200",
  expired: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  sold: "bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-200",
  blocked: "bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200",
  hidden: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
};
const small = "inline-flex min-h-11 items-center justify-center rounded-xl border px-3 text-xs font-black transition disabled:opacity-60";
const plain = "border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800";
const day = (ms: number) => new Date(ms).toLocaleDateString("ar-LY", { day: "numeric", month: "long" });

export type Act = (r: Row, action: string) => Promise<void>;
export function ListingRow({ row: r, now, busy, act }: { row: Row; now: number; busy: string | null; act: Act }) {
  const confirm = useConfirm();
  const press = async (action: string) => {
    if (action === "sold" && r.source === "electronics" && !(await confirm({
      title: "تم بيع المنتج؟", message: "هذا الإجراء نهائي: يختفي الإعلان ولا يعود للبيع.", confirmLabel: "نعم، تم البيع", tone: "warning",
    }))) return;
    await act(r, action);
  };
  const ending = endsSoon(r, now) && r.expiresAt !== null;
  return (
    <li className="card p-3" aria-busy={busy === r.id}>
      <div className="flex gap-3">
        <span className="relative grid h-20 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
          {r.image ? <SmartImage src={r.image} alt="" boxRatio={1.2} sizes="96px" /> : <Package size={26} aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <Link href={rowHref(r)} className="line-clamp-2 break-words text-sm font-black leading-6 text-slate-900 hover:underline dark:text-white">{r.title || "إعلان بلا عنوان"}</Link>
          <p className="text-xs text-slate-500 dark:text-slate-400">{[r.price > 0 && formatPrice(r.price), departmentLabel(r.department)].filter(Boolean).join("، ")}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className={cn("rounded-full px-2.5 py-1 font-bold", TONES[r.state])}>{stateLabel(r.state)}</span>
            <span className="inline-flex items-center gap-1"><Eye size={14} aria-hidden="true" /> {formatNumber(r.views)} مشاهدة</span>
            {ending && <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300"><CalendarClock size={14} aria-hidden="true" /> ينتهي {day(r.expiresAt as number)}</span>}
          </div>
        </div>
      </div>
      {r.reason && <p className="mt-2 whitespace-pre-line break-words rounded-xl bg-rose-50 p-2.5 text-xs leading-6 text-rose-900 dark:bg-rose-950/40 dark:text-rose-100">{r.reason}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {r.actions.map((a) => a === "edit"
          ? <Link key={a} href={editHref(r)} className={cn(small, plain)}>{actionLabel(a)}</Link>
          : (
            <button key={a} type="button" disabled={busy !== null} onClick={() => void press(a)}
              className={cn(small, a === "republish" || a === "renew" ? "border-brand-700 bg-brand-700 text-white hover:bg-brand-800" : plain)}>
              {actionLabel(a)}
            </button>
          ))}
        <Link href={moreHref(r)} className={cn(small, "border-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800")}>المزيد</Link>
        {busy === r.id && <Loader2 size={18} className="animate-spin text-brand-600" aria-label="جارٍ التنفيذ" />}
      </div>
      {r.source === "listings" && r.actions.includes("republish") && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">عند إعادة النشر يعود الإعلان إلى المراجعة.</p>}
    </li>
  );
}

const NAMES: Record<string, string> = { listings: "السيارات وقطع الغيار والخدمات", electronics: "الإلكترونيات", real_estate: "العقارات" };
/** What did not load is said by name: a list without it must not read as complete. */
export function Incomplete({ failed, stale, onRetry }: { failed: string[]; stale: boolean; onRetry: () => void }) {
  const missing = failed.map((f) => NAMES[f]).filter(Boolean);
  if (!missing.length && !stale) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
      <span>{stale ? "تعذّر التحديث. هذه آخر بيانات وصلت." : `تعذّر تحميل إعلانات: ${missing.join("، ")}. الأعداد لا تشملها.`}</span>
      <Retry onClick={onRetry} />
    </div>
  );
}

const PAGE = 40;
export function MerchantListings({ uid }: { uid: string }) {
  const d = useDashboard(uid);
  const params = useSearchParams(), router = useRouter(), path = usePathname();
  const group = groupOf(params.get("group")), asked = params.get("department");
  const department = DEPARTMENTS.some((x) => x.id === asked) ? asked : null;
  const [text, setText] = useState("");
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [group, department, text]);
  const rows = useMemo(() => (d.value ? filterRows(d.value.rows, { text, department, group }, d.value.now) : []), [d.value, text, department, group]);
  const go = (next: { group?: Group; department?: string | null }) => {
    const q = new URLSearchParams(), g = next.group ?? group, dep = next.department === undefined ? department : next.department;
    if (g !== "all") q.set("group", g);
    if (dep) q.set("department", dep);
    router.replace(`${path}${q.size ? `?${q}` : ""}`, { scroll: false });
  };
  const back = <Link href="/my-store" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-brand-700 hover:underline dark:text-brand-300"><ChevronRight size={16} /> متجري</Link>;
  const title = <h1 className="text-2xl font-black text-slate-900 dark:text-white">إعلانات المتجر</h1>;
  if (d.failed) return <>{back}{title}<Message icon={Package} text={LOAD_FAILED} action={<Retry onClick={() => void d.reload()} />} /></>;
  if (!d.value) return <>{back}{title}<Loading /></>;
  const present = DEPARTMENTS.filter((x) => d.value!.rows.some((r) => r.department === x.id));
  return (
    <div className="space-y-4">
      <div>{back}{title}</div>
      <label className="relative block">
        <span className="sr-only">ابحث في إعلاناتك</span>
        <Search size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input type="search" className="input pr-11" placeholder="العنوان أو رقم VIN أو رقم القطعة" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2" role="group" aria-label="حالة الإعلان">
        {GROUPS.map((g) => <Chip key={g.id} selected={g.id === group} onClick={() => go({ group: g.id })}>{g.label}</Chip>)}
      </div>
      {present.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="القسم">
          <Chip selected={department === null} onClick={() => go({ department: null })}>كل الأقسام</Chip>
          {present.map((x) => <Chip key={x.id} selected={x.id === department} onClick={() => go({ department: x.id })}>{x.label}</Chip>)}
        </div>
      )}
      <Incomplete failed={d.value.failed} stale={d.stale} onRetry={() => void d.reload()} />
      {rows.length === 0 ? (
        d.value.rows.length || d.value.failed.some((f) => NAMES[f])
          ? <Message icon={Search} text="لا إعلانات بهذه التصفية" action={<button type="button" className="btn-secondary" onClick={() => (setText(""), go({ group: "all", department: null }))}>عرض الكل</button>} />
          : <Message icon={Package} text="لم تضف أي إعلان بعد" action={<Link href="/my-store" className="btn-primary">أضف من متجري</Link>} />
      ) : (
        <>
          <p className="text-xs text-slate-500 dark:text-slate-400" role="status">{formatNumber(rows.length)} إعلان</p>
          <ul className="space-y-3">{rows.slice(0, shown).map((r) => <ListingRow key={`${r.source} ${r.id}`} row={r} now={d.value!.now} busy={d.busy} act={d.act} />)}</ul>
          {rows.length > shown && <button type="button" className="btn-secondary w-full" onClick={() => setShown(shown + PAGE)}>عرض المزيد</button>}
        </>
      )}
      {d.value.truncated.length > 0 && (
        <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">تظهر أحدث {CAP} إعلان من: {d.value.truncated.map((s) => NAMES[s]).join("، ")}. تجد الأقدم في صفحة القسم نفسه.</p>
      )}
    </div>
  );
}
