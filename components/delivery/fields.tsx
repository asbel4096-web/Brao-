"use client";

import { useId, type ReactNode } from "react";
import { Chip } from "@/components/electronics/ui";
import { errorText } from "@/lib/delivery/core";

export const Problem = ({ id, field, code }: { id?: string; field: string; code: string | undefined }) =>
  code ? <p id={id} role="alert" className="mt-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">{errorText(field, code)}</p> : null;

export function TextField({ field, label, value, code, onChange, hint, help, max, lines, mode }: {
  field: string; label: string; value: string; code?: string; onChange: (v: string) => void; hint?: string; help?: string; max?: number; lines?: number; mode?: "tel" | "decimal";
}) {
  const id = useId();
  const props = {
    className: "input", value, placeholder: hint, maxLength: max, "aria-invalid": !!code, "aria-describedby": code ? id : undefined, dir: mode ? "ltr" : "auto", "data-field": field,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };
  return (
    <label className="block">
      <span className="label">{label}</span>
      {lines ? <textarea rows={lines} {...props} /> : <input {...props} type={mode === "tel" ? "tel" : "text"} inputMode={mode} />}
      {help && !code && <span className="mt-1.5 block text-xs text-slate-600 dark:text-slate-300">{help}</span>}
      <Problem id={id} field={field} code={code} />
    </label>
  );
}
export function Choices({ field, label, all, value, code, onPick }: {
  field: string; label: string; all: Record<string, string>; value: string | null; code?: string; onPick: (id: string) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <p className="label">{label}</p>
      <div className="flex flex-wrap gap-2">{Object.entries(all).map(([id, name]) => <Chip key={id} selected={value === id} onClick={() => onPick(id)}>{name}</Chip>)}</div>
      <Problem field={field} code={code} />
    </div>
  );
}
export const Tick = ({ on, onChange, label, note }: { on: boolean; onChange: (on: boolean) => void; label: ReactNode; note?: string }) => (
  <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
    <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-brand-700" />
    <span className="min-w-0"><span className="block text-sm font-bold text-slate-900 dark:text-white">{label}</span>{note && <span className="block text-xs text-slate-600 dark:text-slate-300">{note}</span>}</span>
  </label>
);
