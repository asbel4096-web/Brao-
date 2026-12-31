"use client";

/** Form fields shared by the smaller forms of the section. */
import type { ReactNode } from "react";
import { libyaCities } from "@/lib/categories";
import { parseNumber } from "@/lib/real-estate/form";

export const Problem = ({ text }: { text?: string | null }) =>
  text ? <p role="alert" className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">{text}</p> : null;

export function CitySelect({ value, onChange, all }: { value: string; onChange: (v: string) => void; all?: boolean }) {
  return (
    <select className="input" aria-label="المدينة" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all ? "كل المدن" : "اختر المدينة"}</option>
      {value && !libyaCities.includes(value) && <option>{value}</option>}
      {libyaCities.map((c) => <option key={c}>{c}</option>)}
    </select>
  );
}

export function Field({ label, problem, children }: { label: string; problem?: string | null; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      <Problem text={problem} />
    </label>
  );
}

/** A group of buttons with one title. */
export function Group({ label, problem, children }: { label: string; problem?: string | null; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
      <Problem text={problem} />
    </fieldset>
  );
}

/** What was typed becomes a number, also from an Arabic keyboard. Text that is no number stays text, which the check refuses. */
export const numberOf = (typed: string): unknown => (typed.trim() ? parseNumber(typed) ?? typed : null);
