"use client";

/** Adds or edits a property in five steps, the same as the app's. Files are uploaded only when it is sent. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, FileX, History, ImagePlus, Loader2, LocateFixed, MapPin, Star, Trash2, Video, X } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { PhotoThumb } from "@/components/listing-images/photo-thumb";
import { PhotoTools, moved, usePhotoOrder } from "@/components/media/photo-order";
import { editFormPhoto, originalOf } from "@/lib/media/form-photo";
import { withinSize } from "@/lib/media/report";
import { REPEATED, withoutRepeats } from "@/lib/media/same-photo";
import { SmartImage } from "@/components/listing-images/smart-image";
import { ProvidersMap } from "@/components/service-providers/providers-map";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { libyaCities } from "@/lib/categories";
import {
  COUNTRY, errorMessage, prepareVideo, PropertyCallError, readExactPoint, readProperty, submitProperty, type SendProgress,
} from "@/lib/real-estate/client";
import {
  ADVERTISER_TYPES, AMENITIES, BUSINESS_ERROR, businessBlocks, FIELDS_BY_TYPE, INFRASTRUCTURE, INFRASTRUCTURE_AMENITIES, isDailyRent, LEGAL_STATUSES,
  LIFETIME_DAYS, LIMITS, ownerActionsNow, parseLocation, PROPERTY_TYPES, propertyPath, PURPOSES, RENT_PERIODS,
} from "@/lib/real-estate/core";
import {
  changedFields, cleanPhone, emptyForm, errorText, FORM_STEPS, formOf, parseNumber, requiresField, setField, stepErrors, stepOf, takesField,
  type PropertyForm,
} from "@/lib/real-estate/form";
import { cn, formatNumber, formatPrice } from "@/lib/utils";
import { useMyBusiness } from "@/hooks/real-estate/use-real-estate";
import { BusinessNotice } from "./business";
import { CURRENCY } from "./filters";
import { Chip, Loading, Message, Retry, SectionHead } from "./ui";

const TITLES = ["نوع الإعلان", "تفاصيل العقار", "الموقع والتواصل", "الصور والفيديو", "مراجعة الإعلان"];
const draftKey = (uid: string) => `real_estate_draft_${uid}`;

/** What was typed, without files: a browser cannot keep those. */
function readDraft(uid: string): PropertyForm | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(uid)) ?? "null");
    if (!d || typeof d.listingId !== "string" || typeof d.fields !== "object" || !Object.keys(d.fields).length) return null;
    return { ...emptyForm(d.listingId, COUNTRY), fields: d.fields };
  } catch {
    return null;
  }
}
function writeDraft(uid: string, form: PropertyForm | null) {
  try {
    if (form && Object.keys(form.fields).length) localStorage.setItem(draftKey(uid), JSON.stringify({ listingId: form.listingId, fields: form.fields }));
    else localStorage.removeItem(draftKey(uid));
  } catch {
    // Private windows refuse storage; the form works without a draft.
  }
}

export function AddProperty() {
  const { user } = useAuth();
  const [start, setStart] = useState<{ form: PropertyForm; restored: boolean } | null>(null);
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    const draft = readDraft(uid);
    setStart({ form: draft ?? emptyForm(crypto.randomUUID(), COUNTRY), restored: !!draft });
  }, [uid]);
  if (!uid || !start) return <Loading />;
  return (
    <Wizard key={start.form.listingId} uid={uid} initial={start.form} restored={start.restored}
      onRestart={() => (writeDraft(uid, null), setStart({ form: emptyForm(crypto.randomUUID(), COUNTRY), restored: false }))} />
  );
}

