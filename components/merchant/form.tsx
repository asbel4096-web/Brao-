"use client";

/** The owner's side of a merchant: where it stands, what each section waits for, and the form in three steps. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronLeft, Copy, ImagePlus, Loader2, MapPin, Pencil, Plus, QrCode, Store as StoreIcon, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { Strip } from "@/components/electronics/owner-tools";
import { QrSheet } from "@/components/electronics/store-tools";
import { Chip, LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { PhotoThumb } from "@/components/listing-images/photo-thumb";
import { editPhoto } from "@/lib/media/edit-photo";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useToast } from "@/contexts/ToastContext";
import { useRead, useWatch } from "@/hooks/electronics/use-electronics";
import { useDepartments, useMerchant } from "@/hooks/merchant/use-merchant";
import { useTraderProfile } from "@/hooks/useTraderProfile";
import { CallError, errorMessage, type Files, type Uploaded } from "@/lib/electronics/client";
import { CITIES, latinDigits } from "@/lib/electronics/core";
import { isLocalFile, parsePhone } from "@/lib/electronics/form";
import { deleteMerchant, readSources, saveMerchant, watchChange, type Change } from "@/lib/merchant/client";
import {
  DAYS, DAY_LABELS, DEPARTMENTS, LIMITS, PAYMENT_METHODS, SOCIAL, TYPES, departmentLabel, typeLabel, type Doc, type Errors, type Hours, type Merchant,
} from "@/lib/merchant/core";
import {
  branchOf, departmentStatus, draftOf, errorText, prefill, stepErrors, stepOf, withDepartment, withType, type BranchDraft, type Draft, type Step,
} from "@/lib/merchant/form";
import { SITE_URL } from "@/lib/seo";
import { storePath } from "@/lib/storefront/core";
import { cn } from "@/lib/utils";

const useChange = (uid: string) => useWatch<Change>(`merchant change ${uid}`, (cb, onErr) => watchChange(uid, cb, onErr));

/** `handle`: the reserved name of the store link. `dashboard`: shown with the store, under how it stands; it gets what opens the form. */
export function MyMerchant({ uid, profile, handle, dashboard }: {
  uid: string; profile: Doc | null; handle: string | null; dashboard?: (m: Merchant, onEdit: () => void) => ReactNode;
}) {
  const m = useMerchant(uid);
  const [editing, setEditing] = useState(false);
  // Never the empty form after a failed read: saving it would replace the store.
  if (m.failed) return <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  if (m.loading) return <Loading />;
  if (editing) return <OpenForm uid={uid} merchant={m.value} profile={profile} onClose={() => setEditing(false)} />;
  if (m.value) return <Standing merchant={m.value} handle={handle} dashboard={dashboard} onEdit={() => setEditing(true)} />;
  return (
    <Message icon={StoreIcon} text="اجمع سياراتك ومنتجاتك وعقاراتك وخدماتك في صفحة واحدة باسم متجرك، مع فروعك وساعات عملك ورابط ورمز QR."
      action={<button type="button" className="btn-action" onClick={() => setEditing(true)}>أنشئ متجرك</button>} />
  );
}

/* ------------------------------ where it stands ------------------------------ */
const LABELS: Record<string, string> = { pending: "قيد المراجعة", approved: "منشور", rejected: "مرفوض", suspended: "أوقفته الإدارة" };
const DOTS: Record<string, string> = { pending: "bg-amber-500", approved: "bg-emerald-500" };
const NOTES: Record<string, string> = {
  pending: "نراجع متجرك قبل أن تظهر صفحته الموحّدة. تبقى صفحتك الحالية وإعلاناتك كما هي.",
  rejected: "عدّل بيانات المتجر ليعود إلى المراجعة.", suspended: "إعلاناتك باقية كما هي. راسل الدعم إن أردت الاعتراض.",
};

