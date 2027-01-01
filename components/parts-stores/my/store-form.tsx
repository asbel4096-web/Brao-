"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2, Loader2 } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { CallError, errorMessage } from "@/lib/electronics/client";
import { CITIES, validateStore } from "@/lib/electronics/core";
import { isLocalFile, parsePhone } from "@/lib/electronics/form";
import { editPhoto } from "@/lib/media/edit-photo";
import { CAR_MODELS } from "@/lib/parts-stores/carModels";
import { COUNTRY, PAPERS_MAX, SHOP_BRANDS_MAX, type PartsShop } from "@/lib/parts-stores/core";
import type { PartsReview } from "@/lib/parts-stores/desk";
import { brandName, latinDigits } from "@/lib/parts-stores/fit";
import { saveShop } from "@/lib/parts-stores/my-client";
import { Message } from "@/components/electronics/ui";
import { DESK, MyShop, PickImages, Picture, Problem, Tag, TextField, Thumb, useFormState } from "./shared";

export const ShopFormPage = () => (
  <MyShop title="بيانات المحل">
    {(uid, s, r) => s?.status === "suspended" ? <Message icon={FileCheck2} text="أوقفت الإدارة هذا المحل. راسل الدعم للاعتراض." /> : <Form key={uid} uid={uid} now={s} review={r} />}
  </MyShop>
);

const TEXTS = ["name", "phone", "whatsapp", "address", "hours", "about"] as const;
type Field = (typeof TEXTS)[number];

