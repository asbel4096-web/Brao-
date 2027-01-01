"use client";

import { useState } from "react";
import type { ShownError } from "@/app/api/admin/media/errors/route";
import { PLATFORMS, REASONS, STAGES, errorKindLabel, type Stage } from "@/lib/media-admin/errors";
import { Notice, Size, Skeleton, cardClass, dateTime, num, useLoad } from "./bits";

const PERIODS = [[1, "آخر يوم"], [7, "آخر 7 أيام"], [30, "آخر 30 يوماً"]] as const;
const chip = (on: boolean) =>
  `h-11 rounded-xl px-4 text-sm font-bold ${on ? "bg-brand-700 text-white" : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"}`;

export function ErrorsTab() {
  const [days, setDays] = useState(7);
  const [stage, setStage] = useState<Stage | "">("");
  const { data, error, loading, reload } = useLoad<{ items: ShownError[]; more: boolean }>(`/api/admin/media/errors?days=${days}`);
  const items = (data?.items ?? []).filter((e) => !stage || e.stage === stage);
  const total = (s: Stage | "") => (data?.items ?? []).filter((e) => !s || e.stage === s).reduce((n, e) => n + e.count, 0);

  const reasons = new Map<string, number>();
  for (const e of items) reasons.set(e.reason, (reasons.get(e.reason) ?? 0) + e.count);
  const top = [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <div className="space-y-4">
      <div role="group" aria-label="المدة" className="flex flex-wrap gap-2">
        {PERIODS.map(([d, label]) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={chip(days === d)}>{label}</button>)}
      </div>
      {error ? <Notice retry={reload}>{error}</Notice> : loading || !data ? <Skeleton /> : !data.items.length ? (
        <Notice>لا توجد أخطاء مسجَّلة في هذه المدة.</Notice>
      ) : (
        <>
          <div role="group" aria-label="نوع الخطأ" className="flex flex-wrap gap-2">
            {(["", ...Object.keys(STAGES)] as (Stage | "")[]).map((s) => (
              <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)} className={chip(stage === s)}>
                {s ? STAGES[s] : "الكل"} <span className="tabular-nums opacity-80">{num(total(s))}</span>
              </button>
            ))}
          </div>
          {data.more && <p className="text-xs text-slate-600 dark:text-slate-300">تظهر أحدث 500 حالة، والأرقام منها فقط.</p>}
          {items.length === 0 ? <Notice>لا شيء من هذا النوع.</Notice> : (
            <>
              <section className={`${cardClass} p-4`}>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">أكثر الأسباب</h2>
                <ol className="mt-2 space-y-1.5">
                  {top.map(([reason, n]) => (
                    <li key={reason} className="flex justify-between gap-3 text-sm">
                      <span className="text-slate-700 dark:text-slate-200">{REASONS[reason as keyof typeof REASONS]}</span>
                      <b className="tabular-nums text-slate-900 dark:text-white">{num(n)}</b>
                    </li>
                  ))}
                </ol>
              </section>
              <ul className={`${cardClass} divide-y divide-slate-100 overflow-hidden dark:divide-slate-800`}>
                {items.map((e, i) => (
                  <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-3 sm:px-5">
                    <span className="min-w-0">
                      <span className="block text-sm font-black text-slate-900 dark:text-white">{REASONS[e.reason]}{e.count > 1 && <span className="ms-2 text-xs font-bold text-action-700 dark:text-action-300">{num(e.count)} مرات</span>}</span>
                      <span className="block text-xs leading-6 text-slate-600 dark:text-slate-300">
                        {STAGES[e.stage]} · {errorKindLabel(e.kind)} · {e.media === "video" ? "فيديو" : "صورة"}{e.bytes > 0 && <> · <Size bytes={e.bytes} /></>}
                      </span>
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {PLATFORMS[e.platform]}{e.version && <>{" "}<bdi dir="ltr">{e.version}</bdi></>} · {dateTime(e.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">لا يُحفظ اسم المستخدم ولا رقمه ولا الملف نفسه. تُمسح الحالات الأقدم من 90 يوماً عند اكتمال أي فحص للتخزين.</p>
    </div>
  );
}
