"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowRight, CheckCircle2, FileCheck2, FileX, History, ImagePlus, Loader2, LockKeyhole, Star, Trash2,
} from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { PhotoThumb } from "@/components/listing-images/photo-thumb";
import { PhotoTools, moved, usePhotoOrder } from "@/components/media/photo-order";
import { editFormPhoto, originalOf } from "@/lib/media/form-photo";
import { withinSize } from "@/lib/media/report";
import { REPEATED, withoutRepeats } from "@/lib/media/same-photo";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useCatalog, useRead } from "@/hooks/electronics/use-electronics";
import { CallError, errorMessage, readListing, readPrivate, submitListing, type Files, type Progress, type Uploaded } from "@/lib/electronics/client";
import { CITIES, LIFETIME_DAYS, LIMITS, isFlash, ownerActionsNow, priceKey, specRows, statusAfterEdit, unitLabel, type Brand, type Category, type CategoryField, type Doc, type Errors } from "@/lib/electronics/core";
import {
  FORM_STEPS, appliesTo, changedFields, emptyForm, errorText, formErrors, formOf, isEmptyForm, isLocalFile, parseAmount, parsePhone, setField,
  showsNumber, stepOf, withoutRefusals, type Form,
} from "@/lib/electronics/form";
import { readPriceStats } from "@/lib/electronics/deals-client";
import { CONDITION_LABELS, FORM_WARRANTY_LABELS, listingPath, warrantyText } from "@/lib/electronics/text";
import { cn, formatPrice } from "@/lib/utils";
import { Chip, Chips, LOAD_FAILED, Loading, Message, Retry, SectionHead, categoryIcon } from "./ui";

const TITLES = ["الجهاز", "المواصفات والوصف", "السعر والتواصل", "الصور والإثبات", "مراجعة الإعلان"];

/* ------------------------------ draft ------------------------------ */
const draftKey = (uid: string) => `electronics_draft_${uid}`;
/** Never written to this browser: other people may use it. */
const SECRET = ["imei", "serial"];
interface Draft { listingId: string; fields: Doc; /** Handed to the server at least once, so the listing may exist. */ sent: boolean }

function readDraft(uid: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(uid)) ?? "null");
    if (!d || typeof d.listingId !== "string" || typeof d.fields !== "object" || !d.fields || !Object.keys(d.fields).length) return null;
    return { listingId: d.listingId, fields: d.fields, sent: d.sent === true };
  } catch {
    return null;
  }
}
function writeDraft(uid: string, form: Form | null, sent = false) {
  try {
    const fields = Object.fromEntries(Object.entries(form?.fields ?? {}).filter(([k]) => !SECRET.includes(k)));
    if (form && Object.keys(fields).length) localStorage.setItem(draftKey(uid), JSON.stringify({ listingId: form.listingId, fields, sent }));
    else localStorage.removeItem(draftKey(uid));
  } catch {
    // Private windows refuse storage; the form works without a draft.
  }
}

/* ------------------------------ pages ------------------------------ */
export function AddProduct() {
  const { user } = useAuth();
  const uid = user?.uid;
  const catalog = useCatalog();
  const [start, setStart] = useState<{ uid: string; form: Form; restored: boolean; sent: boolean } | null>(null);
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    void (async () => {
      const draft = readDraft(uid);
      // It got through, but the answer was lost: writing on would overwrite that listing.
      const exists = draft?.sent ? (await readListing(draft.listingId, true).catch(() => null)) !== null : false;
      if (!alive) return;
      if (exists) writeDraft(uid, null);
      const kept = draft && !exists ? { ...emptyForm(draft.listingId), fields: draft.fields } : null;
      setStart({ uid, form: kept ?? emptyForm(crypto.randomUUID()), restored: !!kept, sent: !!kept && !!draft?.sent });
    })();
    return () => void (alive = false);
  }, [uid]);
  if (catalog.failed) return <><SectionHead title="أضف منتجك" /><Message icon={FileX} text={LOAD_FAILED} action={<Retry onClick={catalog.retry} />} /></>;
  // The form of one account must never be shown to, or saved for, another.
  if (!uid || start?.uid !== uid || catalog.loading) return <Loading />;
  return (
    <Wizard key={start.form.listingId} uid={uid} initial={start.form} restored={start.restored} wasSent={start.sent} categories={catalog.categories} brands={catalog.brands}
      onRestart={() => (writeDraft(uid, null), setStart({ uid, form: emptyForm(crypto.randomUUID()), restored: false, sent: false }))} />
  );
}