export function EditProperty({ id }: { id: string }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const [form, setForm] = useState<PropertyForm | "none" | "failed" | null>(null);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    setForm(null);
    void (async () => {
      const p = await readProperty(id, true);
      if (!p || p.ownerId !== uid || !ownerActionsNow(p, Date.now()).includes("edit")) return "none" as const;
      const exact = p.location && p.locationApproximate ? await readExactPoint(id) : null;
      // Saving the rounded point as if it were the exact one would lose the real place.
      return p.location && p.locationApproximate && !exact ? ("failed" as const) : formOf(p, exact);
    })().catch(() => "failed" as const).then((v) => alive && setForm(v));
    return () => void (alive = false);
  }, [id, uid, run]);
  if (form === null || !uid) return <><SectionHead title="تعديل العقار" /><Loading /></>;
  if (typeof form === "string")
    return (
      <>
        <SectionHead title="تعديل العقار" />
        <Message icon={FileX} text={form === "none" ? "لا يمكنك تعديل هذا الإعلان" : "تعذّر تحميل العقارات. تحقّق من اتصالك."}
          action={form === "none" ? <Link href="/real-estate/mine" className="btn-primary">إعلاناتي</Link> : <Retry onClick={() => setRun(run + 1)} />} />
      </>
    );
  return <Wizard uid={uid} initial={form} edit />;
}

const TRIPOLI = { lat: 32.8872, lng: 13.1913 };
const PHOTO_TYPES = /^image\//;

