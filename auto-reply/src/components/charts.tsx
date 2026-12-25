"use client";
import clsx from "clsx";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { Button } from "./ui";

// Checked for colour-blind separation and contrast on white.
export const SERIES = ["#2048c5", "#0aa0a0"] as const;
export interface Row { key: string; label: string; values: number[] }

const nice = (max: number) => { if (max <= 4) return max <= 0 ? 1 : max < 1 ? max : 4; const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 4, 5, 8, 10].map((x) => x * p).find((x) => x >= max)!; };

/** Stacked columns over days, with a tooltip on each day and the same numbers as a table. */
export function Columns({ rows, series, format, title }: { rows: Row[]; series: string[]; format: (v: number) => string; title: string }) {
  const { t } = useI18n(), [at, setAt] = useState<number | null>(null), [table, setTable] = useState(false);
  const sum = (r: Row) => r.values.reduce((a, b) => a + b, 0), top = nice(Math.max(0, ...rows.map(sum)));
  const every = Math.ceil(rows.length / 7), cur = at === null ? null : rows[at];
  const any = rows.some((r) => sum(r) > 0);
  return (
    <figure>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><figcaption className="font-semibold">{title}</figcaption><Button small kind="quiet" aria-pressed={table} onClick={() => setTable(!table)}>{table ? t("عرض الرسم", "Show chart") : t("عرض كجدول", "Show as table")}</Button></div>
      {series.length > 1 && <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">{series.map((s, i) => <li key={s} className="flex items-center gap-2"><span className="size-3 rounded-[3px]" style={{ background: SERIES[i] }} />{s}</li>)}</ul>}
      {table ? <div className="max-h-80 overflow-auto"><table className="w-full text-sm"><thead className="sticky top-0 bg-white"><tr>{[t("اليوم", "Day"), ...series].map((h) => <th key={h} scope="col" className="border-b border-line py-2 text-start font-medium">{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.key}><th scope="row" className="border-b border-line py-1.5 text-start font-normal">{r.label}</th>{r.values.map((v, i) => <td key={i} className="num border-b border-line py-1.5">{format(v)}</td>)}</tr>)}</tbody></table></div>
      : !any ? <p className="grid h-52 place-items-center rounded-lg bg-[#f5f7fc] px-4 text-center text-ink-soft">{t("لا توجد أرقام في هذه الفترة بعد.", "No numbers for this period yet.")}</p>
      : <div className="flex gap-3" onMouseLeave={() => setAt(null)}>
        <div className="num relative h-52 w-12 shrink-0 text-end text-xs text-ink-soft" aria-hidden>{[1, 0.5, 0].map((x) => <span key={x} className="absolute end-0 -translate-y-1/2 leading-none" style={{ top: `${(1 - x) * 100}%` }}>{format(top * x)}</span>)}</div>
        <div className="min-w-0 flex-1">
          <div className="relative h-52">
            {[0, 50, 100].map((y) => <div key={y} className="absolute inset-x-0 h-px bg-line" style={{ top: `${y}%` }} />)}
            <div className="absolute inset-0 flex">{rows.map((r, i) => <button type="button" key={r.key} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} aria-label={`${r.label}: ${r.values.map((v, k) => `${series[k]} ${format(v)}`).join(", ")}`} className={clsx("flex h-full min-w-0 flex-1 flex-col-reverse items-center gap-[2px] px-[1px]", at === i && "bg-royal-50")}>
              {r.values.map((v, k) => v > 0 && <span key={k} className={clsx("w-full max-w-6", r.values.slice(k + 1).every((x) => !x) && "rounded-t-[4px]")} style={{ height: `${(v / top) * 100}%`, minHeight: 2, background: SERIES[k] }} />)}
            </button>)}</div>
            {cur && at !== null && <div role="presentation" className="pointer-events-none absolute top-1 z-10 w-max max-w-56 rounded-lg bg-black px-3 py-2 text-sm text-white" style={at < rows.length / 2 ? { insetInlineStart: `calc(${((at + 1) / rows.length) * 100}% + 6px)` } : { insetInlineEnd: `calc(${(1 - at / rows.length) * 100}% + 6px)` }}><p className="font-semibold">{cur.label}</p>{cur.values.map((v, k) => <p key={k} className="flex items-center gap-2"><span className="size-2.5 rounded-[2px] ring-1 ring-white" style={{ background: SERIES[k] }} />{series[k]}<span className="num ms-auto ps-3 font-semibold">{format(v)}</span></p>)}</div>}
          </div>
          <div className="mt-2 flex text-xs text-ink-soft" aria-hidden>{rows.map((r, i) => <span key={r.key} className="relative h-5 flex-1">{i % every === 0 && <span className="absolute start-0 whitespace-nowrap">{r.label}</span>}</span>)}</div>
        </div>
      </div>}
    </figure>
  );
}

/** Ranked horizontal bars. Every bar carries its number, so no axis is needed. */
export function Bars({ rows, format, empty }: { rows: { key: string; label: React.ReactNode; value: number }[]; format: (v: number) => string; empty: string }) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  if (!max) return <p className="text-ink-soft">{empty}</p>;
  return <ul className="space-y-3">{rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value).map((r) => <li key={r.key} className="grid grid-cols-[9rem_minmax(0,1fr)] items-center gap-3 text-sm sm:grid-cols-[12rem_minmax(0,1fr)]"><span className="truncate">{r.label}</span><span className="flex items-center gap-2"><span className="h-4 rounded-e-[4px]" style={{ width: `${(r.value / max) * 82}%`, minWidth: 3, background: SERIES[0] }} /><span className="num font-medium">{format(r.value)}</span></span></li>)}</ul>;
}

/** How much of a limit is used. */
export function Meter({ label, used, max, format }: { label: string; used: number; max: number; format: (v: number) => string }) {
  const { t } = useI18n(), p = max > 0 ? Math.min(used / max, 1) : used > 0 ? 1 : 0, tone = p >= 1 ? 2 : p >= 0.8 ? 1 : 0;
  return <div><div className="mb-1.5 flex flex-wrap justify-between gap-x-3 text-sm"><span className="font-medium">{label}</span><span className="num text-ink-soft">{format(used)} {t("من", "of")} {format(max)}</span></div>
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(used, max)} aria-valuetext={`${format(used)} / ${format(max)}`} className={clsx("h-2.5 overflow-hidden rounded-full", ["bg-royal-100", "bg-wait-bg", "bg-bad-bg"][tone])}><div className={clsx("h-full rounded-full", ["bg-royal-600", "bg-wait-mark", "bg-bad-mark"][tone])} style={{ width: `${p * 100}%` }} /></div>
    {tone > 0 && <p className={clsx("mt-1 text-sm", tone === 2 ? "text-bad-ink" : "text-wait-ink")}>{tone === 2 ? t("وصلت إلى الحد", "Limit reached") : t("اقتربت من الحد", "Close to the limit")}</p>}</div>;
}
