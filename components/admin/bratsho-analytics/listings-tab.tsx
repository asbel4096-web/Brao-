"use client";

import type { ListingsReport, Ranked } from "@/lib/analytics/reports";
import { Report, cardClass, num, percent } from "./use-report";

type Data = Omit<ListingsReport, "top"> & {
  top: (ListingsReport["top"][number] & { title: string | null })[];
  approximate: boolean;
};

export function ListingsTab() {
  return (
    <Report<Data> name="listings">
      {({ totals, top, brands, models, approximate }) => (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Figure label="مرات الظهور" hint="بطاقة ظهرت ثانية على الأقل" value={num(totals.impressions)} />
            <Figure label="مرات الفتح" hint="كل فتح لصفحة الإعلان" value={num(totals.opens)} />
            <Figure label="المشاهدون" hint="مجموع مشاهدي كل يوم على حدة" value={num(totals.uniques)} />
            <Figure label="تواصلوا مع البائع" hint="اتصال أو واتساب أو مراسلة" value={num(totals.contacts)} />
            <Figure label="نسبة التواصل" hint="من تواصل من بين المشاهدين" value={percent(totals.conversion)} />
          </div>
          <section className={cardClass}>
            <h2 className="text-base font-extrabold text-slate-950 dark:text-white">أكثر الإعلانات مشاهدة</h2>
            {approximate && <p className="text-xs text-slate-500">الترتيب تقريبي: يُحسب من أعلى إعلانات كل يوم.</p>}
            {top.length === 0 ? <Empty /> : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[34rem] text-sm">
                  <thead>
                    <tr className="text-xs text-slate-500">
                      <th scope="col" className="py-2 text-right font-bold">الإعلان</th>
                      <th scope="col" className="px-2 text-left font-bold">المشاهدون</th>
                      <th scope="col" className="px-2 text-left font-bold">الفتح</th>
                      <th scope="col" className="px-2 text-left font-bold">الظهور</th>
                      <th scope="col" className="px-2 text-left font-bold">التواصل</th>
                      <th scope="col" className="px-2 text-left font-bold">النسبة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {top.map((t) => (
                      <tr key={t.listingId}>
                        <td className="max-w-[16rem] truncate py-2.5 font-bold text-slate-800 dark:text-slate-200">
                          {t.title ? <a href={`/listings/${t.listingId}`} target="_blank" rel="noreferrer" className="hover:underline">{t.title}</a> : "إعلان محذوف"}
                        </td>
                        {[num(t.uniques), num(t.opens), num(t.impressions), num(t.contacts), percent(t.conversion)].map((v, i) => (
                          <td key={i} dir="ltr" className="px-2 text-left tabular-nums text-slate-700 dark:text-slate-300">{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <Ranking title="أكثر الماركات بحثاً" items={brands} />
            <Ranking title="أكثر الموديلات بحثاً" items={models} />
          </div>
        </>
      )}
    </Report>
  );
}

function Figure({ label, hint, value }: { label: string; hint: string; value: string }) {
  return (
    <div className={cardClass}>
      <div dir="ltr" className="text-right text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">{value}</div>
      <div className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-200">{label}</div>
      <div className="text-xs text-slate-500">{hint}</div>
    </div>
  );
}

function Ranking({ title, items }: { title: string; items: Ranked[] }) {
  const max = items[0]?.count ?? 1;
  return (
    <section className={cardClass}>
      <h2 className="text-base font-extrabold text-slate-950 dark:text-white">{title}</h2>
      {items.length === 0 ? <Empty /> : (
        <ol className="mt-3 space-y-2.5">
          {items.map(({ name, count }) => (
            <li key={name}>
              <div className="flex justify-between gap-3 text-sm">
                <bdi className="font-bold capitalize text-slate-800 dark:text-slate-200">{name}</bdi>
                <span className="tabular-nums text-slate-600 dark:text-slate-400">{num(count)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-[#1D4ED8] dark:bg-blue-400" style={{ width: `${Math.max(2, (count / max) * 100)}%` }} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

const Empty = () => <p className="py-6 text-center text-sm text-slate-500">لا توجد بيانات في هذا المدى.</p>;