export function EditProduct({ id }: { id: string }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const catalog = useCatalog();
  const own = useRead(uid ? `${uid} ${id}` : null, async () => {
    const l = await readListing(id, true);
    if (!l || l.ownerId !== uid || !ownerActionsNow(l, Date.now()).includes("edit")) return "none" as const;
    return { form: formOf(l, await readPrivate(id)), status: l.status, flash: isFlash(l, Date.now()) };
  });
  if (own.failed || catalog.failed) {
    return <><SectionHead title="تعديل المنتج" /><Message icon={FileX} text={LOAD_FAILED} action={<Retry onClick={() => (own.failed && own.retry(), catalog.failed && catalog.retry())} />} /></>;
  }
  if (!uid || own.value === null || catalog.loading) return <Loading />;
  if (own.value === "none") {
    return <><SectionHead title="تعديل المنتج" /><Message icon={FileX} text="لا يمكنك تعديل هذا الإعلان" action={<Link href="/electronics/mine" className="btn-primary">إعلاناتي</Link>} /></>;
  }
  return <Wizard uid={uid} initial={own.value.form} status={own.value.status} flash={own.value.flash} categories={catalog.categories} brands={catalog.brands} />;
}

/* ------------------------------ form ------------------------------ */
const Bar = ({ value, className }: { value: number; className?: string }) => (
  <div className={cn("h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800", className)}>
    <div className="h-full rounded-full bg-action-500 transition-all" style={{ width: `${Math.round(value * 100)}%` }} />
  </div>
);
const map = (v: unknown): Doc => (typeof v === "object" && v !== null ? (v as Doc) : {});

/** What others ask for the same product. Nothing when there are too few of it. */
function PriceHint({ category, fields }: { category: Category | null; fields: Doc }) {
  const { value } = useRead(priceKey(category, fields), () => readPriceStats(category, fields));
  if (!value) return null;
  return (
    <p className="rounded-2xl bg-brand-50 p-3 text-sm leading-7 text-brand-900 dark:bg-brand-900/30 dark:text-brand-100">
      السعر الأوسط المعروض لمثله <b>{formatPrice(value.median)}</b>، وأغلبها بين {formatPrice(value.p25)} و{formatPrice(value.p75)} (من {value.count} إعلانات).
    </p>
  );
}

