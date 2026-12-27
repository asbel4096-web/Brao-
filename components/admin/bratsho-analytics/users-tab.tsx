"use client";

import type { UsersReport } from "@/lib/analytics/reports";
import { Report, cardClass, num } from "./use-report";

const COLUMNS = [
  { key: "users", label: "النشطون" },
  { key: "newUsers", label: "الجدد" },
  { key: "returningUsers", label: "العائدون" },
  { key: "guests", label: "النشطون" },
  { key: "newGuests", label: "الجدد" },
  { key: "returningGuests", label: "العائدون" },
] as const;

export function UsersTab() {
  return (
    <Report<UsersReport> name="users" withCountry={false}>
      {({ days }) => (
        <section className={cardClass}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th scope="col" rowSpan={2} className="py-2 text-right align-bottom font-bold">اليوم</th>
                  <th scope="colgroup" colSpan={3} className="px-2 pt-1 text-center font-extrabold text-slate-800 dark:text-slate-200">أعضاء بحساب</th>
                  <th scope="colgroup" colSpan={3} className="border-r border-slate-200 px-2 pt-1 text-center font-extrabold text-slate-800 dark:border-slate-700 dark:text-slate-200">زوار بلا حساب</th>
                </tr>
                <tr>
                  {COLUMNS.map((c, i) => (
                    <th key={c.key} scope="col" className={`px-2 py-2 text-center font-bold ${i === 3 ? "border-r border-slate-200 dark:border-slate-700" : ""}`}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[...days].reverse().map((d) => (
                  <tr key={d.day}>
                    <th scope="row" className="whitespace-nowrap py-2.5 text-right font-bold text-slate-800 dark:text-slate-200">
                      {new Date(`${d.day}T12:00:00Z`).toLocaleDateString("ar-LY", { weekday: "short", day: "numeric", month: "short" })}
                    </th>
                    {COLUMNS.map((c, i) => (
                      <td key={c.key} className={`px-2 text-center tabular-nums text-slate-700 dark:text-slate-300 ${i === 3 ? "border-r border-slate-200 dark:border-slate-700" : ""}`}>
                        {d.counted ? num(d[c.key]) : "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">«—» يوم لم تُجمَع أرقامه. الزائر الذي يسجّل الدخول يُحسب عضواً في ذلك اليوم.</p>
        </section>
      )}
    </Report>
  );
}