function Standing({ merchant: m, handle, dashboard, onEdit }: {
  merchant: Merchant; handle: string | null; dashboard?: (m: Merchant, onEdit: () => void) => ReactNode; onEdit: () => void;
}) {
  const change = useChange(m.uid).value;
  const toast = useToast(), confirm = useConfirm();
  const [qr, setQr] = useState(false);
  const [busy, setBusy] = useState(false);
  const refused = change?.rejected === true && !m.needsRecheck, stopped = m.status === "suspended";
  const wanted = m.needsRecheck && change && !change.rejected
    ? [change.name !== m.name && `الاسم الجديد: ${change.name}`, change.type !== m.type && `النشاط الجديد: ${typeLabel(change.type)}`].filter(Boolean).join("\n") : "";
  const link = `${SITE_URL}${storePath(m.uid, handle)}`;
  const copy = () => navigator.clipboard.writeText(link).then(() => toast.success("تم نسخ الرابط"), () => toast.info(link));
  const remove = async () => {
    const ok = await confirm({
      title: "حذف المتجر الموحّد؟", message: "تُحذف صفحة المتجر الموحّدة وبياناتها فقط. تبقى إعلاناتك ومتاجرك الأخرى كما هي، وتعود صفحتك السابقة.", confirmLabel: "حذف المتجر",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteMerchant();
      toast.success("حُذف المتجر الموحّد");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <div className="card flex items-center gap-3 p-4">
        <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 text-xl font-black text-brand-700">
          {m.logo ? <SmartImage src={m.logo} alt="" boxRatio={1} sizes="56px" /> : m.name.charAt(0)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-lg font-black text-slate-900 dark:text-white">{m.name}</span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">{typeLabel(m.type)}، {m.city}</span>
        </span>
        {!stopped && <button type="button" className="btn-secondary" onClick={onEdit}><Pencil size={16} /> تعديل</button>}
      </div>
      <Strip dot={DOTS[m.status]} title={LABELS[m.status] ?? m.status} why={(m.status === "approved" ? refused && change?.reviewReason : m.reviewReason) || wanted || null}
        note={m.status !== "approved" ? NOTES[m.status] : refused ? "لم نقبل الاسم أو النشاط أو الصور الجديدة، وما زالت السابقة ظاهرة."
          : m.needsRecheck ? "نراجع التعديل الجديد. يرى الزبائن السابق حتى نوافق." : null} />
      {m.status === "approved" && (
        <div className="flex flex-wrap gap-2">
          <Link href={storePath(m.uid, handle)} className="btn-primary">صفحة المتجر</Link>
          <button type="button" className="btn-secondary" onClick={copy}><Copy size={16} /> نسخ الرابط</button>
          <button type="button" className="btn-secondary" onClick={() => setQr(true)}><QrCode size={16} /> رمز QR</button>
        </div>
      )}
      {dashboard && <div className="py-4">{dashboard(m, onEdit)}</div>}
      <Sections merchant={m} />
      {!stopped && <button type="button" disabled={busy} onClick={remove} className="btn-ghost text-rose-600 dark:text-rose-400"><Trash2 size={16} /> حذف المتجر الموحّد</button>}
      <QrSheet name={m.name} link={link} file={handle ?? "store"} open={qr} onClose={() => setQr(false)} />
    </div>
  );
}

function Sections({ merchant: m }: { merchant: Merchant }) {
  const trader = useTraderProfile(m.uid);
  const items = useMemo(() => [...trader.listings, ...trader.services], [trader.listings, trader.services]);
  const departments = useDepartments(m.uid, m.departments, items, trader.listingsRead ?? (trader.missing ? false : null), false);
  return (
    <section className="card p-4">
      <h2 className="mb-3 font-black text-slate-900 dark:text-white">أقسام صفحتك</h2>
      {departments.loading ? <Loading /> : (
        <ul className="space-y-2">
          {m.departments.map((d) => {
            const s = departmentStatus(d, departments.facts), failed = departments.failed(d);
            return (
              <li key={d} className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <i className={cn("h-2.5 w-2.5 shrink-0 rounded-full", failed ? "bg-slate-400" : s.shown ? "bg-emerald-500" : "bg-amber-500")} />
                <span className="min-w-0 flex-1">
                  <b className="block text-sm text-slate-900 dark:text-white">{departmentLabel(d)}</b>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{failed ? "تعذّر معرفة حالة القسم" : s.shown ? s.text : `مخفي عن الزوار. ${s.text}`}</span>
                </span>
                {failed ? <Retry onClick={() => departments.retry(d)} />
                  : s.href && <Link href={s.href} className="inline-flex min-h-11 items-center gap-1 text-sm font-black text-brand-700 dark:text-brand-300">إكمال <ChevronLeft size={16} aria-hidden="true" /></Link>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------ the form ------------------------------ */
function OpenForm({ uid, merchant: m, profile, onClose }: { uid: string; merchant: Merchant | null; profile: Doc | null; onClose: () => void }) {
  const change = useChange(uid);
  const sources = useRead(m ? null : `merchant sources ${uid}`, () => readSources(uid));
  // Kept once made: what arrives later, also from its own save, must not change the form.
  const [start, setStart] = useState<{ draft: Draft; revision: number | null; status: string | null } | null>(null);
  const waits = m?.needsRecheck === true, c = change.value;
  const matches = c !== null && !c.rejected && c.revision === m?.revision;
  const ready = m ? !waits || matches : !sources.loading;
  useEffect(() => {
    if (start || !ready) return;
    setStart(m ? { draft: draftOf(m, waits ? c : null), revision: m.revision, status: m.status }
      : { draft: prefill({ profile: profile ?? undefined, ...sources.value }), revision: null, status: null });
  }, [start, ready, waits, m, c, profile, sources.value]);
  if (start) return start.status === "suspended" ? <Strip title={LABELS.suspended} note={NOTES.suspended} /> : <Form uid={uid} {...start} onClose={onClose} />;
  if (change.failed) return <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  return <Loading />;
}

const STEPS = ["النشاط والأقسام", "الهوية والتواصل", "الفروع والساعات والدفع"];
const SOCIAL_LABELS: Record<string, string> = { facebook: "فيسبوك", instagram: "إنستغرام", tiktok: "تيك توك", website: "الموقع الإلكتروني" };
const Problem = ({ field, code }: { field: string; code?: string }) =>
  code ? <p role="alert" className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">{errorText(field, code)}</p> : null;

function Form({ uid, draft, revision, status, onClose }: { uid: string; draft: Draft; revision: number | null; status: string | null; onClose: () => void }) {
  const toast = useToast(), confirm = useConfirm();
  const [d, setD] = useState(draft);
  const [step, setStep] = useState<Step>(1);
  const [tried, setTried] = useState<Partial<Record<Step, boolean>>>({});
  const [refused, setRefused] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  // Two quick presses come before the button is disabled.
  const sending = useRef(false);
  const files = useRef<Files>({});
  const uploaded = useRef<Uploaded>({});
  const top = useRef<HTMLFormElement>(null);
  const dirty = d !== draft;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const problems = { ...(tried[step] ? stepErrors(d, step) : {}), ...refused };
  const change = (next: Draft, ...fields: string[]) => {
    setD(next);
    setRefused((r) => Object.fromEntries(Object.entries(r).filter(([f]) => !fields.some((x) => f === x || f.startsWith(`${x}.`)))));
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => change({ ...d, [k]: v }, k);
  const setBranch = (i: number, b: BranchDraft) => change({ ...d, branches: d.branches.map((x, at) => (at === i ? b : x)) }, `branches.${i}`);
  const go = (s: Step) => {
    setStep(s);
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const pick = async (k: "logo" | "cover", picked: File | undefined) => {
    if (!picked) return;
    if (!/^image\//.test(picked.type)) return toast.warning("اختر صوراً فقط");
    const file = await editPhoto(picked, k);
    if (!file) return;
    const key = `local:${crypto.randomUUID()}`;
    files.current[key] = file;
    set(k, key);
  };
  const next = async () => {
    // The first step with a problem, up to this one.
    const wrong = ([1, 2, 3] as Step[]).filter((s) => s <= step).find((s) => Object.keys(stepErrors(d, s)).length);
    if (wrong) {
      setTried({ ...tried, [step]: true, [wrong]: true });
      if (wrong !== step) go(wrong);
      return toast.warning("أكمل البيانات المطلوبة");
    }
    if (step < 3) return go((step + 1) as Step);
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const r = await saveMerchant(uid, d, revision, files.current, uploaded.current);
      toast.success(r.waiting ? "حُفظ التعديل. يظهر الاسم أو النشاط أو الصور الجديدة بعد موافقتنا."
        : r.status === "pending" ? "أُرسل متجرك، ونراجعه قبل أن تظهر صفحته" : "حُفظت بيانات متجرك");
      onClose();
    } catch (e) {
      const fields = e instanceof CallError ? e.fields : {};
      setRefused(fields);
      const at = Object.keys(fields).map(stepOf).sort()[0];
      if (at) go(at);
      toast.error(errorMessage(e));
      sending.current = false;
      setBusy(false);
    }
  };
  const close = async () => {
    if (dirty && !(await confirm({ title: "إغلاق النموذج؟", message: "لن تُحفظ التغييرات التي كتبتها.", confirmLabel: "إغلاق دون حفظ" }))) return;
    onClose();
  };

  const field = (at: string, label: string, value: string, onChange: (v: string) => void, o: { hint?: string; max?: number; lines?: number; tel?: boolean; ltr?: boolean } = {}) => {
    const props = {
      className: "input", value, placeholder: o.hint, maxLength: o.max, "aria-invalid": !!problems[at],
      onChange: (e: { target: { value: string } }) => onChange(o.tel ? parsePhone(latinDigits(e.target.value)) : e.target.value),
    };
    return (
      <label className="block">
        <span className="label">{label}</span>
        {o.lines ? <textarea rows={o.lines} {...props} /> : <input {...props} dir={o.tel || o.ltr ? "ltr" : "auto"} {...(o.tel && { type: "tel" })} />}
        <Problem field={at} code={problems[at]} />
      </label>
    );
  };
  const city = (at: string, value: string, onChange: (v: string) => void) => (
    <label className="block">
      <span className="label">المدينة</span>
      <select className="input" value={value} aria-invalid={!!problems[at]} onChange={(e) => onChange(e.target.value)}>
        <option value="">اختر المدينة</option>
        {value && !CITIES.includes(value) && <option>{value}</option>}
        {CITIES.map((c) => <option key={c}>{c}</option>)}
      </select>
      <Problem field={at} code={problems[at]} />
    </label>
  );
  const picture = (k: "logo" | "cover", ratio: number, alt: string) => {
    const at = d[k];
    return at && (isLocalFile(at) ? <PhotoThumb file={files.current[at]} alt={alt} boxRatio={ratio} /> : <SmartImage src={at} alt={alt} boxRatio={ratio} sizes="640px" />);
  };
  const pictureButtons = (k: "logo" | "cover", add: string) => (
    <div>
      <div className="flex flex-wrap gap-2">
        <label className="btn-secondary cursor-pointer focus-within:ring-4 focus-within:ring-brand-100">
          <ImagePlus size={16} /> {d[k] ? "تغيير الصورة" : add}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => (pick(k, e.target.files?.[0]), (e.target.value = ""))} />
        </label>
        {d[k] && <button type="button" className="btn-ghost text-rose-600" onClick={() => set(k, null)}>إزالة</button>}
      </div>
      <Problem field={k} code={problems[k]} />
    </div>
  );

  return (
    <form ref={top} className="card scroll-mt-24 p-4 sm:p-6" noValidate onSubmit={(e) => (e.preventDefault(), void next())}>
      <ol className="mb-5 grid grid-cols-3 gap-2" aria-label="خطوات النموذج">
        {STEPS.map((title, i) => (
          <li key={title} aria-current={step === i + 1 ? "step" : undefined} className={cn("border-t-4 pt-2 text-xs font-bold leading-5",
            step > i ? "border-brand-600 text-brand-800 dark:border-brand-400 dark:text-brand-200" : "border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400")}>
            {i + 1}. {title}
          </li>
        ))}
      </ol>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <legend className="sr-only">{STEPS[step - 1]}</legend>
        {step === 1 && (
          <>
            <Choice label="ما نشاط متجرك؟" note="يحدد القسم الأساسي في صفحتك.">
              {TYPES.filter((t) => t.selectable).map((t) => <Chip key={t.id} selected={d.type === t.id} onClick={() => change(withType(d, t.id), "type", "departments")}>{t.label}</Chip>)}
            </Choice>
            <Problem field="type" code={problems.type} />
            <Choice label="الأقسام التي تظهر في صفحتك" note="كل قسم يعرض إعلاناتك الموجودة فيه، ويبقى مخفياً عن الزوار حتى يكون فيه ما يُعرض.">
              {DEPARTMENTS.map((x) => <Chip key={x.id} selected={d.departments.includes(x.id)} onClick={() => change(withDepartment(d, x.id), "departments")}>{x.label}</Chip>)}
            </Choice>
            <Problem field="departments" code={problems.departments} />
          </>
        )}
        {step === 2 && (
          <>
            {status === "approved" && <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">الاسم والنشاط والشعار والغلاف الجديدة تظهر بعد موافقتنا، وتبقى السابقة ظاهرة حتى ذلك الوقت. بقية البيانات تتغيّر فوراً.</p>}
            <div className="space-y-3">
              <div className="relative h-36 overflow-hidden rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-800 to-ink sm:h-48">{picture("cover", 3, "غلاف المتجر")}</div>
              {pictureButtons("cover", "أضف صورة غلاف")}
            </div>
            <div className="flex items-center gap-4">
              <div className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 text-2xl font-black text-brand-700">{picture("logo", 1, "شعار المتجر") || d.name.trim().charAt(0) || "م"}</div>
              {pictureButtons("logo", "أضف شعاراً")}
            </div>
            {field("name", "اسم المتجر", d.name, (v) => set("name", v), { max: LIMITS.nameMax })}
            {city("city", d.city, (v) => set("city", v))}
            {field("bio", "نبذة (اختياري)", d.bio, (v) => set("bio", v), { hint: "ماذا تقدّم وما الذي يميّز متجرك", max: LIMITS.bioMax, lines: 4 })}
            <div className="grid gap-4 sm:grid-cols-2">
              {field("phone", "رقم الاتصال (اختياري)", d.phone, (v) => set("phone", v), { max: 20, tel: true })}
              {field("whatsapp", "رقم واتساب (اختياري)", d.whatsapp, (v) => set("whatsapp", v), { max: 20, tel: true })}
            </div>
            <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">الأرقام عامة: يراها كل من سجّل الدخول. اتركها فارغة لتكفي المحادثة داخل التطبيق.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {SOCIAL.map((k) => (
                <label key={k} className="block">
                  <span className="label">{SOCIAL_LABELS[k]} (اختياري)</span>
                  <input dir="ltr" type="url" className="input" placeholder="https://" maxLength={LIMITS.linkMax} value={d.social[k] ?? ""} onChange={(e) => set("social", { ...d.social, [k]: e.target.value })} />
                </label>
              ))}
            </div>
            <Problem field="social" code={problems.social} />
          </>
        )}
        {step === 3 && (
          <>
            <Choice label="طرق الدفع في المتجر (اختياري)" note="للعلم فقط: الدفع بينك وبين الزبون.">
              {PAYMENT_METHODS.map((p) => (
                <Chip key={p.id} selected={d.paymentMethods.includes(p.id)}
                  onClick={() => set("paymentMethods", PAYMENT_METHODS.map((x) => x.id).filter((x) => (x === p.id) !== d.paymentMethods.includes(x)))}>{p.label}</Chip>
              ))}
            </Choice>
            <HoursEditor title="ساعات العمل (اختياري)" hours={d.hours} onChange={(h) => set("hours", h)} />
            <Problem field="hours" code={problems.hours} />
            <div className="space-y-3">
              <p className="label">الفروع (اختياري)</p>
              {d.branches.map((b, i) => (
                <div key={b.id} className="space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="flex items-center justify-between gap-3">
                    <b className="min-w-0 break-words text-sm text-slate-900 dark:text-white">{b.name.trim() || `الفرع ${i + 1}`}</b>
                    <button type="button" className="btn-ghost text-rose-600" onClick={() => change({ ...d, branches: d.branches.filter((x) => x !== b) }, "branches")}><Trash2 size={16} /> حذف</button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field(`branches.${i}.name`, "اسم الفرع", b.name, (v) => setBranch(i, { ...b, name: v }), { max: LIMITS.nameMax })}
                    {city(`branches.${i}.city`, b.city, (v) => setBranch(i, { ...b, city: v }))}
                    {field(`branches.${i}.phone`, "رقم الاتصال (اختياري)", b.phone, (v) => setBranch(i, { ...b, phone: v }), { max: 20, tel: true })}
                    {field(`branches.${i}.whatsapp`, "رقم واتساب (اختياري)", b.whatsapp, (v) => setBranch(i, { ...b, whatsapp: v }), { max: 20, tel: true })}
                  </div>
                  {field(`branches.${i}.address`, "العنوان (اختياري)", b.address, (v) => setBranch(i, { ...b, address: v }), { hint: "الشارع وأقرب معلم", max: LIMITS.addressMax })}
                  <Place branch={b} onChange={(location) => setBranch(i, { ...b, location })} />
                  <HoursEditor title="ساعات عمل الفرع (اختياري)" hours={b.hours} onChange={(h) => setBranch(i, { ...b, hours: h })} />
                </div>
              ))}
              <Problem field="branches" code={problems.branches} />
              {d.branches.length < LIMITS.branchesMax && (
                <button type="button" className="btn-secondary" onClick={() => set("branches", [...d.branches, branchOf(crypto.randomUUID().replace(/-/g, "").slice(0, 12))])}><Plus size={16} /> إضافة فرع</button>
              )}
            </div>
          </>
        )}
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button type="submit" className="btn-action flex-1">
            {busy ? <Loader2 className="animate-spin" size={18} /> : step < 3 ? "التالي" : status === "approved" ? <><Check size={18} /> حفظ التعديلات</> : "إرسال للمراجعة"}
          </button>
          {step > 1 && <button type="button" className="btn-secondary" onClick={() => go((step - 1) as Step)}>السابق</button>}
          <button type="button" className="btn-ghost" onClick={close}>إغلاق</button>
        </div>
      </fieldset>
    </form>
  );
}

const Choice = ({ label, note, children }: { label: string; note: string; children: ReactNode }) => (
  <div role="group" aria-label={label}>
    <p className="label">{label}</p>
    <div className="flex flex-wrap gap-2">{children}</div>
    <p className="mt-2 text-xs leading-6 text-slate-500 dark:text-slate-400">{note}</p>
  </div>
);

function Place({ branch: b, onChange }: { branch: BranchDraft; onChange: (l: BranchDraft["location"]) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // The answer may come after more was typed.
  const latest = useRef(onChange);
  latest.current = onChange;
  const locate = () => {
    if (!navigator.geolocation) return toast.error("جهازك لا يدعم تحديد الموقع");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => (setBusy(false), latest.current({ lat: p.coords.latitude, lng: p.coords.longitude })),
      () => (setBusy(false), toast.error("تعذّر تحديد الموقع. اسمح به للمتصفح ثم حاول مجدداً.")),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn-secondary" disabled={busy} onClick={locate}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <MapPin size={16} />} {b.location ? "تحديث الموقع من مكاني الآن" : "أنا في الفرع الآن: احفظ موقعه"}
      </button>
      {b.location && (
        <>
          <a className="btn-ghost" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${b.location.lat},${b.location.lng}`}>عرض على الخريطة</a>
          <button type="button" className="btn-ghost text-rose-600" onClick={() => onChange(null)}>إزالة الموقع</button>
        </>
      )}
    </div>
  );
}

function HoursEditor({ title, hours, onChange }: { title: string; hours: Hours; onChange: (h: Hours) => void }) {
  const put = (day: string, v: Hours[string] | null) => {
    const { [day]: _, ...rest } = hours;
    onChange(v ? { ...rest, [day]: v } : rest);
  };
  // A new day starts like the last one that was filled in.
  const last = DAYS.map((d) => hours[d]).filter((h): h is { open: string; close: string } => !!h && "open" in h).pop() ?? { open: "09:00", close: "18:00" };
  return (
    <details className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700" open={Object.keys(hours).length > 0 || undefined}>
      <summary className="cursor-pointer text-sm font-black text-slate-900 dark:text-white">{title}</summary>
      <div className="mt-3 space-y-2">
        {DAYS.map((day) => {
          const h = hours[day], open = h && "open" in h ? h : null;
          return (
            <div key={day} className="flex flex-wrap items-center gap-2">
              <span className="w-16 text-sm font-bold text-slate-700 dark:text-slate-200">{DAY_LABELS[day]}</span>
              <select className="input w-auto py-2" aria-label={`${DAY_LABELS[day]}: الحالة`} value={open ? "open" : h ? "closed" : ""}
                onChange={(e) => put(day, e.target.value === "open" ? { ...last } : e.target.value ? { closed: true } : null)}>
                <option value="">غير محدد</option>
                <option value="open">مفتوح</option>
                <option value="closed">مغلق</option>
              </select>
              {open && (
                <span dir="ltr" className="flex items-center gap-1.5">
                  <input type="time" className="input w-auto px-2 py-2" aria-label={`${DAY_LABELS[day]}: يفتح`} value={open.open} onChange={(e) => e.target.value && put(day, { ...open, open: e.target.value })} />
                  –
                  <input type="time" className="input w-auto px-2 py-2" aria-label={`${DAY_LABELS[day]}: يغلق`} value={open.close} onChange={(e) => e.target.value && put(day, { ...open, close: e.target.value })} />
                </span>
              )}
            </div>
          );
        })}
        <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">إن كان الإغلاق بعد منتصف الليل فاكتبه كما هو، مثل 02:00. تساوي الوقتين يعني مفتوح 24 ساعة.</p>
      </div>
    </details>
  );
}
