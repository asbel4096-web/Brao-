"use client";

import type { ServicesReport } from "@/lib/analytics/reports";
import { Report, cardClass, num } from "./use-report";

const LABELS: Record<ServicesReport["services"][number]["kind"], string> = {
  mechanic: "ميكانيكا", electrician: "كهرباء سيارات", tire: "إطارات",
  towing: "سطحات ونقل", spare_parts: "قطع غيار", other: "خدمات أخرى",
};

export function ServicesTab() {
  return (
    <Report<ServicesReport> name="services">
      {({ services }) => (
        <section className={cardClass}>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th scope="col" className="py-2 text-right font-bold">الخدمة</th>
                <th scope="col" className="px-2 text-left font-bold">المشاهدات</th>
                <th scope="col" className="px-2 text-left font-bold">ضغطات التواصل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {services.map((s) => (
                <tr key={s.kind}>
                  <th scope="row" className="py-3 text-right font-bold text-slate-800 dark:text-slate-200">{LABELS[s.kind]}</th>
                  <td className="px-2 text-left tabular-nums text-slate-700 dark:text-slate-300">{num(s.views)}</td>
                  <td className="px-2 text-left tabular-nums text-slate-700 dark:text-slate-300">{num(s.contacts)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-500">زيارات الموقع بلا دولة، فتظهر تحت «كل الدول» فقط.</p>
        </section>
      )}
    </Report>
  );
}
