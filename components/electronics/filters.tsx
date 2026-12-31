"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import type { Catalog } from "@/hooks/electronics/use-electronics";
import { CITIES, queryToken, unitLabel, type CategoryField } from "@/lib/electronics/core";
import { appliesTo, parseAmount } from "@/lib/electronics/form";
import { change, cleared, nameStarts, specRange, toParams, type Query } from "@/lib/electronics/query";
import {
  CONDITION_LABELS, DAYS_LABELS, MONTHS_LABELS, SELLER_LABELS, SORT_LABELS, WARRANTY_FILTER_LABELS, filterRows,
} from "@/lib/electronics/text";
import { formatPrice } from "@/lib/utils";
import { Chip, Chips } from "./ui";

const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label}>
    <p className="label">{label}</p>
    {children}
  </div>
);
const isFilter = (f: CategoryField, condition?: string) => f.filterable && f.type !== "text" && appliesTo(f, condition);
/** Fields of numbers and the price: what is typed stays as typed until it is applied. */
type Raw = Record<string, { min: string; max: string }>;
const NONE = { min: "", max: "" };

export function FiltersSheet({ open, query, catalog, onClose, onApply }: {
  open: boolean;
  query: Query;
  catalog: Catalog;
  onClose: () => void;
  onApply: (q: Query) => void;
}) {
  const [q, setQ] = useState(query);
  const [model, setModel] = useState("");
  const [brandText, setBrandText] = useState("");
  const [raw, setRaw] = useState<Raw>({});
  const fill = (from: Query) => {
    setQ(from);
    setModel(from.model ?? "");
    setBrandText("");
    const show = (n: number | null | undefined) => (n == null ? "" : String(n));
    setRaw({
      price: { min: show(from.priceMin), max: show(from.priceMax) },
      ...Object.fromEntries(Object.entries(from.specs).flatMap(([k, v]) => {
        const r = specRange(v);
        return r ? [[`s.${k}`, { min: show(r.min), max: show(r.max) }]] : [];
      })),
    });
  };
  useEffect(() => {
    if (open) fill(query);
    // Only when it opens: what is typed stays if the list behind it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const category = catalog.categories.find((c) => c.id === q.category);
  const fields = (category?.fields ?? []).filter((f) => isFilter(f, q.condition));
  const brands = useMemo(
    () => catalog.brands.filter((b) => b.id !== "other" && (b.id === q.brand || (b.active && (!q.category || b.categoryIds.includes(q.category))))),
    [catalog.brands, q.brand, q.category],
  );
  const shownBrands = brandText.trim() ? brands.filter((b) => nameStarts({ ar: b.nameAr, en: b.nameEn }, brandText)) : brands;

  const set = (key: string, v: string | null) => {
    if (key === "category" && v !== (q.category ?? null)) setRaw((r) => ({ price: r.price ?? NONE }));
    setQ((x) => change(x, { [key]: v }));
  };
  const typed = (key: string) => {
    const r = raw[key] ?? NONE;
    return { min: r.min.trim() ? parseAmount(r.min) : null, max: r.max.trim() ? parseAmount(r.max) : null };
  };
  const problemOf = (key: string) => {
    const r = raw[key] ?? NONE;
    const n = typed(key);
    if ((r.min.trim() && n.min === null) || (r.max.trim() && n.max === null)) return "اكتب أرقاماً فقط";
    return n.min !== null && n.max !== null && n.min > n.max ? "الحد الأدنى أكبر من الأعلى" : null;
  };
  const numberFields = fields.filter((f) => f.type === "number").map((f) => `s.${f.key}`);
  const blocked = ["price", ...numberFields].some(problemOf);

  const apply = () => {
    if (blocked) return;
    const price = typed("price");
    const changes: Record<string, string | null> = {
      model: model.trim() || null,
      priceMin: price.min ? String(Math.floor(price.min)) : null,
      priceMax: price.max ? String(Math.ceil(price.max)) : null,
    };
    // What this page no longer offers is not kept behind the person's back.
    for (const k of Object.keys(q.specs)) if (!fields.some((f) => f.key === k)) changes[`s.${k}`] = null;
    for (const key of numberFields) {
      const { min, max } = typed(key);
      const text = (n: number | null) => (n === null ? "" : String(Math.round(n * 100) / 100));
      changes[key] = min === null && max === null ? null : `${text(min)}..${text(max)}`;
    }
    onApply(change(q, changes));
  };

  const range = (label: string, key: string) => {
    const problem = problemOf(key);
    return (
      <fieldset key={key}>
        <legend className="label">{label}</legend>
        <div className="grid grid-cols-2 gap-2">
          {([["min", "من"], ["max", "إلى"]] as const).map(([end, hint]) => (
            <input key={end} className="input" inputMode="decimal" placeholder={hint} aria-label={`${label} ${hint}`} aria-invalid={!!problem}
              value={raw[key]?.[end] ?? ""} onChange={(e) => setRaw({ ...raw, [key]: { ...(raw[key] ?? NONE), [end]: e.target.value } })} />
          ))}
        </div>
        {problem && <p role="alert" className="mt-1 text-xs font-bold text-rose-600">{problem}</p>}
      </fieldset>
    );
  };
  const spec = (f: CategoryField) => {
    const key = `s.${f.key}`;
    if (f.type === "number") return range(f.unit ? `${f.labelAr} (${unitLabel(f.unit, "ar")})` : f.labelAr, key);
    const value = q.specs[f.key];
    if (f.type === "bool") {
      return <Group key={key} label={f.labelAr}><Chip selected={value === "1"} onClick={() => set(key, value === "1" ? null : "1")}>نعم</Chip></Group>;
    }
    const chosen = value ? value.split(",") : [];
    const options = f.options.filter((o) => o.active || chosen.includes(o.id));
    return (
      <Group key={key} label={f.labelAr}>
        <div className="flex flex-wrap gap-2">
          {options.map((o) => {
            const on = chosen.includes(o.id);
            const next = on ? chosen.filter((x) => x !== o.id) : [...chosen, o.id];
            return <Chip key={o.id} selected={on} onClick={() => set(key, next.join(",") || null)}>{o.ar}</Chip>;
          })}
        </div>
      </Group>
    );
  };

  const cats = catalog.categories.filter((c) => c.active || c.id === q.category);
  const subs = category?.subcategories.filter((s) => s.active || s.id === q.subcategory) ?? [];
  return (
    <Sheet open={open} title="الفلاتر المتقدمة" onClose={onClose}>
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), apply())}>
        <Group label="الترتيب"><Chips wrap options={SORT_LABELS} value={q.sort} onChange={(v) => set("sort", v)} /></Group>
        <label className="block">
          <span className="label">التصنيف</span>
          <select className="input" value={q.category ?? ""} onChange={(e) => set("category", e.target.value || null)}>
            <option value="">كل التصنيفات</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.nameAr}</option>)}
          </select>
        </label>
        {subs.length > 0 && (
          <Group label="النوع"><Chips wrap all options={Object.fromEntries(subs.map((s) => [s.id, s.nameAr]))} value={q.subcategory ?? null} onChange={(v) => set("subcategory", v)} /></Group>
        )}
        <Group label="الشركة المصنعة">
          {brands.length > 12 && (
            <input className="input mb-2" value={brandText} onChange={(e) => setBrandText(e.target.value)} placeholder="ابحث عن الشركة" aria-label="ابحث عن الشركة" />
          )}
          <div className="max-h-44 overflow-y-auto">
            <Chips wrap all options={Object.fromEntries([...shownBrands.map((b) => [b.id, b.nameAr]), ["other", "شركة أخرى"]])}
              value={q.brand ?? null} onChange={(v) => set("brand", v)} />
          </div>
        </Group>
        <label className="block">
          <span className="label">الموديل</span>
          <input className="input" dir="auto" value={model} maxLength={60} onChange={(e) => setModel(e.target.value)} placeholder="مثال: iPhone 13 Pro" />
          {model.trim() && !queryToken(model) && <span role="alert" className="mt-1 block text-xs font-bold text-rose-600">اكتب كلمة من حرفين على الأقل</span>}
        </label>
        <Group label="الحالة"><Chips wrap all options={CONDITION_LABELS} value={q.condition ?? null} onChange={(v) => set("condition", v)} /></Group>
        {range("السعر (د.ل)", "price")}
        <label className="block">
          <span className="label">المدينة</span>
          <select className="input" value={q.city ?? ""} onChange={(e) => set("city", e.target.value || null)}>
            <option value="">كل المدن</option>
            {q.city && !CITIES.includes(q.city) && <option>{q.city}</option>}
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <Group label="البائع"><Chips wrap all options={SELLER_LABELS} value={q.seller ?? null} onChange={(v) => set("seller", v)} /></Group>
        <Group label="الضمان"><Chips wrap all options={WARRANTY_FILTER_LABELS} value={q.warranty ?? null} onChange={(v) => set("warranty", v)} /></Group>
        {q.warranty && (
          <Group label="مدة الضمان"><Chips wrap all options={MONTHS_LABELS} value={q.months ? String(q.months) : null} onChange={(v) => set("months", v)} /></Group>
        )}
        <Group label="الاستبدال"><Chip selected={q.tradeIn} onClick={() => set("tradeIn", q.tradeIn ? null : "1")}>يقبل الاستبدال</Chip></Group>
        <Group label="تاريخ النشر"><Chips wrap all options={DAYS_LABELS} value={q.days ? String(q.days) : null} onChange={(v) => set("days", v)} /></Group>
        {fields.map(spec)}
        <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-slate-100 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-950">
          <button type="button" className="btn-secondary" onClick={() => fill(cleared(q))}>مسح الكل</button>
          <button type="submit" className="btn-primary flex-1" disabled={blocked}>عرض النتائج</button>
        </div>
      </form>
    </Sheet>
  );
}

/** Filters in use; the category, the order and the store are shown elsewhere. */
export const filterCount = (q: Query) => {
  const p = toParams(q);
  return Object.keys(p).filter((k) => !["sort", "store", "category"].includes(k) && !(k === "priceMax" && p.priceMin) && k !== "months").length;
};

/** The filters in use, each with a way to take it off. */
export function FilterChips({ query, catalog, onChange }: { query: Query; catalog: Catalog; onChange: (q: Query) => void }) {
  const category = catalog.categories.find((c) => c.id === query.category) ?? null;
  const rows = filterRows(query, category, catalog.brands, formatPrice);
  if (!rows.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {rows.map((f) => (
        <button key={f.params.join()} type="button" aria-label={`إزالة ${f.label}`}
          onClick={() => onChange(change(query, Object.fromEntries(f.params.map((p) => [p, null]))))}
          className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-brand-50 px-3 text-xs font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">
          <span className="truncate">{f.label}</span> <X size={13} className="shrink-0" />
        </button>
      ))}
    </div>
  );
}
