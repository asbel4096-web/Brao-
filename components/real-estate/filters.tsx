"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { libyaCities } from "@/lib/categories";
import { addDays, CALENDAR_DAYS_AHEAD, dayKey } from "@/lib/real-estate/calendar";
import {
  ADVERTISER_TYPES, AMENITIES, INFRASTRUCTURE, INFRASTRUCTURE_AMENITIES, isDailyRent, LEGAL_STATUSES, PROPERTY_TYPES, PURPOSES, RENT_PERIODS,
} from "@/lib/real-estate/core";
import { parseNumber } from "@/lib/real-estate/form";
import { changeQuery, filterLabels, parseQuery, queryParams, typeTakes, type PropertyQuery } from "@/lib/real-estate/query";
import { Chip, Chips } from "./ui";

export const CURRENCY = "د.ل";
const atLeast = (...steps: number[]) => Object.fromEntries(steps.map((n) => [n, `${n}+`]));
const NUMBERS = ["priceMin", "priceMax", "areaMin", "areaMax"] as const;
type NumberKey = (typeof NUMBERS)[number];

export function FiltersSheet({ open, query, onClose, onApply }: {
  open: boolean;
  query: PropertyQuery;
  onClose: () => void;
  onApply: (q: PropertyQuery) => void;
}) {
  const [q, setQ] = useState(query);
  const [text, setText] = useState("");
  const [raw, setRaw] = useState<Record<NumberKey, string>>({ priceMin: "", priceMax: "", areaMin: "", areaMax: "" });
  const fill = (from: PropertyQuery) => {
    setQ(from);
    setText(from.text ?? "");
    setRaw(Object.fromEntries(NUMBERS.map((k) => [k, from[k] === null ? "" : String(from[k])])) as Record<NumberKey, string>);
  };
  useEffect(() => {
    if (open) fill(query);
    // Only when it opens: what is typed stays if the list behind it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (key: string, v: string | null) => setQ((x) => changeQuery(x, { [key]: v }));
  const num = (k: NumberKey) => (raw[k].trim() ? parseNumber(raw[k]) : null);
  const crossed = (a: NumberKey, b: NumberKey) => {
    const x = num(a), y = num(b);
    return x !== null && y !== null && x > y;
  };
  const invalid = NUMBERS.some((k) => raw[k].trim() && (num(k) === null || num(k)! < 0));
  const problem = crossed("priceMin", "priceMax") || crossed("areaMin", "areaMax") ? "الحد الأدنى أكبر من الأعلى" : invalid ? "اكتب أرقاماً فقط" : null;

  const apply = () => {
    if (problem) return;
    const numbers = Object.fromEntries(NUMBERS.map((k) => [k, num(k) ? String(Math.round(num(k)!)) : null]));
    onApply(changeQuery(q, { ...numbers, text: text.trim() || null }));
  };
  const range = (label: string, a: NumberKey, b: NumberKey) => (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        {([[a, "من"], [b, "إلى"]] as const).map(([k, hint]) => (
          <input key={k} className="input" inputMode="numeric" placeholder={hint} aria-label={`${label} ${hint}`}
            value={raw[k]} onChange={(e) => setRaw({ ...raw, [k]: e.target.value })} />
        ))}
      </div>
    </fieldset>
  );
  const group = (label: string, body: React.ReactNode) => (
    <div>
      <p className="label">{label}</p>
      {body}
    </div>
  );

  const least = (label: string, key: "rooms" | "guests" | "garage", ...steps: number[]) =>
    group(label, <Chips wrap all options={atLeast(...steps)} value={q[key] === null ? null : String(q[key])} onChange={(v) => set(key, v)} />);
  const several = (key: "amenities" | "infrastructure", id: string, label: string) => {
    const on = q[key].includes(id), next = on ? q[key].filter((a) => a !== id) : [...q[key], id];
    return <Chip key={id} selected={on} onClick={() => set(key, next.join(",") || null)}>{label}</Chip>;
  };
  const flag = (key: "papers" | "covered" | "truck", label: string) => <Chip selected={q[key]} onClick={() => set(key, q[key] ? null : "1")}>{label}</Chip>;
  const today = new Date();
  // Both days are always set together: choosing one after the other end moves that end too.
  const setDay = (key: "from" | "to", v: string) => {
    const days = { from: q.from, to: q.to, [key]: v || null };
    if (!v) days.from = days.to = null;
    else if (days.from && days.to && days.from > days.to) days[key === "from" ? "to" : "from"] = v;
    setQ((x) => changeQuery(x, days));
  };

  return (
    <Sheet open={open} title="الفلاتر" onClose={onClose}>
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), apply())}>
        <label className="block">
          <span className="label">بحث</span>
          <input className="input" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} placeholder="الحي أو كلمة من الإعلان" />
        </label>
        <label className="block">
          <span className="label">المدينة</span>
          <select className="input" value={q.city ?? ""} onChange={(e) => set("city", e.target.value || null)}>
            <option value="">كل المدن</option>
            {q.city && !libyaCities.includes(q.city) && <option>{q.city}</option>}
            {libyaCities.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {group("الغرض", <Chips wrap all options={PURPOSES} value={q.purpose} onChange={(v) => set("purpose", v)} />)}
        {q.purpose === "rent" && group("مدة الإيجار", <Chips wrap all options={RENT_PERIODS} value={q.period} onChange={(v) => set("period", v)} />)}
        {isDailyRent(q.purpose, q.period) && (
          <>
            <fieldset>
              <legend className="label">أيام الإقامة</legend>
              <div className="grid grid-cols-2 gap-2">
                {([["from", "من"], ["to", "إلى"]] as const).map(([k, hint]) => (
                  <input key={k} type="date" className="input" aria-label={`أيام الإقامة ${hint}`} value={q[k] ?? ""}
                    min={dayKey(today)} max={dayKey(addDays(today, CALENDAR_DAYS_AHEAD))} onChange={(e) => setDay(k, e.target.value)} />
                ))}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">نخفي ما حدّد معلنه أنه محجوز في هذه الأيام.</p>
            </fieldset>
            {least("السعة (أشخاص)", "guests", 2, 4, 6, 10, 20, 50)}
          </>
        )}
        {group("نوع العقار", <Chips wrap all options={PROPERTY_TYPES} value={q.type} onChange={(v) => set("type", v)} />)}
        {range(`السعر (${CURRENCY})`, "priceMin", "priceMax")}
        {range("المساحة (م²)", "areaMin", "areaMax")}
        {typeTakes("rooms", q.type) && least("عدد الغرف", "rooms", 1, 2, 3, 4, 5)}
        {group("المعلن", <Chips wrap all options={ADVERTISER_TYPES} value={q.advertiser} onChange={(v) => set("advertiser", v)} />)}
        {group("المميزات", (
          <div className="flex flex-wrap gap-2">
            {Object.entries(AMENITIES).filter(([id]) => id !== "parking" && !INFRASTRUCTURE_AMENITIES.includes(id)).map(([id, label]) => several("amenities", id, label))}
          </div>
        ))}
        {group("الكهرباء والمياه والتكييف والإنترنت", (
          <div className="flex flex-wrap gap-2">
            {INFRASTRUCTURE_AMENITIES.map((id) => several("amenities", id, AMENITIES[id]))}
            {Object.entries(INFRASTRUCTURE).map(([id, label]) => several("infrastructure", id, label))}
          </div>
        ))}
        {group("المواقف والمداخل", (
          <div className="flex flex-wrap gap-2">
            {several("amenities", "parking", AMENITIES.parking)}
            {typeTakes("parkingCovered", q.type) && flag("covered", "موقف مغطى")}
            {flag("truck", "مدخل شاحنات")}
          </div>
        ))}
        {typeTakes("parkingCapacity", q.type) && least("سعة الجراج (سيارات)", "garage", 1, 2, 3, 5, 10)}
        {group("أوراق العقار", <Chips wrap all options={LEGAL_STATUSES} value={q.legal} onChange={(v) => set("legal", v)} />)}
        {group("حسب إفادة المعلن", flag("papers", "أوراق جاهزة"))}
        {problem && <p role="alert" className="text-sm font-bold text-rose-600">{problem}</p>}
        <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-slate-100 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-950">
          <button type="button" className="btn-secondary" onClick={() => fill(parseQuery({ sort: q.sort }))}>مسح الكل</button>
          <button type="submit" className="btn-primary flex-1" disabled={!!problem}>عرض النتائج</button>
        </div>
      </form>
    </Sheet>
  );
}

export const filterCount = (q: PropertyQuery) =>
  Object.keys(queryParams(q)).filter((k) => k !== "sort").length;

/** The filters in use, each with a way to take it off. */
export function FilterChips({ query, onChange }: { query: PropertyQuery; onChange: (q: PropertyQuery) => void }) {
  const labels = filterLabels(query, CURRENCY);
  if (!labels.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {labels.map((f) => (
        <button key={f.key} type="button" aria-label={`إزالة ${f.label}`}
          onClick={() => onChange(changeQuery(query, Object.fromEntries(f.params.map((p) => [p, null]))))}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand-50 px-3 text-xs font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">
          {f.label} <X size={13} />
        </button>
      ))}
    </div>
  );
}
