"use client";

/** What the seller sees first in «متجري»: what waits for an answer, the listings, how they do, and where the rest is managed. */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, CircleCheck, CreditCard, HandCoins, MessagesSquare, Plus, Store as StoreIcon, Users } from "lucide-react";
import { LinkTile, LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { useDashboard } from "@/hooks/merchant/use-dashboard";
import { departmentLabel } from "@/lib/merchant/core";
import { attentionHref, attentionLabel, rowHref, sinceText, type Dashboard, type SectionFigures } from "@/lib/merchant/dashboard";
import { cn, formatNumber } from "@/lib/utils";
import { Incomplete, ListingRow } from "./listings";

const LIST = "/my-store/listings";
const Head = ({ children }: { children: ReactNode }) => <h2 className="mb-3 text-lg font-black text-slate-900 dark:text-white">{children}</h2>;
/** What the attention list is made of, besides the listings. */
const WAITING: Record<string, string> = { change: "تعديل المتجر", appointments: "المواعيد", offers: "عروض الأسعار", chats: "المحادثات", subscriptions: "الاشتراكات" };

export function MerchantDashboard({ uid, departments, onEdit }: { uid: string; departments: string[]; onEdit: () => void }) {
  const d = useDashboard(uid);
  if (d.failed) return <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => void d.reload()} />} />;
  if (!d.value) return <Loading />;
  const v = d.value, retry = () => void d.reload();
  return (
    <div className="space-y-8" aria-busy={d.loading}>
      <Incomplete failed={v.failed} stale={d.stale} onRetry={retry} />
      <AttentionList value={v} onEdit={onEdit} onRetry={retry} />
      <Counts value={v} />
      <Performance value={v} departments={departments} onRetry={retry} />
      {v.rows.length > 0 && (
        <section>
          <Head>أحدث إعلاناتك</Head>
          <ul className="space-y-3">{v.rows.slice(0, 5).map((r) => <ListingRow key={`${r.source} ${r.id}`} row={r} now={v.now} busy={d.busy} act={d.act} />)}</ul>
          <Link href={LIST} className="btn-secondary mt-3 w-full">كل الإعلانات</Link>
        </section>
      )}
      <Manage departments={departments} />
    </div>
  );
}

function AttentionList({ value: v, onEdit, onRetry }: { value: Dashboard; onEdit: () => void; onRetry: () => void }) {
  const unknown = v.failed.map((f) => WAITING[f]).filter(Boolean);
  const line = "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-right text-sm font-bold text-slate-900 transition hover:bg-slate-50 dark:text-white dark:hover:bg-slate-800";
  return (
    <section>
      <Head>يحتاج انتباهك</Head>
      <div className="card overflow-hidden">
        {v.attention.length > 0 && (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {v.attention.map((a) => {
              const href = attentionHref(a.key, a.target), stopped = a.key === "store_suspended";
              const inside = (
                <>
                  <span className="min-w-0 flex-1">{attentionLabel(a.key)}</span>
                  {href && a.key !== "subscription" && <b className="grid h-7 min-w-7 place-items-center rounded-full bg-action-500 px-2 text-xs text-white">{formatNumber(a.count)}</b>}
                  {!stopped && <ChevronLeft size={18} className="text-slate-400" aria-hidden="true" />}
                </>
              );
              return (
                <li key={`${a.key} ${a.target ?? ""}`}>
                  {href ? <Link href={href} className={line}>{inside}</Link>
                    // A suspended store cannot be edited; its reason is at the top of the page.
                    : stopped ? <p className={cn(line, "hover:bg-transparent dark:hover:bg-transparent")}>{inside}</p>
                    : <button type="button" onClick={onEdit} className={line}>{inside}</button>}
                </li>
              );
            })}
          </ul>
        )}
        {unknown.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4 text-sm text-slate-600 first:border-t-0 dark:border-slate-800 dark:text-slate-300">
            <span>تعذّر التحميل: {unknown.join("، ")}</span><Retry onClick={onRetry} />
          </div>
        ) : v.attention.length === 0 && (
          <p className="flex items-center gap-2 p-4 text-sm font-bold text-slate-600 dark:text-slate-300"><CircleCheck size={19} className="text-emerald-600" aria-hidden="true" /> لا شيء ينتظرك الآن</p>
        )}
      </div>
    </section>
  );
}

