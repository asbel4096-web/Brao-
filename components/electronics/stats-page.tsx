"use client";

import { useState } from "react";
import Link from "next/link";
import { ChartColumn, Smartphone, Table2 } from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useAuth } from "@/contexts/AuthContext";
import { useRead } from "@/hooks/electronics/use-electronics";
import { readStats, type MyStats } from "@/lib/electronics/client";
import { STATS_DAYS, contactsOf, isEmptyStats, peakOf, viewsOf } from "@/lib/electronics/stats";
import { listingPath } from "@/lib/electronics/text";
import { cn, formatNumber } from "@/lib/utils";
import { LOAD_FAILED, Loading, Message, Retry, SectionHead } from "./ui";

type Row = [label: string, value: number];
const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;
/** «30/12» from 2026-12-30. */
const dayLabel = (day: string) => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`;

function Bars({ title, note, unit, rows, every }: { title: string; note?: string; unit: string; rows: Row[]; /** Labels under the axis: one in so many. */ every: number }) {
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const most = Math.max(...rows.map((r) => r[1]));
  const sum = rows.reduce((a, r) => a + r[1], 0);
  return (
    <section className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-black text-slate-950 dark:text-white">{title}</h2>
        <button type="button" onClick={() => setTable(!table)} aria-label={table ? "عرض كرسم" : "عرض كجدول"} title={table ? "عرض كرسم" : "عرض كجدول"}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">{table ? <ChartColumn size={18} /> : <Table2 size={18} />}</button>
      </div>
      <p className="text-sm font-bold text-slate-700 dark:text-slate-200" aria-live="polite">
        {at === null ? `المجموع: ${formatNumber(sum)}، والأعلى: ${formatNumber(most)}` : <><bdi>{rows[at][0]}</bdi>: {formatNumber(rows[at][1])}</>}
      </p>
      {note && <p className="text-xs text-slate-500 dark:text-slate-400">{note}</p>}
      {table ? (
        <table className="mt-3 w-full text-sm">
          <thead className="sr-only"><tr><th>الوقت</th><th>{unit}</th></tr></thead>
          <tbody>
            {rows.map(([label, n]) => (
              <tr key={label} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                <td className="py-1.5 text-slate-500 dark:text-slate-400"><bdi>{label}</bdi></td>
                <td className="py-1.5 text-left font-bold tabular-nums text-slate-900 dark:text-white">{formatNumber(n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="mt-3" onMouseLeave={() => setAt(null)}>
          <div className="flex h-32 items-end border-b border-slate-300 dark:border-slate-600">
            {rows.map(([label, n], i) => (
              // The whole column answers, not only the bar.
              <button key={label} type="button" onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)}
                aria-label={`${label}: ${n}`} className="flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none focus-visible:bg-slate-100 dark:focus-visible:bg-slate-800">
                <span className={cn("block w-full max-w-6 rounded-t bg-brand-500 transition-opacity dark:bg-brand-400", at !== null && at !== i && "opacity-40")}
                  style={{ height: n ? `max(3px, ${(n / most) * 94}%)` : 0 }} />
              </button>
            ))}
          </div>
          <div className="mt-1 flex text-[10px] text-slate-500 dark:text-slate-400" aria-hidden="true">
            {rows.map(([label], i) => <span key={label} className="relative h-4 min-w-0 flex-1">{i % every === 0 && <bdi className="absolute right-0 top-0 whitespace-nowrap">{label}</bdi>}</span>)}
          </div>
        </div>
      )}
    </section>
  );
}

function Figures({ stats: s }: { stats: MyStats }) {
  const t = s.total;
  const peak = peakOf(s.hours);
  const totals: Row[] = [
    ["مشاهدات المنتجات", t.views], ["زيارات المتجر", t.storeViews], ["مرات الحفظ في المفضلة", t.favorites],
    ["مرات إظهار الرقم أو الاتصال", t.phones], ["فتح واتساب", t.whatsapps], ["محادثات من المنتجات", t.chats],
  ];
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {totals.map(([label, n]) => (
          <div key={label} className="card p-4">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="mt-1 text-2xl font-black text-slate-950 dark:text-white">{formatNumber(n)}</dd>
          </div>
        ))}
      </dl>
      <Bars title={`المشاهدات والزيارات في آخر ${STATS_DAYS} يوماً`} unit="المشاهدات" every={5} rows={s.days.map((d) => [dayLabel(d.day), viewsOf(d.counters)])} />
      <Bars title={`التواصل معك في آخر ${STATS_DAYS} يوماً`} unit="التواصل" every={5} rows={s.days.map((d) => [dayLabel(d.day), contactsOf(d.counters)])} />
      <Bars title="أوقات النشاط خلال اليوم" unit="النشاط" every={6} rows={s.hours.map((n, h) => [hour(h), n])}
        note={peak === null ? undefined : `أكثر وقت نشاطاً: من ${hour(peak)} إلى ${hour((peak + 1) % 24)}`} />
      {s.top.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-2 font-black text-slate-950 dark:text-white">أكثر المنتجات مشاهدة</h2>
          {s.top.map(({ listing: l, counters }) => (
            <Link key={l.id} href={listingPath(l.id)} className="flex items-center gap-3 rounded-2xl py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                {l.images[0] ? <SmartImage src={l.images[0]} alt="" boxRatio={1} sizes="48px" /> : <Smartphone size={20} className="text-slate-400" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-bold text-slate-900 dark:text-white">{l.title}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">المشاهدات: {formatNumber(viewsOf(counters))}، التواصل: {formatNumber(contactsOf(counters))}</span>
              </span>
            </Link>
          ))}
        </section>
      )}
      <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">نحسب كل شخص مرة واحدة في اليوم لكل منتج ولكل نوع من التواصل، ولا نحسب زياراتك أنت.</p>
    </div>
  );
}

export function StatsPage() {
  const { user } = useAuth();
  const uid = user?.uid;
  const { value: s, failed, retry } = useRead(uid ? `stats ${uid}` : null, () => readStats(uid as string));
  return (
    <>
      <SectionHead title="إحصائياتي" />
      {failed ? <Message icon={ChartColumn} text={LOAD_FAILED} action={<Retry onClick={retry} />} />
        : !s ? <Loading />
        : isEmptyStats(s) ? <Message icon={ChartColumn} text="تظهر الأرقام هنا عندما يشاهد الناس منتجاتك أو متجرك" action={<Link href="/electronics/mine" className="btn-primary">إعلاناتي</Link>} />
        : <Figures stats={s} />}
    </>
  );
}