function Wizard({ uid, initial, edit = false, restored = false, onRestart }: {
  uid: string;
  initial: PropertyForm;
  edit?: boolean;
  restored?: boolean;
  onRestart?: () => void;
}) {
  const { profile } = useAuth();
  const proof = useMyBusiness();
  const router = useRouter();
  const toast = useToast(), confirm = useConfirm();
  const [form, setForm] = useState(initial);
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState<number[]>([]);
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState<Record<string, string>>({}); // numbers as they are written
  const [preparing, setPreparing] = useState<number | null>(null);
  const [sending, setSending] = useState<SendProgress | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const files = useRef<Record<string, File>>({});
  const uploaded = useRef<Record<string, string>>({});
  const videoRun = useRef(0);
  const top = useRef<HTMLDivElement | null>(null);
  const changed = useMemo(() => changedFields(initial, form), [initial, form]);
  const f = form.fields;
  const dirty = changed.length > 0 && sent === null;

  useEffect(() => {
    if (!edit && sent === null) writeDraft(uid, form);
  }, [edit, form, sent, uid]);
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
  const clear = (field: string) => setRefused(({ [field]: _, ...rest }) => rest);
  const set = (field: string, value: unknown) => {
    const next = setField(form, field, value);
    setForm(next);
    clear(field);
    // The new type may have dropped these: their boxes must not come back filled.
    setTyped((t) => Object.fromEntries(Object.entries(t).filter(([k]) => k === field || k in next.fields)));
  };
  const problems = (s: number, given = refused): Record<string, string> => ({
    ...stepErrors(form, s), ...Object.fromEntries(Object.entries(given).filter(([k]) => stepOf(k) === s)),
  });
  const error = (field: string) => {
    const code = refused[field] ?? (tried.includes(step) ? stepErrors(form, step)[field] : undefined);
    return code ? errorText(field, code) : null;
  };

  const next = () => {
    setTried([...tried, step]);
    if (Object.keys(problems(step)).length) return toast.warning("أكمل البيانات المطلوبة");
    // A new listing of an office or a company waits for its documents; the server asks for them again. An edit is held up
    // only by the server: old listings may have none.
    if (step === 0 && !edit && !proof.loading && !proof.failed && businessBlocks(f.advertiserType, proof.value?.status))
      return toast.warning("أرسل مستندات نشاطك التجاري أولاً");
    if (step === 3 && preparing !== null) return toast.info("انتظر حتى ينتهي تجهيز الفيديو");
    go(step + 1);
  };
  const send = async () => {
    for (let s = 0; s < FORM_STEPS; s++)
      if (Object.keys(problems(s)).length) {
        setTried([...tried, s]);
        return go(s);
      }
    setSending({ label: "إرسال الإعلان", fraction: 0 });
    try {
      setSent(await submitProperty(uid, form, files.current, uploaded.current, edit, setSending));
      if (!edit) writeDraft(uid, null);
      top.current?.scrollIntoView({ block: "start" });
    } catch (e) {
      const fields = e instanceof PropertyCallError ? e.fields : {};
      if (Object.keys(fields).length) {
        setRefused(fields);
        go(Math.min(...Object.keys(fields).map(stepOf)));
      } else if (e instanceof PropertyCallError && e.code === BUSINESS_ERROR) go(0); // where the documents are sent from
      toast.error(errorMessage(e));
    }
    setSending(null);
  };

  /* -------- media -------- */
  const addPhotos = async (list: FileList | null) => {
    const all = Array.from(list ?? []), photos = all.filter((x) => PHOTO_TYPES.test(x.type));
    if (photos.length < all.length) toast.warning("اختر صوراً فقط");
    const { files: picked, refused } = await withinSize(photos, "property");
    if (refused) toast.warning(refused);
    const { files: good, repeated } = await withoutRepeats(form.images.flatMap((k) => (files.current[k] ? [originalOf(files.current[k])] : [])), picked);
    if (repeated) toast.warning(REPEATED);
    const room = LIMITS.maxImages - form.images.length;
    if (good.length > room) toast.warning(`أُضيفت أول الصور فقط. الحد ${LIMITS.maxImages} صورة.`);
    const keys = good.slice(0, room).map((file) => {
      const key = `local:${crypto.randomUUID()}`;
      files.current[key] = file;
      return key;
    });
    if (!keys.length) return;
    setForm((x) => ({ ...x, images: [...x.images, ...keys] }));
    clear("images");
  };
  const setImages = (change: (v: string[]) => string[]) => {
    setForm((x) => ({ ...x, images: change(x.images) }));
    clear("images");
  };
  const [editing, setEditing] = useState("");
  const order = usePhotoOrder((from, to) => setImages((v) => moved(v, from, to)));
  const editAt = async (key: string) => {
    setEditing(key);
    try {
      const next = await editFormPhoto(key, files.current, "property");
      if (next) setImages((v) => v.map((k) => (k === key ? next : k)));
    } catch {
      toast.error("تعذّر فتح الصورة للتعديل. حاول مرة أخرى.");
    }
    setEditing("");
  };
  const dropVideo = () => {
    videoRun.current++;
    setPreparing(null);
    setForm((x) => ({ ...x, video: null }));
    clear("video");
  };
  const pickVideo = async (file: File | undefined) => {
    if (!file) return;
    const run = ++videoRun.current;
    setPreparing(0);
    try {
      const ready = await prepareVideo(file, (v) => run === videoRun.current && setPreparing(v));
      if (run !== videoRun.current) return;
      const key = `local:${crypto.randomUUID()}`;
      files.current[key] = ready.file;
      setForm((x) => ({ ...x, video: { url: key, durationSec: ready.durationSec, sizeBytes: ready.file.size } }));
      clear("video");
    } catch (e) {
      if (run === videoRun.current) toast.error(errorMessage(e));
    }
    if (run === videoRun.current) setPreparing(null);
  };
  const videoUrl = form.video?.url;
  const [preview, setPreview] = useState("");
  useEffect(() => {
    const file = videoUrl && files.current[videoUrl];
    if (!file) return setPreview(videoUrl ?? "");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [videoUrl]);

  /* -------- fields -------- */
  const problem = (field: string) => {
    const e = error(field);
    return e && <p role="alert" className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">{e}</p>;
  };
  const choice = (field: string, label: string, options: Record<string, string>) => (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(options).map(([id, text]) => <Chip key={id} selected={f[field] === id} onClick={() => set(field, id)}>{text}</Chip>)}
      </div>
      {problem(field)}
    </fieldset>
  );
  const input = (field: string, label: string, o: { hint?: string; max?: number; lines?: number; tel?: boolean } = {}) => {
    const props = {
      className: "input", placeholder: o.hint, maxLength: o.max, value: String(f[field] ?? ""), "aria-invalid": !!error(field),
      onChange: (e: { target: { value: string } }) => set(field, o.tel ? cleanPhone(e.target.value) : e.target.value),
    };
    return (
      <label className="block">
        <span className="label">{label}</span>
        {o.lines ? <textarea rows={o.lines} {...props} /> : <input {...props} {...(o.tel && { type: "tel", dir: "ltr" })} />}
        {problem(field)}
      </label>
    );
  };
  // Text that is no number stays text, which the check refuses.
  const number = (field: string, label: string, hint?: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" inputMode={field === "floor" ? "text" : "decimal"} placeholder={hint} aria-invalid={!!error(field)}
        value={typed[field] ?? String(f[field] ?? "")}
        onChange={(e) => {
          const v = e.target.value;
          set(field, v.trim() ? parseNumber(v) ?? v : null);
          setTyped((t) => ({ ...t, [field]: v }));
        }} />
      {problem(field)}
    </label>
  );
  const byType = (field: keyof typeof FIELDS_BY_TYPE, label: string, hint?: string) =>
    takesField(f.propertyType, field) && number(field, requiresField(f.propertyType, field) ? label : `${label} (اختياري)`, hint);

  const several = (field: "amenities" | "infrastructure", options: Record<string, string>, id: string) => {
    const now = (f[field] as string[] | undefined) ?? [];
    return (
      <Chip key={id} selected={now.includes(id)} onClick={() => set(field, Object.keys(options).filter((a) => (a === id) !== now.includes(a)))}>
        {options[id]}
      </Chip>
    );
  };
  const flag = (field: string, label: string) => <Chip selected={f[field] === true} onClick={() => set(field, f[field] !== true)}>{label}</Chip>;
  const chips = (label: string, body: ReactNode) => (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">{body}</div>
    </fieldset>
  );
  const daily = isDailyRent(f.purpose, f.rentPeriod);
  // Kept while the point is the same: the map moves back to a new object.
  const point = useMemo(() => parseLocation(f.location), [f.location]);
  const pins = useMemo(() => (point ? [{ id: "p", ...point, label: "موقع العقار" }] : []), [point]);
  const setPoint = (p: { lat: number; lng: number }) => {
    const r = (v: number) => Math.round(v * 1e6) / 1e6;
    const at = setField(form, "location", { lat: r(p.lat), lng: r(p.lng) });
    setForm(at.fields.locationPrecision ? at : setField(at, "locationPrecision", "approximate"));
    clear("location");
  };
  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (p) => setPoint({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => toast.error("تعذّر تحديد موقعك. فعّل خدمة الموقع والإذن."),
      { timeout: 10000, enableHighAccuracy: true },
    );

  const thumb = (key: string, i: number) =>
    files.current[key] ? <PhotoThumb file={files.current[key]} alt={`الصورة ${i + 1}`} boxRatio={4 / 3} />
      : <SmartImage src={key} alt={`الصورة ${i + 1}`} boxRatio={4 / 3} sizes="200px" />;

  const steps: (() => ReactNode)[] = [
    () => (
      <>
        {choice("propertyType", "نوع العقار", PROPERTY_TYPES)}
        {choice("purpose", "الغرض", PURPOSES)}
        {f.purpose === "rent" && choice("rentPeriod", "مدة الإيجار", RENT_PERIODS)}
        {choice("advertiserType", "من المعلن؟", ADVERTISER_TYPES)}
        <BusinessNotice type={f.advertiserType} proof={proof} />
      </>
    ),
    () => (
      <>
        {input("title", "عنوان الإعلان", { hint: "مثال: شقة 3 غرف في حي الأندلس", max: LIMITS.titleMax })}
        {input("description", "وصف العقار", { hint: "اذكر حالة العقار وما يميزه وما القريب منه", max: LIMITS.descriptionMax, lines: 6 })}
        <div className="grid gap-4 sm:grid-cols-2">
          {number("price", `السعر (${CURRENCY})`)}
          {number("area", "المساحة (م²)")}
          {byType("rooms", "عدد الغرف")}
          {byType("bathrooms", "عدد الحمامات")}
          {byType("floor", "الطابق", "0 للأرضي، وسالب لما تحته")}
          {daily && number("maxGuests", "السعة (أشخاص) (اختياري)")}
          {daily && number("deposit", `مبلغ التأمين (${CURRENCY}) (اختياري)`)}
          {byType("parkingCapacity", "سعة الجراج (سيارات)")}
        </div>
        {daily && <p className="text-xs text-slate-500 dark:text-slate-400">حدّد الأيام المحجوزة بعد الإرسال من «تعديل التقويم» في «إعلاناتي العقارية».</p>}
        {chips("المميزات", Object.keys(AMENITIES).filter((a) => a !== "parking" && !INFRASTRUCTURE_AMENITIES.includes(a)).map((a) => several("amenities", AMENITIES, a)))}
        {chips("الكهرباء والمياه والتكييف والإنترنت", (
          <>
            {INFRASTRUCTURE_AMENITIES.map((a) => several("amenities", AMENITIES, a))}
            {Object.keys(INFRASTRUCTURE).map((i) => several("infrastructure", INFRASTRUCTURE, i))}
          </>
        ))}
        {chips("المواقف والمداخل", (
          <>
            {several("amenities", AMENITIES, "parking")}
            {takesField(f.propertyType, "parkingCovered") && flag("parkingCovered", "موقف مغطى")}
            {flag("truckEntrance", "مدخل سيارات كبيرة وشاحنات")}
          </>
        ))}
        {chips("أوراق العقار (اختياري)", Object.entries(LEGAL_STATUSES).map(([id, label]) => (
          <Chip key={id} selected={f.legalStatus === id} onClick={() => set("legalStatus", f.legalStatus === id ? null : id)}>{label}</Chip>
        )))}
        {!!f.legalStatus && (
          <div>
            {chips("هل الأوراق جاهزة للنقل؟", flag("papersReady", "أوراق جاهزة"))}
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">يظهر للناس أن هذا حسب إفادتك. اختر ما تستطيع إثباته فقط.</p>
          </div>
        )}
      </>
    ),
    () => (
      <>
        <label className="block">
          <span className="label">المدينة</span>
          <select className="input" value={String(f.city ?? "")} onChange={(e) => set("city", e.target.value)}>
            <option value="">اختر المدينة</option>
            {typeof f.city === "string" && !libyaCities.includes(f.city) && <option>{f.city}</option>}
            {libyaCities.map((c) => <option key={c}>{c}</option>)}
          </select>
          {problem("city")}
        </label>
        {input("district", "الحي أو المنطقة (اختياري)", { max: LIMITS.districtMax })}
        <div>
          <p className="label">الموقع على الخريطة (اختياري)</p>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">اضغط على مكان العقار في الخريطة.</p>
          <ProvidersMap className="isolate h-72 w-full overflow-hidden rounded-3xl" center={point ?? TRIPOLI}
            points={pins} onPick={setPoint} />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" onClick={locate}><LocateFixed size={16} /> موقعي الحالي</button>
            {point && <button type="button" className="btn-ghost text-rose-600" onClick={() => set("location", null)}><X size={16} /> إزالة الموقع</button>}
          </div>
          {point && (
            <div className="mt-2">
              <div className="flex gap-2">
                <Chip selected={f.locationPrecision !== "exact"} onClick={() => set("locationPrecision", "approximate")}>موقع تقريبي</Chip>
                <Chip selected={f.locationPrecision === "exact"} onClick={() => set("locationPrecision", "exact")}>موقع دقيق</Chip>
              </div>
              <p className="mt-2 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <MapPin size={13} /> {f.locationPrecision === "exact" ? "يرى الجميع مكان العقار بالضبط." : "يرى الناس المنطقة فقط، لا المكان بالضبط."}
              </p>
            </div>
          )}
          {problem("location")}
        </div>
        <div>
          {input("contactPhone", "رقم للتواصل (اختياري)", { hint: "يظهر لكل من يفتح الإعلان", max: 16, tel: true })}
          {profile?.phone && f.contactPhone !== cleanPhone(profile.phone) && (
            <button type="button" className="btn-ghost mt-1" onClick={() => set("contactPhone", cleanPhone(profile.phone))}>استخدم رقم حسابي</button>
          )}
        </div>
      </>
    ),
    () => (
      <>
        <div>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">أضف حتى {LIMITS.maxImages} صورة. الصورة الأولى هي الغلاف.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {form.images.map((key, i) => (
              <div key={key} data-photo-index={i} className={`overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 ${order.over === i ? "ring-4 ring-brand-400" : ""}`}>
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
                  {thumb(key, i)}
                  <PhotoTools label={`الصورة ${i + 1}`} busy={editing === key} onEdit={() => void editAt(key)} handle={order.handle(i)} />
                  <button type="button" onClick={() => setImages((v) => v.filter((x) => x !== key))} aria-label={`حذف الصورة ${i + 1}`}
                    className="absolute left-1.5 top-1.5 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white">
                    <Trash2 size={15} />
                  </button>
                </div>
                {i === 0 ? <p className="py-2 text-center text-xs font-black text-action-700 dark:text-action-300">الغلاف</p> : (
                  <button type="button" onClick={() => setImages((v) => [key, ...v.filter((x) => x !== key)])}
                    className="flex w-full items-center justify-center gap-1 py-2 text-xs font-bold text-brand-700 dark:text-brand-300">
                    <Star size={13} /> اجعلها الغلاف
                  </button>
                )}
              </div>
            ))}
            {form.images.length < LIMITS.maxImages && (
              <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-300 p-3 text-sm font-bold text-brand-700 focus-within:ring-4 focus-within:ring-brand-100 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-900/20">
                <ImagePlus size={26} /> أضف صوراً
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => (addPhotos(e.target.files), (e.target.value = ""))} />
              </label>
            )}
          </div>
          {problem("images")}
        </div>
        <div>
          <p className="label">فيديو (اختياري)</p>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">حتى {LIMITS.videoMaxSeconds} ثانية و{LIMITS.videoMaxBytes / 1048576} ميغابايت.</p>
          {preparing !== null ? (
            <div className="card space-y-3 p-4 text-sm font-bold">
              <p>تجهيز الفيديو… {Math.round(preparing * 100)}%</p>
              <Bar value={preparing} />
              <button type="button" className="btn-ghost" onClick={dropVideo}>إلغاء</button>
            </div>
          ) : form.video ? (
            <div className="space-y-2">
              {preview && <video src={preview} controls playsInline preload="metadata" className="max-h-72 w-full rounded-2xl bg-black" />}
              <button type="button" className="btn-ghost text-rose-600" onClick={dropVideo}><Trash2 size={16} /> حذف الفيديو</button>
            </div>
          ) : (
            <label className="btn-secondary cursor-pointer focus-within:ring-4 focus-within:ring-brand-100">
              <Video size={17} /> اختر فيديو
              <input type="file" accept="video/*" className="sr-only" onChange={(e) => (void pickVideo(e.target.files?.[0]), (e.target.value = ""))} />
            </label>
          )}
          {problem("video")}
        </div>
      </>
    ),
    () => {
      const rows: [string, string, number][] = [
        ["نوع العقار", [PROPERTY_TYPES[f.propertyType as string], PURPOSES[f.purpose as string], RENT_PERIODS[f.rentPeriod as string]].filter(Boolean).join("، "), 0],
        ["المعلن", ADVERTISER_TYPES[f.advertiserType as string] ?? "", 0],
        ["العنوان", String(f.title ?? ""), 1],
        ["السعر", formatPrice(f.price as number), 1],
        ["المساحة", `${formatNumber(f.area as number)} م²`, 1],
        ["المكان", [f.city, f.district].filter(Boolean).join("، "), 2],
        ["رقم التواصل", String(f.contactPhone ?? "بدون رقم"), 2],
        ["الصور والفيديو", `${form.images.length} صورة${form.video ? " وفيديو" : ""}`, 3],
      ];
      return (
        <>
          <dl className="card px-4">
            {rows.map(([k, v, s]) => (
              <div key={k} className="flex items-center gap-3 border-b border-slate-100 py-3 text-sm last:border-0 dark:border-slate-800">
                <dt className="w-28 shrink-0 text-slate-500 dark:text-slate-400">{k}</dt>
                <dd dir="auto" className="min-w-0 flex-1 break-words text-right font-bold text-slate-900 dark:text-white">{v}</dd>
                <button type="button" onClick={() => go(s)} aria-label={`تعديل ${k}`} className="text-xs font-bold text-brand-700 dark:text-brand-300">تعديل</button>
              </div>
            ))}
          </dl>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {edit ? "قد يعود الإعلان إلى المراجعة بحسب ما غيّرته." : `نراجع الإعلان قبل نشره، ويبقى ظاهراً ${LIFETIME_DAYS} يوماً من النشر.`}
          </p>
        </>
      );
    },
  ];

  const last = step === FORM_STEPS;
  if (sent !== null)
    return (
      <div ref={top} className="mx-auto max-w-lg py-14 text-center">
        <CheckCircle2 size={60} className="mx-auto text-emerald-500" />
        <h1 className="mt-4 text-2xl font-black text-slate-950 dark:text-white">{edit && sent !== "pending" ? "حُفظت التعديلات" : "وصل إعلانك للمراجعة"}</h1>
        {sent === "pending" && <p className="mt-2 text-slate-600 dark:text-slate-300">سنرسل لك إشعاراً عند نشره أو إن احتاج تعديلاً.</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/real-estate/mine" className="btn-primary">إعلاناتي العقارية</Link>
          <Link href={propertyPath(form.listingId)} className="btn-secondary">عرض الإعلان</Link>
        </div>
      </div>
    );
  return (
    <div ref={top} className="mx-auto max-w-2xl scroll-mt-24">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-slate-500">{edit ? "تعديل العقار" : "أضف عقارك"}، الخطوة {step + 1} من {TITLES.length}</p>
          <h1 className="text-2xl font-black text-slate-950 dark:text-white">{TITLES[step]}</h1>
        </div>
        <Link href={edit ? "/real-estate/mine" : "/real-estate"} className="btn-ghost" onClick={(e) => {
          if (!edit || !dirty) return;
          e.preventDefault();
          void confirm({ title: "تجاهل التعديلات؟", message: "لن يُحفظ ما غيّرته في هذا الإعلان.", confirmLabel: "تجاهل التعديلات", tone: "danger" })
            .then((ok) => ok && router.push("/real-estate/mine"));
        }}>إغلاق</Link>
      </div>
      <Bar value={(step + 1) / TITLES.length} className="mb-6" />
      {restored && step === 0 && (
        <div className="card mb-5 flex flex-wrap items-center gap-2 p-3 text-sm font-bold">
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
          <p className="text-xs font-normal text-slate-500">لا تغلق الصفحة حتى ينتهي الإرسال</p>
        </div>
      )}
    </div>
  );
}

const Bar = ({ value, className }: { value: number; className?: string }) => (
  <div className={cn("h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800", className)}>
    <div className="h-full rounded-full bg-action-500 transition-all" style={{ width: `${Math.round(value * 100)}%` }} />
  </div>
);
