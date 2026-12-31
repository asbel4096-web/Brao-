"use client";

/** Categories with their subcategories, form fields and advice. Both apps read them, so a change needs no update of the app. */
import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Plus, Smartphone, X } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { useToast } from "@/contexts/ToastContext";
import { useRead } from "@/hooks/electronics/use-electronics";
import { CallError, errorMessage } from "@/lib/electronics/client";
import { latinDigits, unitLabel, type Category, type Errors } from "@/lib/electronics/core";
import { TYPE_LABELS, catalogError, idFrom, withIds, type EditCategory } from "@/lib/electronics/staff";
import { readCatalogNow, saveCategory, seedCatalog } from "@/lib/electronics/staff-client";
import { cn } from "@/lib/utils";
import { smallButton } from "../owner-tools";
import { ICON_NAMES, LOAD_FAILED, Loading, Message, Retry, categoryIcon } from "../ui";

const EMPTY: EditCategory = { id: "", nameAr: "", nameEn: "", icon: "smartphone", order: 0, active: true, version: 0, subcategories: [], fields: [], checklist: [] };
const UNITS = ["inch", "W", "hour", "Ah", "kWh", "GB", "mAh", "MP", "Mbps"];

export function CategoriesEditor() {
  const toast = useToast();
  const read = useRead("staff catalog", readCatalogNow);
  const [open, setOpen] = useState<EditCategory | null>(null);
  const [busy, setBusy] = useState(false);
  if (read.loading) return <Loading />;
  if (!read.value) return <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />;
  const all = read.value.categories;
  if (open) {
    return <Editor initial={open} taken={all.map((c) => c.id)} onClose={(saved) => {
      setOpen(null);
      if (saved) read.retry();
    }} />;
  }
  const seed = async () => {
    setBusy(true);
    try {
      const n = await seedCatalog();
      toast.success(n ? `أُضيف ما كان ناقصاً: ${n}` : "كل التصنيفات والماركات الأولى موجودة");
      read.retry();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">تظهر التعديلات في الموقع والتطبيق دون تحديث.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={smallButton} disabled={busy} onClick={seed}>إضافة التصنيفات والماركات الأولى</button>
          <button type="button" className="btn-primary px-4 py-2.5" onClick={() => setOpen({ ...EMPTY, order: Math.max(0, ...all.map((c) => c.order)) + 1 })}><Plus size={16} /> تصنيف جديد</button>
        </div>
      </div>
      {!all.length && <Message icon={Smartphone} text="لا توجد تصنيفات بعد. ابدأ بإضافة التصنيفات الأولى." />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {all.map((c) => {
          const Icon = categoryIcon(c.icon);
          const on = <T extends { active: boolean }>(x: T[]) => x.filter((y) => y.active).length;
          return (
            <button key={c.id} type="button" onClick={() => setOpen(c)} className={cn("card flex items-center gap-3 p-4 text-start transition hover:border-brand-300", !c.active && "opacity-60")}>
              <Icon size={24} className="shrink-0 text-brand-700 dark:text-brand-300" />
              <span className="min-w-0">
                <b className="block truncate">{c.nameAr}{!c.active && " (متوقف)"}</b>
                <span className="text-xs text-slate-500 dark:text-slate-400">الأنواع: {on(c.subcategories)}، الخانات: {on(c.fields)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const Err = ({ code }: { code?: string }) => (code ? <p role="alert" className="mt-1 text-xs font-bold text-rose-600">{catalogError(code)}</p> : null);
export function TextBox({ label, value, onChange, error, ltr, number }: {
  label: string; value: string; onChange: (v: string) => void; error?: string; ltr?: boolean; number?: boolean;
}) {
  return (
    <label className="block min-w-0"><span className="label">{label}</span>
      <input className="input" dir={ltr || number ? "ltr" : "auto"} inputMode={number ? "decimal" : undefined} value={value} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />
      <Err code={error} />
    </label>
  );
}
export const Check = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => (
  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm font-bold">
    <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-brand-700" /> {label}
  </label>
);
export const NumberBox = ({ label, value, onChange, error }: { label: string; value: number | null; onChange: (v: number | null) => void; error?: string }) => {
  const [typed, setTyped] = useState(value === null ? "" : String(value));
  const read = (s: string) => (/^-?[0-9]+([.][0-9]+)?$/.test(s) ? Number(s) : null);
  const plain = latinDigits(typed).trim();
  return (
    <TextBox label={label} number value={typed} error={plain && read(plain) === null ? "invalid" : error}
      onChange={(v) => (setTyped(v), onChange(read(latinDigits(v).trim())))} />
  );
};

/** Moving, turning off and, for what was never saved, taking out. */
function Tools({ index, count, active, fresh, name, onMove, onActive, onDrop }: {
  index: number; count: number; active?: boolean; fresh?: boolean; name: string; onMove: (by: number) => void; onActive?: (v: boolean) => void; onDrop?: () => void;
}) {
  const icon = "grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800";
  return (
    <span className="flex shrink-0 items-center gap-1">
      <button type="button" className={icon} disabled={index === 0} onClick={() => onMove(-1)} aria-label={`رفع ${name}`}><ArrowUp size={16} /></button>
      <button type="button" className={icon} disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`خفض ${name}`}><ArrowDown size={16} /></button>
      {fresh || !onActive ? onDrop && <button type="button" className={icon} onClick={onDrop} aria-label={`حذف ${name}`}><X size={16} /></button>
        : <Check label="مفعّل" on={active !== false} onChange={onActive} />}
    </span>
  );
}

const Section = ({ title, note, onAdd, add, error, children }: { title: string; note: string; onAdd: () => void; add: string; error?: string; children: ReactNode }) => (
  <section className="card space-y-3 p-4 sm:p-5">
    <h2 className="text-lg font-black">{title}</h2>
    <p className="text-sm text-slate-500 dark:text-slate-400">{note}</p>
    <Err code={error} />
    {children}
    <button type="button" className={smallButton} onClick={onAdd}><Plus size={15} /> {add}</button>
  </section>
);

/** Changes to one list of the category, by place. */
function edits<T>(list: T[], set: (next: T[]) => void) {
  return {
    at: (i: number, x: Partial<T>) => set(list.map((y, k) => (k === i ? { ...y, ...x } : y))),
    move: (i: number, by: number) => {
      const next = [...list];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      set(next);
    },
    drop: (i: number) => set(list.filter((_, k) => k !== i)),
    add: (x: T) => set([...list, x]),
  };
}

type Field = EditCategory["fields"][number];
/** What a row shows open or half typed must follow it when it moves, and ids of new rows change with their names. */
let rows = 0;
const row = () => ++rows;
const withRows = (c: EditCategory): EditCategory => ({
  ...c, subcategories: c.subcategories.map((x) => ({ ...x, row: row() })), checklist: c.checklist.map((x) => ({ ...x, row: row() })),
  fields: c.fields.map((x) => ({ ...x, row: row(), options: x.options.map((o) => ({ ...o, row: row() })) })),
});

function Editor({ initial: opened, taken, onClose }: { initial: EditCategory; taken: string[]; onClose: (saved: boolean) => void }) {
  const toast = useToast(), confirm = useConfirm();
  const [initial] = useState(() => withRows(opened));
  const [c, setC] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const isNew = initial.version === 0;
  const change = (x: Partial<EditCategory>) => setC({ ...c, ...x });
  const subs = edits(c.subcategories, (subcategories) => change({ subcategories }));
  const fields = edits(c.fields, (f) => change({ fields: f }));
  const advice = edits(c.checklist, (checklist) => change({ checklist }));

  const leave = async () => {
    if (c === initial || (await confirm({ title: "الخروج دون حفظ؟", message: "تضيع التعديلات التي لم تحفظها.", confirmLabel: "خروج", tone: "danger" }))) onClose(false);
  };
  const save = async () => {
    const ready = withIds({ ...c, id: isNew ? idFrom(c.nameEn, taken) : c.id });
    setC(ready);
    setErrors({});
    setBusy(true);
    try {
      await saveCategory(ready, initial.version);
      toast.success("حُفظ التصنيف");
      onClose(true);
    } catch (e) {
      if (e instanceof CallError) setErrors(e.fields);
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };
  const Icon = categoryIcon(c.icon);
  return (
    <div className="space-y-5">
      <button type="button" className={smallButton} onClick={leave}><ArrowRight size={15} /> كل التصنيفات</button>
      <section className="card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <TextBox label="الاسم بالعربية" value={c.nameAr} onChange={(nameAr) => change({ nameAr })} error={errors.nameAr} />
        <TextBox label="الاسم بالإنجليزية" ltr value={c.nameEn} onChange={(nameEn) => change({ nameEn })} error={errors.nameEn ?? errors.id} />
        <label className="block"><span className="label">الأيقونة</span>
          <span className="flex items-center gap-3"><Icon size={26} className="shrink-0 text-brand-700 dark:text-brand-300" />
            <select className="input" dir="ltr" value={c.icon} onChange={(e) => change({ icon: e.target.value })}>
              {[...new Set([c.icon, ...ICON_NAMES])].map((n) => <option key={n}>{n}</option>)}
            </select></span>
          <Err code={errors.icon} />
        </label>
        <NumberBox label="الترتيب" value={c.order} onChange={(v) => change({ order: v ?? 0 })} />
        <Check label="ظاهر للجميع" on={c.active} onChange={(active) => change({ active })} />
      </section>

      <Section title="الأنواع الفرعية" note="ما حُفظ لا يُحذف لأن إعلانات تستعمله، لكن يمكنك إيقافه." add="نوع جديد" error={errors.subcategories}
        onAdd={() => subs.add({ id: "", nameAr: "", nameEn: "", active: true, fresh: true, row: row() })}>
        {c.subcategories.map((s, i) => (
          <div key={s.row} className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="grid min-w-0 flex-1 basis-64 grid-cols-2 gap-2">
              <TextBox label="بالعربية" value={s.nameAr} onChange={(nameAr) => subs.at(i, { nameAr })} error={errors[`subcategories.${s.id}`]} />
              <TextBox label="بالإنجليزية" ltr value={s.nameEn} onChange={(nameEn) => subs.at(i, { nameEn })} />
            </div>
            <Tools index={i} count={c.subcategories.length} active={s.active} fresh={s.fresh} name={s.nameAr} onMove={(by) => subs.move(i, by)}
              onActive={(active) => subs.at(i, { active })} onDrop={() => subs.drop(i)} />
          </div>
        ))}
      </Section>

      <Section title="خانات المواصفات" note="يملؤها البائع في الإعلان، ويمكن البحث بها." add="خانة جديدة" error={errors.fields ?? errors.priceKey}
        onAdd={() => fields.add({
          key: "", type: "select", labelAr: "", labelEn: "", required: false, usedOnly: false, options: [], min: null, max: null, unit: null,
          filterable: false, onCard: false, priceKey: false, active: true, fresh: true, row: row(),
        })}>
        {errors.priceKey && <p className="text-xs font-bold text-rose-600">خانة واحدة فقط تدخل في مقارنة الأسعار.</p>}
        {c.fields.map((f, i) => (
          <FieldRow key={f.row} field={f} errors={errors} onChange={(x) => fields.at(i, x)}
            tools={<Tools index={i} count={c.fields.length} active={f.active} fresh={f.fresh} name={f.labelAr} onMove={(by) => fields.move(i, by)}
              onActive={(active) => fields.at(i, { active })} onDrop={() => fields.drop(i)} />} />
        ))}
      </Section>

      <Section title="نصائح الفحص قبل الشراء" note="تظهر للمشتري في صفحة الجهاز المستعمل." add="نصيحة جديدة" error={errors.checklist}
        onAdd={() => advice.add({ id: "", textAr: "", textEn: "", fresh: true, row: row() })}>
        {c.checklist.map((a, i) => (
          <div key={a.row} className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="grid min-w-0 flex-1 basis-64 gap-2 sm:grid-cols-2">
              <TextBox label="بالعربية" value={a.textAr} onChange={(textAr) => advice.at(i, { textAr })} error={errors[`checklist.${a.id}`]} />
              <TextBox label="بالإنجليزية" ltr value={a.textEn} onChange={(textEn) => advice.at(i, { textEn })} />
            </div>
            <Tools index={i} count={c.checklist.length} name={a.textAr} onMove={(by) => advice.move(i, by)} onDrop={() => advice.drop(i)} />
          </div>
        ))}
      </Section>

      {Object.keys(errors).length > 0 && <p role="alert" className="text-sm font-bold text-rose-600">لم يُحفظ التصنيف. راجع ما كُتب بالأحمر أعلاه.</p>}
      <button type="button" className="btn-primary w-full sm:w-auto" disabled={busy} onClick={save}>حفظ التصنيف</button>
    </div>
  );
}

function FieldRow({ field: f, errors, onChange, tools }: { field: Field; errors: Errors; onChange: (x: Partial<Field>) => void; tools: ReactNode }) {
  const [open, setOpen] = useState(!!f.fresh);
  const place = `fields.${f.key}`;
  const wrong = Object.keys(errors).some((k) => k === place || k.startsWith(`${place}.`));
  const choice = f.type === "select" || f.type === "multi";
  const options = edits(f.options, (o) => onChange({ options: o }));
  return (
    <div className={cn("border-t border-slate-100 pt-3 dark:border-slate-800", !f.active && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-expanded={open || wrong} onClick={() => setOpen(!open)} className="min-w-0 flex-1 basis-40 text-start">
          <b className="block truncate">{f.labelAr || "خانة جديدة"}</b>
          <span className="text-xs text-slate-500 dark:text-slate-400">{TYPE_LABELS[f.type]}{f.required && "، مطلوبة"}{f.usedOnly && "، للمستعمل فقط"}</span>
        </button>
        {tools}
      </div>
      <Err code={errors[place]} />
      {(open || wrong) && (
        <div className="mt-3 space-y-4 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/50 sm:p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <TextBox label="الاسم بالعربية" value={f.labelAr} onChange={(labelAr) => onChange({ labelAr })} />
            <TextBox label="الاسم بالإنجليزية" ltr value={f.labelEn} onChange={(labelEn) => onChange({ labelEn })} />
            <label className="block"><span className="label">نوع الجواب</span>
              <select className="input" value={f.type} disabled={!f.fresh} onChange={(e) => onChange({ type: e.target.value, options: [], min: null, max: null, unit: null })}>
                {Object.entries(TYPE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          </div>
          {f.type === "number" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <NumberBox label="أقل قيمة" value={f.min} onChange={(min) => onChange({ min })} />
              <NumberBox label="أعلى قيمة" value={f.max} onChange={(max) => onChange({ max })} />
              <label className="block"><span className="label">الوحدة</span>
                <select className="input" value={f.unit ?? ""} onChange={(e) => onChange({ unit: e.target.value || null })}>
                  <option value="">بدون</option>
                  {[...new Set([...(f.unit ? [f.unit] : []), ...UNITS])].map((u) => <option key={u} value={u}>{unitLabel(u, "ar")}</option>)}
                </select>
              </label>
            </div>
          )}
          <div className="flex flex-wrap gap-x-5">
            <Check label="مطلوبة" on={f.required} onChange={(required) => onChange({ required })} />
            <Check label="للمستعمل فقط" on={f.usedOnly} onChange={(usedOnly) => onChange({ usedOnly })} />
            <Check label="في فلاتر البحث" on={f.filterable} onChange={(filterable) => onChange({ filterable })} />
            <Check label="على بطاقة المنتج" on={f.onCard} onChange={(onCard) => onChange({ onCard })} />
            {["select", "number"].includes(f.type) && <Check label="في مقارنة الأسعار" on={f.priceKey} onChange={(priceKey) => onChange({ priceKey })} />}
          </div>
          {choice && (
            <div className="space-y-2">
              <p className="label">الاختيارات</p>
              {f.options.map((o, i) => (
                <div key={o.row} className="flex flex-wrap items-end gap-2">
                  <div className="grid min-w-0 flex-1 basis-56 grid-cols-2 gap-2">
                    <TextBox label="بالعربية" value={o.ar} onChange={(ar) => options.at(i, { ar })} error={errors[`${place}.${o.id}`]} />
                    <TextBox label="بالإنجليزية" ltr value={o.en} onChange={(en) => options.at(i, { en })} />
                  </div>
                  <Tools index={i} count={f.options.length} active={o.active} fresh={o.fresh} name={o.ar} onMove={(by) => options.move(i, by)}
                    onActive={(active) => options.at(i, { active })} onDrop={() => options.drop(i)} />
                </div>
              ))}
              <button type="button" className={smallButton} onClick={() => options.add({ id: "", ar: "", en: "", active: true, fresh: true, row: row() })}><Plus size={15} /> اختيار جديد</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
