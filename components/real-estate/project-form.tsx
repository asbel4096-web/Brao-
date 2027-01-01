"use client";

/** Adds or edits a residential project, for companies with accepted documents. */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileX, ImagePlus, Loader2, Lock, Star, Trash2, X } from "lucide-react";
import { PhotoThumb } from "@/components/listing-images/photo-thumb";
import { PhotoTools, moved, usePhotoOrder } from "@/components/media/photo-order";
import { editFormPhoto, originalOf } from "@/lib/media/form-photo";
import { withinSize } from "@/lib/media/report";
import { REPEATED, withoutRepeats } from "@/lib/media/same-photo";
import { SmartImage } from "@/components/listing-images/smart-image";
import { ProvidersMap } from "@/components/service-providers/providers-map";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useWatch } from "@/hooks/real-estate/use-real-estate";
import { errorMessage, PropertyCallError, type SendProgress } from "@/lib/real-estate/client";
import { AMENITIES, LIMITS, parseLocation, projectPath, PROPERTY_TYPES, type Doc } from "@/lib/real-estate/core";
import { cleanPhone } from "@/lib/real-estate/form";
import { PROJECT_LIMITS, PROJECT_STAGES, projectErrorText, PROJECTS_PATH, setProjectField, validateProject, type PropertyProject } from "@/lib/real-estate/projects";
import { saveProject, watchProject } from "@/lib/real-estate/projects-client";
import { CitySelect, Field, Group, numberOf, Problem } from "./fields";
import { CURRENCY } from "./filters";
import { useIsCompany } from "./projects";
import { Chip, Loading, Message, Retry, SectionHead } from "./ui";

const TRIPOLI = { lat: 32.8872, lng: 13.1913 };
const NUMBERS = ["units", "priceFrom", "priceTo", "areaFrom", "areaTo"];
/** Stands for a photo that has no link yet. */
const PICKED = "https://picked.invalid/photo";

export function NewProject() {
  const { user } = useAuth();
  const { company, loading } = useIsCompany();
  const [id] = useState(() => crypto.randomUUID());
  return (
    <>
      <SectionHead title="مشروع سكني جديد" />
      {loading || !user ? <Loading />
        : company ? <Form uid={user.uid} id={id} />
        : <Message icon={Lock} text="إضافة المشاريع متاحة للشركات العقارية التي قُبلت مستندات نشاطها."
            action={<Link href="/real-estate/business?type=company" className="btn-primary">مستندات النشاط التجاري</Link>} />}
    </>
  );
}

export function EditProject({ id }: { id: string }) {
  const { user } = useAuth();
  const { value, loading, failed } = useWatch<PropertyProject>(`project:${id}`, (cb, err) => watchProject(id, cb, err));
  // As it was when the page opened: a change that arrives meanwhile must not replace what is being written.
  const [before, setBefore] = useState<PropertyProject | null>(null);
  useEffect(() => {
    if (value) setBefore((b) => b ?? value);
  }, [value]);
  const mine = before && before.ownerId === user?.uid && before.status !== "removed";
  return (
    <>
      <SectionHead title="تعديل المشروع" />
      {loading || (value && !before) ? <Loading />
        : failed ? <Message icon={FileX} text="تعذّر تحميل المشاريع. تحقّق من اتصالك." action={<Retry onClick={() => window.location.reload()} />} />
        : mine ? <Form uid={user!.uid} id={id} before={before} />
        : <Message icon={FileX} text="لا يمكنك تعديل هذا المشروع" action={<Link href={PROJECTS_PATH} className="btn-primary">المشاريع السكنية</Link>} />}
    </>
  );
}