function Wizard({ uid, initial, status, flash = false, restored = false, wasSent = false, categories, brands, onRestart }: {
  uid: string;
  initial: Form;
  /** Of the listing being edited; absent for a new one. */
  status?: string;
  /** A flash price is running on it: the server refuses a new price until it ends. */
  flash?: boolean;
  restored?: boolean;
  wasSent?: boolean;
  categories: Category[];
  brands: Brand[];
  onRestart?: () => void;
}) {
  const edit = status !== undefined;
  const { profile } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [form, setForm] = useState(initial);
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(-1); // the last step "next" was pressed on
  const [refused, setRefused] = useState<Errors>({});
  const [typed, setTyped] = useState<Record<string, string>>({}); // numbers as they are written
  const [sending, setSending] = useState<Progress | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const files = useRef<Files>({});
  const uploaded = useRef<Uploaded>({});
  const sent = useRef(wasSent);
  const top = useRef<HTMLDivElement | null>(null);

  const f = form.fields;
  const specs = map(f.specs);
  const contact = map(f.contact);
  const category = categories.find((c) => c.id === f.categoryId) ?? null;
  const brand = brands.find((b) => b.id === f.brandId) ?? null;
  const changed = useMemo(() => changedFields(form, category), [form, category]);
  const dirty = done === null && (edit ? changed.length > 0 : !isEmptyForm(form));
  const errors: Errors = { ...formErrors(form, category, brand), ...refused };

  useEffect(() => {
    if (!edit && done === null) writeDraft(uid, form, sent.current);
  }, [edit, form, done, uid]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const go = (n: number) => {
    setStep(n);
    top.current?.scrollIntoView({ block: "start" });
  };
  const change = (next: Form, field: string) => {
    setForm(next);
    setRefused((r) => withoutRefusals(r, field));
  };
  const set = (field: string, value: unknown) => {
    change(setField(form, field, value), field);
    // What belonged to the old category must not come back as typed.
    if (field === "categoryId" && value !== f.categoryId) setTyped((t) => Object.fromEntries(Object.entries(t).filter(([k]) => !k.startsWith("specs."))));
  };
  const firstBad = (upTo: number) => {
    const steps = Object.keys(errors).map(stepOf).filter((s) => s <= upTo);
    return steps.length ? Math.min(...steps) : null;
  };
  const errorOf = (field: string) => {
    const code = refused[field] ?? (stepOf(field) <= tried ? errors[field] : undefined);
    return code ? errorText(field, code) : null;
  };

  const next = () => {
    setTried(Math.max(tried, step));
    const bad = firstBad(step);
    if (bad === null) return go(step + 1);
    toast.warning("أكمل البيانات المطلوبة");
    if (bad !== step) go(bad);
  };
  const send = async () => {
    setTried(FORM_STEPS - 1);
    const bad = firstBad(FORM_STEPS - 1);
    if (bad !== null) return go(bad);
    setSending({ label: "إرسال الإعلان", fraction: 0 });
    sent.current = true;
    if (!edit) writeDraft(uid, form, true);
    try {
      setDone(await submitListing(uid, form, category, files.current, uploaded.current, setSending));
      if (!edit) writeDraft(uid, null);
      top.current?.scrollIntoView({ block: "start" });
    } catch (e) {
      const fields = e instanceof CallError ? e.fields : {};
      if (Object.keys(fields).length) {
        setRefused(fields);
        go(Math.min(...Object.keys(fields).map(stepOf)));
      }
      toast.error(errorMessage(e));
    }
    setSending(null);
  };

  /* -------- files -------- */
  const latest = useRef(form);
  latest.current = form;
  const add = (where: "photos" | "invoices", field: string, max: number) => async (list: FileList | null) => {
    const all = Array.from(list ?? []).filter((x) => /^image\//.test(x.type));
    const { files: picked, refused } = where === "photos" ? await withinSize(all, "electronics") : { files: all, refused: "" };
    if (refused) toast.warning(refused);
    if (all.length < (list?.length ?? 0)) toast.warning("اختر صوراً فقط");
    const { files: good, repeated } = await withoutRepeats(latest.current[where].flatMap((k) => (files.current[k] ? [originalOf(files.current[k])] : [])), picked);
    if (repeated) toast.warning(REPEATED);
    const room = max - latest.current[where].length;
    if (good.length > room) toast.warning(`أُضيفت أول الصور فقط. الحد ${max} صورة.`);
    const keys = good.slice(0, Math.max(0, room)).map((file) => {
      const key = `local:${crypto.randomUUID()}`;
      files.current[key] = file;
      return key;
    });
    if (keys.length) change({ ...latest.current, [where]: [...latest.current[where], ...keys] }, field);
  };
  const [editing, setEditing] = useState("");
  const order = usePhotoOrder((from, to) => change({ ...form, photos: moved(form.photos, from, to) }, "images"));
  const editAt = async (key: string) => {
    setEditing(key);
    try {
      const next = await editFormPhoto(key, files.current, "electronics");
      if (next) change({ ...latest.current, photos: latest.current.photos.map((k) => (k === key ? next : k)) }, "images");
    } catch {
      toast.error("تعذّر فتح الصورة للتعديل. حاول مرة أخرى.");
    }
    setEditing("");
  };
  const picker = (label: string, onPick: (l: FileList | null) => void) => (
    <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-300 p-3 text-sm font-bold text-brand-700 focus-within:ring-4 focus-within:ring-brand-100 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-900/20">
      <ImagePlus size={26} /> {label}
      <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => (onPick(e.target.files), (e.target.value = ""))} />
    </label>
  );
  const picture = (key: string, alt: string) =>
    files.current[key] ? <PhotoThumb file={files.current[key]} alt={alt} boxRatio={4 / 3} />
      : isLocalFile(key) || key.startsWith("private-docs/")
        ? <span className="absolute inset-0 grid place-items-center text-center text-xs font-bold text-slate-500"><span><FileCheck2 className="mx-auto mb-1" size={26} /> فاتورة محفوظة</span></span>
        : <SmartImage src={key} alt={alt} boxRatio={4 / 3} sizes="200px" />;
  const thumb = (key: string, alt: string, remove: () => void, under?: ReactNode, index?: number) => (
    <div key={key} data-photo-index={index} className={`overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 ${index !== undefined && order.over === index ? "ring-4 ring-brand-400" : ""}`}>
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
        {picture(key, alt)}
        <button type="button" onClick={remove} aria-label={`حذف ${alt}`} className="absolute left-1.5 top-1.5 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white"><Trash2 size={15} /></button>
        {index !== undefined && <PhotoTools label={alt} busy={editing === key} onEdit={() => void editAt(key)} handle={order.handle(index)} />}
      </div>
      {under}
    </div>
  );

  /* -------- fields -------- */
  const problem = (field: string) => {
    const e = errorOf(field);
    return e && <p role="alert" className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">{e}</p>;
  };
  const choice = (field: string, label: string, options: Record<string, string>, value = f[field], icons?: Parameters<typeof Chips>[0]["icons"]) => (
    <fieldset>
      <legend className="label">{label}</legend>
      <Chips wrap options={options} icons={icons} value={typeof value === "string" ? value : null} onChange={(v) => set(field, v)} />
      {problem(field)}
    </fieldset>
  );
  const input = (field: string, label: string, o: { hint?: string; max?: number; lines?: number; tel?: boolean; ltr?: boolean; value?: unknown } = {}) => {
    const props = {
      className: "input", placeholder: o.hint, maxLength: o.max, value: String(o.value ?? f[field] ?? ""), "aria-invalid": !!errorOf(field),
      onChange: (e: { target: { value: string } }) => set(field, o.tel ? parsePhone(e.target.value) : e.target.value),
    };
    return (
      <label className="block">
        <span className="label">{label}</span>
        {o.lines ? <textarea rows={o.lines} {...props} /> : <input {...props} dir={o.tel || o.ltr ? "ltr" : "auto"} {...(o.tel && { type: "tel" })} />}
        {problem(field)}
      </label>
    );
  };
  // Text that is no number stays text, which the check refuses.
  const number = (field: string, label: string, value: unknown, save: (v: unknown) => void, o: { hint?: string; error?: string } = {}) => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" inputMode="decimal" placeholder={o.hint} aria-invalid={!!errorOf(o.error ?? field)} value={typed[field] ?? String(value ?? "")}
        onChange={(e) => {
          const v = e.target.value;
          save(v.trim() ? parseAmount(v) ?? v : null);
          setTyped((t) => ({ ...t, [field]: v }));
        }} />
      {problem(o.error ?? field)}
    </label>
  );
  const check = (field: string, label: string, note?: string, value = f[field]) => (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 px-4 py-2 dark:border-slate-700">
      <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={value === true} onChange={(e) => set(field, e.target.checked)} />
      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{label}{note && <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{note}</span>}</span>
    </label>
  );
  const spec = (x: CategoryField) => {
    const field = `specs.${x.key}`;
    const label = x.required ? x.labelAr : `${x.labelAr} (اختياري)`;
    const v = specs[x.key];
    if (x.type === "text") return <div key={field}>{input(field, label, { max: LIMITS.specTextMax, value: v ?? "" })}</div>;
    if (x.type === "number") return <div key={field}>{number(field, x.unit ? `${label} (${unitLabel(x.unit, "ar")})` : label, v, (n) => set(field, n), { hint: x.min !== null && x.max !== null ? `من ${x.min} إلى ${x.max}` : undefined })}</div>;
    if (x.type === "bool") {
      return (
        <fieldset key={field}>
          <legend className="label">{label}</legend>
          <div className="flex gap-2">{[true, false].map((b) => <Chip key={String(b)} selected={v === b} onClick={() => set(field, v === b ? null : b)}>{b ? "نعم" : "لا"}</Chip>)}</div>
          {problem(field)}
        </fieldset>
      );
    }
    const chosen = Array.isArray(v) ? (v as string[]) : typeof v === "string" ? [v] : [];
    const options = x.options.filter((o) => o.active || chosen.includes(o.id));
    const pick = (id: string) => {
      const on = chosen.includes(id);
      if (x.type === "select") return set(field, on && !x.required ? null : id);
      set(field, on ? chosen.filter((c) => c !== id) : [...chosen, id]);
    };
    return (
      <fieldset key={field}>
        <legend className="label">{label}</legend>
        <div className="flex flex-wrap gap-2">{options.map((o) => <Chip key={o.id} selected={chosen.includes(o.id)} onClick={() => pick(o.id)}>{o.ar}</Chip>)}</div>
        {problem(field)}
      </fieldset>
    );
  };

  const names = (all: { id: string; nameAr: string }[]) => Object.fromEntries(all.map((x) => [x.id, x.nameAr]));
  const cats = categories.filter((c) => c.active || c.id === f.categoryId);
  const subs = category?.subcategories.filter((s) => s.active || s.id === f.subcategoryId) ?? [];
  const makers = brands.filter((b) => b.id !== "other" && (b.id === f.brandId || (b.active && category !== null && b.categoryIds.includes(category.id))));
  const warranty = map(f.warranty);
  const warrantyType = typeof warranty.type === "string" ? warranty.type : "none";
  const shown = showsNumber(form);
  const accountPhone = parsePhone(String(profile?.phone ?? ""));

  const steps: (() => ReactNode)[] = [
    () => (
      <>
        {choice("categoryId", "التصنيف", names(cats), f.categoryId, Object.fromEntries(cats.map((c) => [c.id, categoryIcon(c.icon)])))}
        {subs.length > 0 && choice("subcategoryId", "النوع", names(subs))}
        {category && (
          <label className="block">
            <span className="label">الشركة المصنعة</span>
            <select className="input" value={String(f.brandId ?? "")} aria-invalid={!!errorOf("brandId")} onChange={(e) => set("brandId", e.target.value)}>
              <option value="">اختر الشركة</option>
              {makers.map((b) => <option key={b.id} value={b.id}>{b.nameAr === b.nameEn ? b.nameAr : `${b.nameAr} - ${b.nameEn}`}</option>)}
              <option value="other">شركة أخرى</option>
            </select>
            {problem("brandId")}
          </label>
        )}
        {f.brandId === "other" && input("brandText", "اسم الشركة", { max: LIMITS.brandTextMax })}
        {category && input("model", "الموديل (اختياري)", { hint: "مثال: iPhone 13 Pro", max: LIMITS.modelMax })}
        {choice("condition", "الحالة", CONDITION_LABELS)}
      </>
    ),
    () => (
      <>
        {input("title", "عنوان الإعلان", { hint: "مثال: آيفون 13 برو بحالة ممتازة", max: LIMITS.titleMax })}
        {input("description", "وصف المنتج", { hint: "اذكر حالة الجهاز وما يأتي معه وسبب البيع", max: LIMITS.descriptionMax, lines: 6 })}
        {category?.fields.filter((x) => appliesTo(x, f.condition)).map(spec)}
        <fieldset>
          <legend className="label">الضمان</legend>
          <Chips wrap options={FORM_WARRANTY_LABELS} value={warrantyType}
            onChange={(type) => {
              set("warranty", { type, months: type === "none" ? null : warranty.months ?? null });
              if (type === "none") setTyped(({ months: _, ...rest }) => rest);
            }} />
          {warrantyType !== "none" && (
            <div className="mt-3">{number("months", "المدة الباقية من الضمان بالأشهر", warranty.months, (months) => set("warranty", { type: warrantyType, months }), { error: "warranty" })}</div>
          )}
          {warrantyType === "none" && problem("warranty")}
        </fieldset>
        {problem("specs")}
      </>
    ),
    () => (
      <>
        {flash ? <p className="rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">السعر <b>{formatPrice(Number(f.price))}</b>. يمكنك تعديله بعد انتهاء عرض الفلاش.</p>
          : <>{number("price", "السعر (د.ل)", f.price, (v) => set("price", v))}<PriceHint category={category} fields={f} /></>}
        <div className="grid gap-2 sm:grid-cols-2">
          {check("negotiable", "السعر قابل للتفاوض")}
          {check("acceptsTradeIn", "أقبل الاستبدال بجهاز آخر")}
        </div>
        <label className="block">
          <span className="label">المدينة</span>
          <select className="input" value={String(f.city ?? "")} aria-invalid={!!errorOf("city")} onChange={(e) => set("city", e.target.value)}>
            <option value="">اختر المدينة</option>
            {typeof f.city === "string" && !CITIES.includes(f.city) && <option>{f.city}</option>}
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          {problem("city")}
        </label>
        {input("district", "الحي أو المنطقة (اختياري)", { max: LIMITS.districtMax })}
        <fieldset className="space-y-3">
          <legend className="label">كيف يتواصل معك المشترون؟</legend>
          <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">المحادثة داخل التطبيق متاحة دائماً. رقمك لا يظهر إلا إذا فعّلت أحد الخيارين.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {check("contact.phone", "اتصال هاتفي", undefined, contact.phone)}
            {check("contact.whatsapp", "واتساب", undefined, contact.whatsapp)}
          </div>
          {(shown || !!f.contactPhone) && (
            <div>
              {input("contactPhone", shown ? "رقم التواصل" : "رقم التواصل (مخفي الآن)", { hint: "0912345678", max: 20, tel: true })}
              {accountPhone && f.contactPhone !== accountPhone && (
                <button type="button" className="btn-ghost mt-1" onClick={() => set("contactPhone", accountPhone)}>استخدم رقم حسابي</button>
              )}
            </div>
          )}
          {shown && (
            <div>
              <p className="label">أوقات التواصل (اختياري)</p>
              <div className="grid grid-cols-2 gap-2">
                {([["from", "من"], ["to", "إلى"]] as const).map(([part, label]) => (
                  <label key={part} className="block"><span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">{label}</span>
                    <input type="time" className="input" value={String(contact[part] ?? "")} onChange={(e) => set(`contact.${part}`, e.target.value)} />
                  </label>
                ))}
              </div>
              {problem("contact")}
            </div>
          )}
        </fieldset>
      </>
    ),
    () => (
      <>
        <div>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">أضف حتى {LIMITS.maxImages} صور للمنتج نفسه. الصورة الأولى هي الغلاف.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {form.photos.map((key, i) => thumb(key, `الصورة ${i + 1}`, () => change({ ...form, photos: form.photos.filter((x) => x !== key) }, "images"),
              i === 0 ? <p className="py-2 text-center text-xs font-black text-action-700 dark:text-action-300">الغلاف</p> : (
                <button type="button" onClick={() => change({ ...form, photos: [key, ...form.photos.filter((x) => x !== key)] }, "images")}
                  className="flex min-h-10 w-full items-center justify-center gap-1 text-xs font-bold text-brand-700 dark:text-brand-300"><Star size={13} /> اجعلها الغلاف</button>
              ), i))}
            {form.photos.length < LIMITS.maxImages && picker("أضف صوراً", add("photos", "images", LIMITS.maxImages))}
          </div>
          {problem("images")}
        </div>
        <fieldset className="card space-y-4 p-4">
          <legend className="sr-only">إثبات الملكية</legend>
          <div>
            <h2 className="flex items-center gap-2 font-black text-slate-950 dark:text-white"><LockKeyhole size={17} className="text-brand-700 dark:text-brand-300" /> إثبات الملكية (اختياري)</h2>
            <p className="mt-1 text-xs leading-6 text-slate-500 dark:text-slate-400">رقم IMEI والرقم التسلسلي وصور الفاتورة لا يراها إلا أنت وإدارة المنصة.</p>
          </div>
          {input("imei", "رقم IMEI", { hint: "للهواتف: اطلب *#06# لتراه", max: 24, ltr: true })}
          {input("serial", "الرقم التسلسلي", { max: LIMITS.serialMax, ltr: true })}
          {check("hasInvoice", "عندي فاتورة الشراء", "يظهر في الإعلان أن الفاتورة متوفرة")}
          {f.hasInvoice === true && (
            <div>
              <p className="mb-3 text-xs leading-6 text-slate-500 dark:text-slate-400">أرفق صورة الفاتورة لتحصل على شارة «فاتورة موثّقة» بعد أن نراجعها.</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {form.invoices.map((key, i) => thumb(key, `صورة الفاتورة ${i + 1}`, () => change({ ...form, invoices: form.invoices.filter((x) => x !== key) }, "invoicePaths")))}
                {form.invoices.length < LIMITS.maxInvoices && picker("صورة الفاتورة", add("invoices", "invoicePaths", LIMITS.maxInvoices))}
              </div>
              {problem("invoicePaths")}
            </div>
          )}
        </fieldset>
      </>
    ),
    () => {
      const maker = f.brandId === "other" ? String(f.brandText ?? "") : brand?.nameAr ?? "";
      const applied = category ? { ...category, fields: category.fields.filter((x) => appliesTo(x, f.condition)) } : null;
      const rows: [string, string, number][] = [
        ["الجهاز", [category?.nameAr, subs.find((s) => s.id === f.subcategoryId)?.nameAr, maker, f.model].filter(Boolean).join("، "), 0],
        ["الحالة", CONDITION_LABELS[f.condition as string] ?? "", 0],
        ["العنوان", String(f.title ?? ""), 1],
        ["الوصف", String(f.description ?? ""), 1],
        ...(applied ? specRows(applied, specs, "ar") : []).map((r): [string, string, number] => [r.label, r.value, 1]),
        ["الضمان", warrantyText({ type: warrantyType, months: typeof warranty.months === "number" ? warranty.months : null }), 1],
        ["السعر", formatPrice(f.price as number), 2],
        ["خيارات البيع", [f.negotiable === true && "قابل للتفاوض", f.acceptsTradeIn === true && "يقبل الاستبدال"].filter(Boolean).join("، "), 2],
        ["المكان", [f.city, f.district].filter(Boolean).join("، "), 2],
        ["التواصل", ["محادثة", contact.phone === true && "اتصال هاتفي", contact.whatsapp === true && "واتساب"].filter(Boolean).join("، "), 2],
        ["الصور", String(form.photos.length), 3],
        ["الفاتورة", f.hasInvoice === true ? "متوفرة" : "غير متوفرة", 3],
      ];
      const after = edit ? statusAfterEdit(status, changed) : null;
      return (
        <>
          <dl className="card px-4">
            {rows.filter(([, v]) => v).map(([k, v, s], i) => (
              <div key={`${k}${i}`} className="flex items-center gap-3 border-b border-slate-100 py-3 text-sm last:border-0 dark:border-slate-800">
                <dt className="w-28 shrink-0 text-slate-500 dark:text-slate-400">{k}</dt>
                <dd dir="auto" className="line-clamp-4 min-w-0 flex-1 break-words text-right font-bold text-slate-900 dark:text-white">{v}</dd>
                <button type="button" onClick={() => go(s)} aria-label={`تعديل ${k}`} className="min-h-10 text-xs font-bold text-brand-700 dark:text-brand-300">تعديل</button>
              </div>
            ))}
          </dl>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {!edit ? `نراجع الإعلان قبل نشره، ويبقى ظاهراً ${LIFETIME_DAYS} يوماً من النشر.`
              : !changed.length ? "لم تغيّر شيئاً بعد"
              : after === "pending" ? "سنراجع تعديلك، ولا يظهر الإعلان للناس حتى نوافق عليه."
              : "يُحفظ تعديلك فوراً دون مراجعة."}
          </p>
        </>
      );
    },
  ];

  const last = step === FORM_STEPS;
  if (done !== null) {
    return (
      <div ref={top} className="mx-auto max-w-lg py-14 text-center">
        <CheckCircle2 size={60} className="mx-auto text-emerald-500" />
        <h1 className="mt-4 text-2xl font-black text-slate-950 dark:text-white">{done === "pending" ? "وصل إعلانك للمراجعة" : "حُفظت التعديلات"}</h1>
        {done === "pending" && <p className="mt-2 text-slate-600 dark:text-slate-300">سنرسل لك إشعاراً عند نشره أو إن احتاج تعديلاً.</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/electronics/mine" className="btn-primary">إعلاناتي في الإلكترونيات</Link>
          <Link href={listingPath(form.listingId)} className="btn-secondary">عرض الإعلان</Link>
        </div>
      </div>
    );
  }
  return (
    <div ref={top} className="mx-auto max-w-2xl scroll-mt-24">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{edit ? "تعديل المنتج" : "أضف منتجك"}، الخطوة {step + 1} من {TITLES.length}</p>
          <h1 className="text-2xl font-black text-slate-950 dark:text-white">{TITLES[step]}</h1>
        </div>
        <Link href={edit ? "/electronics/mine" : "/electronics"} className="btn-ghost" onClick={(e) => {
          if (!edit || !dirty) return;
          e.preventDefault();
          void confirm({ title: "تجاهل التعديلات؟", message: "لن يُحفظ ما غيّرته في هذا الإعلان.", confirmLabel: "تجاهل التعديلات", tone: "danger" })
            .then((ok) => ok && router.push("/electronics/mine"));
        }}>إغلاق</Link>
      </div>
      <Bar value={(step + 1) / TITLES.length} className="mb-6" />
      {restored && step === 0 && (
        <div className="card mb-5 flex flex-wrap items-center gap-2 p-3 text-sm font-bold text-slate-800 dark:text-slate-100">
          <History size={17} className="text-brand-700 dark:text-brand-300" />
          <span className="flex-1">استعدنا ما كتبته سابقاً. أضف الصور من جديد.</span>
          <button type="button" className="btn-ghost" onClick={onRestart}>ابدأ من جديد</button>
        </div>
      )}
      <fieldset disabled={sending !== null} className="space-y-6">
        <legend className="sr-only">{TITLES[step]}</legend>
        {steps[step]()}
        <div className="flex gap-2 border-t border-slate-200 pt-5 dark:border-slate-800">
          {step > 0 && <button type="button" className="btn-secondary" onClick={() => go(step - 1)}><ArrowRight size={16} /> السابق</button>}
          <button type="button" className={cn("flex-1", last ? "btn-action" : "btn-primary")} disabled={last && edit && !changed.length} onClick={last ? send : next}>
            {sending ? <Loader2 className="animate-spin" size={18} /> : last ? (edit ? "حفظ التعديلات" : "إرسال للمراجعة") : <>التالي <ArrowLeft size={16} /></>}
          </button>
        </div>
      </fieldset>
      {sending && (
        <div role="status" className="mt-4 space-y-2 text-center text-sm font-bold text-slate-700 dark:text-slate-200">
          <p>{sending.label}</p>
          <Bar value={sending.fraction} />
          <p className="text-xs font-normal text-slate-500 dark:text-slate-400">لا تغلق الصفحة حتى ينتهي الإرسال</p>
        </div>
      )}
    </div>
  );
}