const SOURCES = ["listings", "electronics", "real_estate"];
function Counts({ value: v }: { value: Dashboard }) {
  const partial = v.failed.some((f) => SOURCES.includes(f)), c = v.counts;
  const tiles = [
    { group: "active", label: "نشط", n: c.active }, { group: "review", label: "قيد المراجعة", n: c.review },
    { group: "fix", label: "يحتاج تعديلاً", n: c.fix }, { group: "off", label: "متوقف أو منتهٍ", n: c.paused + c.quota + c.expired },
  ];
  return (
    <section>
      <Head>الإعلانات</Head>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.group} href={`${LIST}?group=${t.group}`} className="card p-4 transition hover:border-brand-300">
            {/* Nothing found while a section did not load is not a zero. */}
            <span className="block text-2xl font-black text-slate-900 dark:text-white">{partial && t.n === 0 ? "—" : formatNumber(t.n)}{v.truncated.length > 0 && t.n > 0 && "+"}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">{t.label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

const Figure = ({ label, value }: { label: string; value: number }) => (
  <div>
    <p className="text-xl font-black text-slate-900 dark:text-white">{formatNumber(value)}</p>
    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
  </div>
);
const SOURCE_OF: Record<string, string> = { electronics: "electronics", real_estate: "real_estate" };
function Performance({ value: v, departments, onRetry }: { value: Dashboard; departments: string[]; onRetry: () => void }) {
  const max = Math.max(1, ...(v.store?.daily.map((x) => x.visits) ?? []));
  const lost = (text: string) => <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-300"><span>{text}</span><Retry onClick={onRetry} /></div>;
  return (
    <section>
      <Head>الأداء</Head>
      <div className="space-y-3">
        <div className="card p-4">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">صفحة المتجر</h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">آخر 30 يوماً</p>
          {v.store ? (
            <>
              <div className="flex flex-wrap gap-x-10 gap-y-3"><Figure label="زيارة" value={v.store.visits} /><Figure label="نقرة هاتف أو واتساب" value={v.store.contacts} /></div>
              {v.store.visits > 0 && (
                <div className="mt-4 flex h-20 items-end gap-1" role="img" aria-label={`الزيارات يومياً، وأعلاها ${formatNumber(max)}`}>
                  {v.store.daily.map((x) => <i key={x.day} title={`${x.day}: ${x.visits}`} className="flex-1 rounded-t bg-brand-500" style={{ height: `${Math.max(4, (x.visits / max) * 100)}%` }} />)}
                </div>
              )}
            </>
          ) : lost("تعذّر تحميل زيارات المتجر")}
          <p className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-200">
            <Users size={17} aria-hidden="true" /> {v.followers === null ? "تعذّر تحميل عدد المتابعين" : `${formatNumber(v.followers)} متابع`}
          </p>
        </div>
        {departments.map((id) => {
          const s = v.sections.find((x) => x.department === id);
          if (s) return <Section key={id} figures={s} />;
          if (!v.failed.includes(SOURCE_OF[id] ?? "listings")) return null;
          return <div key={id} className="card p-4">{lost(`تعذّر تحميل أداء قسم ${departmentLabel(id)}`)}</div>;
        })}
      </div>
    </section>
  );
}

function Section({ figures: s }: { figures: SectionFigures }) {
  return (
    <div className="card p-4">
      <h3 className="text-sm font-black text-slate-900 dark:text-white">{departmentLabel(s.department)}</h3>
      <p className="mb-3 text-xs leading-6 text-slate-500 dark:text-slate-400">{sinceText(s)}</p>
      <div className="flex flex-wrap gap-x-10 gap-y-3"><Figure label="مشاهدة" value={s.views} /><Figure label="تواصل" value={s.contacts} /></div>
      {s.top.length > 0 && (
        <details className="mt-3 border-t border-slate-100 pt-1 dark:border-slate-800">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-brand-700 dark:text-brand-300">الأكثر مشاهدة</summary>
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {s.top.map((t) => (
              <li key={t.id}>
                <Link href={rowHref(t)} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:underline">
                  <span className="min-w-0 truncate font-bold text-slate-800 dark:text-slate-100">{t.title || "إعلان"}</span>
                  <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{formatNumber(t.views)} مشاهدة</span>
                </Link>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

const ADD: Record<string, string> = { electronics: "/electronics/add", real_estate: "/real-estate/add" };
function Manage({ departments }: { departments: string[] }) {
  const [asking, setAsking] = useState(false);
  const addHref = (id: string) => ADD[id] ?? "/add-listing";
  return (
    <section>
      <Head>الإدارة</Head>
      {departments.length === 1
        ? <Link href={addHref(departments[0])} className="btn-action mb-3 w-full"><Plus size={18} /> أضف إعلاناً</Link>
        : departments.length > 1 && (
          <div className="mb-3">
            <button type="button" aria-expanded={asking} className="btn-action w-full" onClick={() => setAsking(!asking)}><Plus size={18} /> أضف إعلاناً</button>
            {asking && (
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="اختر القسم">
                {departments.map((id) => <Link key={id} href={addHref(id)} className="btn-secondary flex-1">{departmentLabel(id)}</Link>)}
              </div>
            )}
          </div>
        )}
      <div className="grid gap-3 sm:grid-cols-2">
        <LinkTile href="/dealer/appointments" icon={CalendarDays} title="المواعيد" note="طلبات المعاينة من الزبائن" />
        <LinkTile href="/messages" icon={MessagesSquare} title="الرسائل" note="كل محادثات حسابك" />
        {departments.includes("electronics") && <LinkTile href="/electronics/deals" icon={HandCoins} title="عروض الأسعار" note="عروض الزبائن على منتجاتك" />}
        {departments.includes("electronics") && <LinkTile href="/electronics/my-store" icon={CreditCard} title="متجر الإلكترونيات" note="الاشتراك والتوثيق" />}
        {departments.includes("real_estate") && <LinkTile href="/real-estate/package" icon={CreditCard} title="باقة المكتب" note="رصيد إعلانات العقارات ومدة الباقة" />}
      </div>
    </section>
  );
}