function Form({ uid, id, before }: { uid: string; id: string; before?: PropertyProject }) {
  const router = useRouter();
  const toast = useToast();
  const [d, setD] = useState<Doc>(before?.fields ?? {});
  const [images, setImages] = useState<string[]>(before?.images ?? []);
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(NUMBERS.map((k) => [k, String(before?.fields[k] ?? "")])));
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<SendProgress | null>(null);
  const files = useRef<Record<string, File>>({});
  const uploaded = useRef<Record<string, string>>({});
  const problems = validateProject({ ...d, images: images.map((k) => (files.current[k] ? PICKED : k)) });

  const clear = (field: string) => setRefused(({ [field]: _, ...rest }) => rest);
  const set = (field: string, value: unknown) => {
    setD(setProjectField(d, field, value));
    clear(field);
  };
  const problem = (field: string) => {
    const code = refused[field] ?? (tried ? problems[field] : undefined);
    return code ? projectErrorText(field, code) : null;
  };
  const text = (field: string, label: string, max: number, o: { lines?: number; hint?: string; tel?: boolean } = {}) => {
    const props = {
      className: "input", maxLength: max, placeholder: o.hint, value: String(d[field] ?? ""), "aria-invalid": !!problem(field),
      onChange: (e: { target: { value: string } }) => set(field, o.tel ? cleanPhone(e.target.value) : e.target.value),
    };
    return (
      <Field label={label} problem={problem(field)}>
        {o.lines ? <textarea rows={o.lines} {...props} /> : <input {...props} {...(o.tel && { type: "tel", dir: "ltr" })} />}
      </Field>
    );
  };
  const box = (field: string, hint: string) => (
    <input className="input" inputMode="decimal" placeholder={hint} aria-label={hint} aria-invalid={!!problem(field)} value={typed[field]}
      onChange={(e) => (setTyped({ ...typed, [field]: e.target.value }), set(field, numberOf(e.target.value)))} />
  );
  const range = (label: string, a: string, b: string) => (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="grid grid-cols-2 gap-2">{box(a, "من")}{box(b, "إلى")}</div>
      <Problem text={problem(a) ?? problem(b)} />
    </fieldset>
  );
  const several = (field: "propertyTypes" | "amenities", options: Record<string, string>) => {
    const now = (d[field] as string[] | undefined) ?? [];
    return Object.entries(options).map(([o, label]) => (
      <Chip key={o} selected={now.includes(o)} onClick={() => set(field, Object.keys(options).filter((x) => (x === o) !== now.includes(x)))}>{label}</Chip>
    ));
  };
  const point = useMemo(() => parseLocation(d.location), [d.location]);
  const pins = useMemo(() => (point ? [{ id: "p", ...point, label: "موقع المشروع" }] : []), [point]);

  const [editing, setEditing] = useState("");
  const order = usePhotoOrder((from, to) => (setImages((v) => moved(v, from, to)), clear("images")));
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
  const addPhotos = async (list: FileList | null) => {
    const all = Array.from(list ?? []), photos = all.filter((f) => f.type.startsWith("image/")), room = PROJECT_LIMITS.maxImages - images.length;
    if (photos.length < all.length) toast.warning("اختر صوراً فقط");
    const { files: picked, refused } = await withinSize(photos, "property");
    if (refused) toast.warning(refused);
    const { files: good, repeated } = await withoutRepeats(images.flatMap((k) => (files.current[k] ? [originalOf(files.current[k])] : [])), picked);
    if (repeated) toast.warning(REPEATED);
    if (good.length > room) toast.warning(`أُضيفت أول الصور فقط. الحد ${PROJECT_LIMITS.maxImages} صورة.`);
    const keys = good.slice(0, room).map((file) => {
      const key = `local:${crypto.randomUUID()}`;
      files.current[key] = file;
      return key;
    });
    setImages((v) => [...v, ...keys]);
    clear("images");
  };
  const send = async () => {
    setTried(true);
    if (Object.keys(problems).length) return toast.warning("أكمل البيانات المطلوبة");
    setSending({ label: "إرسال المشروع", fraction: 0 });
    try {
      const status = await saveProject(uid, id, d, images, files.current, uploaded.current, setSending);
      toast.success(status === "pending" ? "أُرسل المشروع. نراجعه قبل أن يظهر للناس." : "حُفظت التعديلات");
      router.replace(projectPath(id));
    } catch (e) {
      if (e instanceof PropertyCallError) setRefused(e.fields);
      toast.error(errorMessage(e));
      setSending(null);
    }
  };
  // The month is saved once both halves are chosen. A stored year that has passed stays in the list.
  const now = new Date(), year = now.getFullYear();
  const [y, m] = String(d.deliveryMonth ?? "").split("-");
  const [half, setHalf] = useState<{ y?: string; m?: string }>({});
  const setMonth = (next: { y?: string; m?: string }) => {
    const both = { y: y || half.y || "", m: m || half.m || "", ...next };
    setHalf(both);
    set("deliveryMonth", both.y && both.m ? `${both.y}-${both.m}` : null);
  };
  const years = Array.from({ length: 11 }, (_, i) => String(year + i));
  if (y && !years.includes(y)) years.unshift(y);

  return (
    <form onSubmit={(e) => (e.preventDefault(), void send())}>
      <fieldset disabled={sending !== null} className="mx-auto max-w-2xl space-y-6">
        <legend className="sr-only">بيانات المشروع</legend>
        <p className="card p-4 text-sm leading-7 text-slate-700 dark:text-slate-200">نراجع المشروع قبل نشره. اكتب ما تستطيع شركتك إثباته فقط.</p>
        {text("name", "اسم المشروع", PROJECT_LIMITS.nameMax)}
        {text("description", "وصف المشروع", LIMITS.descriptionMax, { lines: 6, hint: "ما الذي يضمه المشروع، وما القريب منه، وكيف يكون الدفع" })}
        <Group label="مرحلة المشروع" problem={problem("stage")}>
          {Object.entries(PROJECT_STAGES).map(([s, label]) => <Chip key={s} selected={d.stage === s} onClick={() => (set("stage", s), s === "ready" && setHalf({}))}>{label}</Chip>)}
        </Group>
        {d.stage !== "ready" && (
          <fieldset>
            <legend className="label">موعد التسليم المتوقع (اختياري)</legend>
            <div className="grid grid-cols-2 gap-2">
              <select className="input" aria-label="الشهر" value={m || half.m || ""} onChange={(e) => setMonth({ m: e.target.value })}>
                <option value="">الشهر</option>
                {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((v) => <option key={v} value={v}>{Number(v)}</option>)}
              </select>
              <select className="input" aria-label="السنة" value={y || half.y || ""} onChange={(e) => setMonth({ y: e.target.value })}>
                <option value="">السنة</option>
                {years.map((v) => <option key={v}>{v}</option>)}
              </select>
            </div>
            <Problem text={problem("deliveryMonth")} />
          </fieldset>
        )}
        <Group label="أنواع الوحدات" problem={problem("propertyTypes")}>{several("propertyTypes", PROPERTY_TYPES)}</Group>
        <Field label="عدد الوحدات (اختياري)" problem={problem("units")}>{box("units", "")}</Field>
        {range(`السعر (${CURRENCY}) (اختياري)`, "priceFrom", "priceTo")}
        {range("المساحة (م²) (اختياري)", "areaFrom", "areaTo")}
        <Group label="المميزات">{several("amenities", AMENITIES)}</Group>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="المدينة" problem={problem("city")}><CitySelect value={String(d.city ?? "")} onChange={(v) => set("city", v)} /></Field>
          {text("district", "الحي أو المنطقة (اختياري)", LIMITS.districtMax)}
        </div>
        <div>
          <p className="label">الموقع على الخريطة (اختياري)</p>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">اضغط على مكان المشروع في الخريطة. يرى الجميع موقع المشروع بالضبط.</p>
          <ProvidersMap className="isolate h-72 w-full overflow-hidden rounded-3xl" center={point ?? TRIPOLI} points={pins}
            onPick={(p) => set("location", { lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 })} />
          {point && <button type="button" className="btn-ghost mt-2 text-rose-600" onClick={() => set("location", null)}><X size={16} /> إزالة الموقع</button>}
          <Problem text={problem("location")} />
        </div>
        {text("contactPhone", "رقم للتواصل (اختياري)", 16, { tel: true, hint: "يظهر لكل من يفتح المشروع" })}
        <div>
          <p className="label">صور المشروع</p>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">أضف حتى {PROJECT_LIMITS.maxImages} صورة. الصورة الأولى هي الغلاف.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map((key, i) => (
              <div key={key} data-photo-index={i} className={`overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 ${order.over === i ? "ring-4 ring-brand-400" : ""}`}>
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
                  {files.current[key] ? <PhotoThumb file={files.current[key]} alt={`الصورة ${i + 1}`} boxRatio={4 / 3} />
                    : <SmartImage src={key} alt={`الصورة ${i + 1}`} boxRatio={4 / 3} sizes="200px" />}
                  <PhotoTools label={`الصورة ${i + 1}`} busy={editing === key} onEdit={() => void editAt(key)} handle={order.handle(i)} />
                  <button type="button" aria-label={`حذف الصورة ${i + 1}`} onClick={() => (setImages((v) => v.filter((x) => x !== key)), clear("images"))}
                    className="absolute left-1.5 top-1.5 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white"><Trash2 size={15} /></button>
                </div>
                {i === 0 ? <p className="py-2 text-center text-xs font-black text-action-700 dark:text-action-300">الغلاف</p> : (
                  <button type="button" onClick={() => setImages((v) => [key, ...v.filter((x) => x !== key)])}
                    className="flex w-full items-center justify-center gap-1 py-2 text-xs font-bold text-brand-700 dark:text-brand-300"><Star size={13} /> اجعلها الغلاف</button>
                )}
              </div>
            ))}
            {images.length < PROJECT_LIMITS.maxImages && (
              <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-300 p-3 text-sm font-bold text-brand-700 focus-within:ring-4 focus-within:ring-brand-100 dark:text-brand-300">
                <ImagePlus size={26} /> أضف صوراً
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => (addPhotos(e.target.files), (e.target.value = ""))} />
              </label>
            )}
          </div>
          <Problem text={problem("images")} />
        </div>
        <button type="submit" className="btn-action w-full">{sending ? <Loader2 size={18} className="animate-spin" /> : before ? "حفظ التعديلات" : "إرسال للمراجعة"}</button>
        {sending && <p role="status" className="text-center text-sm font-bold text-slate-600 dark:text-slate-300">{sending.label}. لا تغلق الصفحة حتى ينتهي الإرسال.</p>}
      </fieldset>
    </form>
  );
}