function Form({ uid, now, review: latest }: { uid: string; now: PartsShop | null; review: PartsReview | null }) {
  const router = useRouter();
  const toast = useToast();
  // The shop when the page opened: a change that arrives meanwhile must not change the form.
  const [{ shop, review }] = useState({ shop: now, review: latest });
  // The name and pictures that wait for a reviewer: saving the shown ones would withdraw them.
  const waiting = review?.waiting ?? null;
  const [d, setD] = useState<Record<Field, string>>(() => ({
    ...(Object.fromEntries(TEXTS.map((k) => [k, shop?.[k] ?? ""])) as Record<Field, string>), ...(waiting && { name: waiting.name }),
  }));
  const [city, setCity] = useState(shop?.city ?? "");
  const [pictures, setPictures] = useState<Record<"logo" | "cover", string | null>>({ logo: (waiting ?? shop)?.logo ?? null, cover: (waiting ?? shop)?.cover ?? null });
  const [brands, setBrands] = useState(shop?.brands ?? []);
  // A shown shop was approved with its papers; it is not asked for them again.
  const needsPapers = shop?.status !== "approved";
  const [papers, setPapers] = useState<string[]>(needsPapers ? review?.documents ?? [] : []);
  const form = useFormState();
  const { files } = form;

  const data = { ...Object.fromEntries(TEXTS.map((k) => [k, d[k].trim() || null])), city: city || null, brands, countryCode: shop?.countryCode ?? COUNTRY, ...pictures };
  const problems = validateStore({ ...data, bio: d.about.trim() || null, logo: null, cover: null });
  if (problems.bio) problems.about = problems.bio;
  delete problems.bio;
  if (!d.phone.trim()) problems.phone = "required";
  if (needsPapers && !papers.length) problems.documents = "required";

  const code = (k: string) => form.codeOf(problems, k);
  const field = (k: Field, label: string, more: { hint?: string; max: number; lines?: number; mode?: "tel" }) => (
    <TextField field={k} label={label} value={d[k]} code={code(k)} {...more} onChange={(v) => (setD({ ...d, [k]: more.mode ? parsePhone(latinDigits(v)) : v }), form.touched(k))} />
  );
  const setPicture = (k: "logo" | "cover", v: string | null) => (setPictures((all) => ({ ...all, [k]: v })), form.touched(k));
  const pick = async (k: "logo" | "cover", list: FileList | null) => {
    const picked = list?.[0];
    if (!picked) return;
    if (!picked.type.startsWith("image/")) return toast.warning("اختر صوراً فقط");
    const file = await editPhoto(picked, k);
    if (file) setPicture(k, form.keep([file], 1)[0]);
  };
  const pictureButtons = (k: "logo" | "cover", add: string) => (
    <div className="flex flex-wrap gap-2">
      <PickImages label={pictures[k] ? "تغيير الصورة" : add} onPick={(f) => void pick(k, f)} />
      {pictures[k] && <button type="button" className="btn-ghost text-rose-700 dark:text-rose-300" onClick={() => setPicture(k, null)}>إزالة</button>}
    </div>
  );
  const save = async () => {
    form.tried();
    if (Object.keys(problems).length) return toast.warning("أكمل البيانات المطلوبة");
    form.setBusy(true);
    try {
      const r = await saveShop(uid, data, papers, shop?.revision ?? null, files, form.uploaded);
      form.setDirty(false);
      toast.success(r.waiting ? "حُفظ التعديل. يظهر الاسم أو الصور الجديدة بعد موافقتنا." : r.status === "pending" ? "حُفظ محلك، ونراجعه قبل أن يظهر للزبائن" : "حُفظت بيانات المحل");
      router.push(DESK);
    } catch (e) {
      if (e instanceof CallError) form.setRefused(e.fields);
      toast.error(errorMessage(e));
      form.setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => (e.preventDefault(), void save())}>
      <fieldset disabled={form.busy} className="space-y-5">
        <legend className="sr-only">بيانات المحل</legend>
        <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">
          {needsPapers ? "تظهر هذه البيانات لكل من يفتح محلك، إلا الأوراق."
            : "الاسم والشعار والغلاف الجديدة تظهر بعد موافقتنا، وتبقى السابقة ظاهرة حتى ذلك الوقت. بقية البيانات تتغيّر فوراً."}
        </p>
        <div className="space-y-3">
          <div className="relative h-36 overflow-hidden rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-800 to-ink sm:h-48">{pictures.cover && <Picture at={pictures.cover} files={files} alt="غلاف المحل" ratio={3} />}</div>
          {pictureButtons("cover", "أضف صورة غلاف")}
          <Problem field="cover" code={code("cover")} />
        </div>
        <div className="flex items-center gap-4">
          <div className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 text-2xl font-black text-brand-700">
            {pictures.logo ? <Picture at={pictures.logo} files={files} alt="شعار المحل" /> : [...d.name.trim()][0] ?? "م"}
          </div>
          <div>{pictureButtons("logo", "أضف شعاراً")}<Problem field="logo" code={code("logo")} /></div>
        </div>
        {field("name", "اسم المحل", { max: 60 })}
        <label className="block">
          <span className="label">المدينة</span>
          <select className="input" value={city} aria-invalid={!!code("city")} onChange={(e) => (setCity(e.target.value), form.touched("city"))}>
            <option value="">اختر المدينة</option>
            {city && !CITIES.includes(city) && <option>{city}</option>}
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <Problem field="city" code={code("city")} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("phone", "رقم الاتصال", { max: 16, mode: "tel" })}
          {field("whatsapp", "رقم واتساب (اختياري)", { max: 16, mode: "tel" })}
        </div>
        {field("address", "العنوان (اختياري)", { hint: "الشارع وأقرب معلم", max: 160 })}
        {field("hours", "أوقات العمل (اختياري)", { hint: "السبت إلى الخميس من 9 إلى 6", max: 120 })}
        {field("about", "نبذة (اختياري)", { hint: "ماذا تبيع وما الذي يميّز محلك", max: 500, lines: 3 })}
        <div>
          <label className="block">
            <span className="label">الماركات التي تبيع قطعها (اختياري)</span>
            {brands.length < SHOP_BRANDS_MAX && (
              <select className="input" value="" onChange={(e) => (setBrands([...brands, e.target.value]), form.touched("brands"))}>
                <option value="">أضف ماركة</option>
                {Object.entries(CAR_MODELS).filter(([id]) => !brands.includes(id)).map(([id, b]) => <option key={id} value={id}>{b.names[0]}</option>)}
              </select>
            )}
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {brands.map((b) => <Tag key={b} label={`إزالة ${brandName(b)}`} onRemove={() => (setBrands(brands.filter((x) => x !== b)), form.touched("brands"))}>{brandName(b)}</Tag>)}
          </div>
          <Problem field="brands" code={code("brands")} />
        </div>
        {needsPapers && (
          <div>
            <p className="label">أوراق المحل</p>
            <p className="mb-3 text-xs leading-6 text-slate-600 dark:text-slate-300">صورة السجل التجاري أو الرخصة أو لافتة المحل، حتى {PAPERS_MAX} صور. يراها فريق المراجعة فقط.</p>
            <div className="flex flex-wrap items-center gap-3">
              {papers.map((p) => (
                <Thumb key={p} label="إزالة الورقة" onRemove={() => (setPapers(papers.filter((x) => x !== p)), form.touched("documents"))}>
                  {isLocalFile(p) ? <Picture at={p} files={files} alt="ورقة" />
                    : <span className="grid h-full place-items-center text-brand-700 dark:text-brand-300"><FileCheck2 size={28} role="img" aria-label="ورقة محفوظة" /></span>}
                </Thumb>
              ))}
              {papers.length < PAPERS_MAX && <PickImages multiple label="أضف أوراقاً" onPick={(f) => (setPapers([...papers, ...form.take(f, PAPERS_MAX - papers.length)]), form.touched("documents"))} />}
            </div>
            <Problem field="documents" code={code("documents")} />
          </div>
        )}
        <button type="submit" className="btn-primary w-full">{form.busy ? <><Loader2 className="animate-spin" size={18} /> جارٍ الحفظ…</> : needsPapers ? "إرسال للمراجعة" : "حفظ التعديلات"}</button>
      </fieldset>
    </form>
  );
}
