"use client";

/** Proof of business: an office or a company sends its commercial registry once; staff accept it before anything is published. */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Ban, CheckCircle2, Clock, FileCheck2, FileUp, FileX, ImagePlus, Loader2, Lock, X, XCircle, type LucideIcon } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useMyBusiness } from "@/hooks/real-estate/use-real-estate";
import { libyaCities } from "@/lib/categories";
import { errorMessage, PropertyCallError, submitBusiness } from "@/lib/real-estate/client";
import { ADVERTISER_TYPES, BUSINESS_LIMITS, BUSINESS_TYPES, validateBusiness, type PropertyBusiness } from "@/lib/real-estate/core";
import { cleanPhone, errorText } from "@/lib/real-estate/form";
import { Chip, Loading, Message, Retry, SectionHead } from "./ui";

const TITLE = "إثبات النشاط التجاري";

function stateOf(b: PropertyBusiness | null): [LucideIcon, string, string] {
  switch (b?.status) {
    case undefined: return [FileUp, "text-action-600", "على المكاتب والشركات إرسال مستندات تثبت نشاطها التجاري، مرة واحدة فقط."];
    case "pending": return [Clock, "text-amber-500", "مستنداتك قيد المراجعة. يمكنك إرسال إعلانك، ويُنشر بعد قبول المستندات."];
    case "verified": return [CheckCircle2, "text-emerald-600", "مستندات نشاطك التجاري مقبولة. لن نطلبها مرة أخرى."];
    case "rejected": return [XCircle, "text-rose-600", "لم تُقبل مستنداتك. صحّحها وأرسلها من جديد."];
    default: return [Ban, "text-rose-600", "توثيق نشاطك التجاري موقوف. تواصل مع الإدارة."];
  }
}

function State({ proof }: { proof: PropertyBusiness | null }) {
  const [Icon, color, text] = stateOf(proof);
  return (
    <div className="flex items-start gap-2.5 text-sm font-bold text-slate-800 dark:text-slate-100">
      <Icon size={19} className={`mt-0.5 shrink-0 ${color}`} aria-hidden="true" />
      <div>
        <p>{text}</p>
        {proof?.reason && <p className="mt-1 whitespace-pre-line text-slate-600 dark:text-slate-300">السبب: {proof.reason}</p>}
      </div>
    </div>
  );
}

const canSend = (b: PropertyBusiness | null) => b === null || b.status === "rejected";

/**
 * Where the proof of this account stands, with the form in a sheet: leaving the page would lose the photos of a listing.
 * Nothing for a person, for an accepted proof, and while the state is unknown (the server checks anyway).
 */
export function BusinessNotice({ type, proof }: { type: unknown; proof: ReturnType<typeof useMyBusiness> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const b = proof.value;
  if (!BUSINESS_TYPES.includes(type as string) || proof.loading || proof.failed || b?.status === "verified") return null;
  return (
    <div className="card space-y-3 p-4">
      <State proof={b} />
      {canSend(b) && (
        <button type="button" className="btn-primary w-full" onClick={() => setOpen(true)}>{b ? "تصحيح المستندات" : "إرسال المستندات"}</button>
      )}
      {/* "contents": the spacing of the card must not move the sheet. */}
      <div className="contents"><Sheet open={open && canSend(b)} title={TITLE} onClose={() => setOpen(false)} busy={busy}>
        <BusinessForm key={`${type}-${b?.revision}`} before={b} type={type as string} onBusy={setBusy} onSent={() => setOpen(false)} />
      </Sheet></div>
    </div>
  );
}

export function BusinessPage() {
  const asked = useSearchParams().get("type") ?? ""; // the projects page asks for a company
  const { user } = useAuth();
  const proof = useMyBusiness();
  const b = proof.value;
  return (
    <>
      <SectionHead title={TITLE} />
      {proof.failed ? <Message icon={FileX} text="تعذّر تحميل المستندات. تحقّق من اتصالك." action={<Retry onClick={() => window.location.reload()} />} />
        : proof.loading || !user ? <Loading /> : (
          <div className="mx-auto max-w-2xl space-y-5">
            <div className="card p-4"><State proof={b} /></div>
            {canSend(b) ? <BusinessForm key={b?.revision} before={b} type={BUSINESS_TYPES.includes(asked) ? asked : undefined} /> : <div className="card px-4"><BusinessRows proof={b!} /></div>}
          </div>
        )}
    </>
  );
}

/** What was sent, as text. */
export function BusinessRows({ proof: b }: { proof: PropertyBusiness }) {
  const rows = [["المعلن", b.typeLabel], ["الاسم التجاري", b.name], ["رقم السجل التجاري", b.registryNumber], ["رقم الهاتف", b.phone], ["المدينة", b.city]];
  return (
    <dl>
      {rows.map(([k, v]) => (
        <div key={k} className="flex gap-3 border-b border-slate-100 py-2.5 text-sm last:border-0 dark:border-slate-800">
          <dt className="w-32 shrink-0 text-slate-500 dark:text-slate-400">{k}</dt>
          <dd dir="auto" className="min-w-0 flex-1 break-words text-right font-bold text-slate-900 dark:text-white">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const DOCS = { registryDoc: "صورة السجل التجاري", licenseDoc: "صورة الترخيص أو الشهادة الضريبية (اختياري)" };
type Doc = keyof typeof DOCS;
/** A picked photo has no stored path yet; it is checked when it is uploaded. */
const PICKED = "private-docs/x/real-estate-business/picked_file.jpg";

/** Not a <form>: it also opens inside the forms of a listing and of a card. */
function BusinessForm({ before, type, onBusy, onSent }: {
  before: PropertyBusiness | null;
  type?: string;
  onBusy?: (busy: boolean) => void;
  onSent?: () => void;
}) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const [d, setD] = useState<Record<string, string>>({
    type: type ?? before?.type ?? "", businessName: before?.name ?? "", registryNumber: before?.registryNumber ?? "",
    phone: before?.phone ?? "", city: before?.city ?? "",
  });
  const [stored, setStored] = useState<Record<Doc, string | null>>({ registryDoc: before?.registryDoc ?? null, licenseDoc: before?.licenseDoc ?? null });
  const [files, setFiles] = useState<Record<Doc, File | null>>({ registryDoc: null, licenseDoc: null });
  const uploaded = useRef(new Map<File, string>());
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const problems = validateBusiness({
    ...d, ...Object.fromEntries((Object.keys(DOCS) as Doc[]).map((k) => [k, files[k] ? PICKED : stored[k]])),
  });
  const clear = (k: string) => setRefused(({ [k]: _, ...rest }) => rest);
  const set = (k: string, v: string) => {
    setD({ ...d, [k]: v });
    clear(k);
  };
  const setDoc = (k: Doc, file: File | null) => {
    setFiles((x) => ({ ...x, [k]: file }));
    setStored((x) => ({ ...x, [k]: null }));
    clear(k);
  };
  const problem = (k: string) => {
    const code = refused[k] ?? (tried ? problems[k] : undefined);
    const text = code === "required" && k === "registryDoc" ? "أرفق صورة السجل التجاري" : code === "too_short" ? "النص قصير جداً" : code && errorText(k, code);
    return text && <p role="alert" className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">{text}</p>;
  };

  const send = async () => {
    setTried(true);
    if (!user) return;
    if (Object.keys(problems).length) return toast.warning("أكمل البيانات المطلوبة");
    setBusy(true);
    onBusy?.(true);
    try {
      await submitBusiness(user.uid, { ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()])), ...stored }, files, uploaded.current);
      toast.success("وصلت مستنداتك، وسنراجعها");
      onSent?.();
    } catch (e) {
      if (e instanceof PropertyCallError) {
        setRefused(e.fields);
        for (const k of Object.keys(DOCS) as Doc[])
          if (e.fields[k]) {
            // A refused photo must be picked again, not sent again.
            setFiles((x) => ({ ...x, [k]: null }));
            setStored((x) => ({ ...x, [k]: null }));
          }
      }
      toast.error(errorMessage(e));
    }
    setBusy(false);
    onBusy?.(false);
  };

  const input = (k: string, label: string, max: number, o: { hint?: string; tel?: boolean } = {}) => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" maxLength={max} placeholder={o.hint} value={d[k]} aria-invalid={!!(refused[k] ?? (tried && problems[k]))}
        {...(o.tel && { type: "tel", dir: "ltr" })} onChange={(e) => set(k, o.tel ? cleanPhone(e.target.value) : e.target.value)} />
      {problem(k)}
    </label>
  );
  return (
    <fieldset disabled={busy} className="space-y-5"
      onKeyDown={(e) => e.key === "Enter" && e.target instanceof HTMLInputElement && e.preventDefault() /* it would submit the form around */}>
      <legend className="sr-only">{TITLE}</legend>
      <div>
        <div className="flex flex-wrap gap-2">
          {BUSINESS_TYPES.map((t) => <Chip key={t} selected={d.type === t} onClick={() => set("type", t)}>{ADVERTISER_TYPES[t]}</Chip>)}
        </div>
        {problem("type")}
      </div>
      {input("businessName", "الاسم التجاري", BUSINESS_LIMITS.nameMax, { hint: "كما هو في السجل التجاري" })}
      {input("registryNumber", "رقم السجل التجاري", BUSINESS_LIMITS.registryMax)}
      <div>
        {input("phone", "رقم الهاتف", 16, { tel: true })}
        {profile?.phone && d.phone !== cleanPhone(profile.phone) && (
          <button type="button" className="btn-ghost mt-1" onClick={() => set("phone", cleanPhone(profile.phone))}>استخدم رقم حسابي</button>
        )}
      </div>
      <label className="block">
        <span className="label">المدينة</span>
        <select className="input" value={d.city} onChange={(e) => set("city", e.target.value)}>
          <option value="">اختر المدينة</option>
          {d.city && !libyaCities.includes(d.city) && <option>{d.city}</option>}
          {libyaCities.map((c) => <option key={c}>{c}</option>)}
        </select>
        {problem("city")}
      </label>
      {(Object.keys(DOCS) as Doc[]).map((k) => (
        <div key={k}>
          <p className="label">{DOCS[k]}</p>
          {files[k] || stored[k] ? (
            <div className="card flex items-center gap-3 p-3 text-sm">
              {files[k] ? <Preview file={files[k]!} /> : <FileCheck2 className="text-emerald-600" />}
              <span className="flex-1">{files[k] ? "الصورة جاهزة للإرسال" : "الصورة التي أرسلتها سابقاً"}</span>
              <button type="button" className="btn-ghost" aria-label={`إزالة ${DOCS[k]}`} onClick={() => setDoc(k, null)}><X size={17} /></button>
            </div>
          ) : (
            <label className="btn-secondary w-full cursor-pointer focus-within:ring-4 focus-within:ring-brand-100">
              <ImagePlus size={17} /> اختر صورة
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
                const f = e.target.files?.[0];
                if (f && f.type.startsWith("image/")) setDoc(k, f);
                else if (f) toast.warning("اختر صوراً فقط");
                e.target.value = "";
              }} />
            </label>
          )}
          {problem(k)}
        </div>
      ))}
      <p className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
        <Lock size={15} className="shrink-0 text-emerald-600" /> مستنداتك خاصة: لا يراها إلا فريق المراجعة، ولا تظهر في التطبيق أو الموقع.
      </p>
      <button type="button" className="btn-primary w-full" onClick={send}>
        {busy ? <Loader2 size={18} className="animate-spin" /> : "إرسال للمراجعة"}
      </button>
    </fieldset>
  );
}

function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" className="h-16 w-16 rounded-xl object-cover" /> : null;
}
