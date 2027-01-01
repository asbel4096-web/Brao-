"use client";

/**
 * F08 — new part request. Prefilled from the parts finder (?part=&brand=&model=&year=&engine=&vin=).
 * The id is made once per form, so a retried submit never creates a second request.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { validateImageFile } from "@/lib/dealer/storage";
import { FEATURED_CITIES } from "@/lib/libya-filters";
import { newRequestId, PART_CONDITIONS, PART_REQUEST_LIMITS } from "@/lib/part-requests/core";
import { createPartRequest, partRequestError, type RequestForm } from "@/lib/part-requests/client";

const field = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950";
const VIN_RE = /^[A-HJ-NPR-Z0-9]{11,17}$/;

export default function NewPartRequestPage() {
  const { user, profile } = useAuth() as any;
  const toast = useToast();
  const router = useRouter();
  const requestId = useMemo(() => newRequestId(), []);
  const [f, setF] = useState<RequestForm>({
    partName: "", brand: "", model: "", year: "", engine: "", vin: "", city: "", description: "", condition: "any",
  });
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setF((x) => ({
      ...x,
      partName: q.get("part") ?? x.partName,
      brand: q.get("brand") ?? x.brand,
      model: q.get("model") ?? x.model,
      year: q.get("year") ?? x.year,
      engine: q.get("engine") ?? x.engine,
      vin: (q.get("vin") ?? x.vin).toUpperCase(),
      city: x.city || (typeof profile?.city === "string" ? profile.city : ""),
    }));
  }, [profile?.city]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const set = (k: keyof RequestForm) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const v = await validateImageFile(file, { kind: "parts", maxMB: 10 });
    if (!v.ok) return toast.error(v.error || "صورة غير صالحة");
    setImage(file);
    setPreview(URL.createObjectURL(file));
  };

  const check = (): string | null => {
    if (f.partName.trim().length < 2) return "اكتب اسم القطعة";
    if (f.brand.trim().length < 2) return "اكتب الشركة المصنعة";
    if (f.city.trim().length < 2) return "اختر المدينة";
    if (f.year.trim()) {
      const y = Number(f.year);
      if (!Number.isInteger(y) || y < 1950 || y > 2035) return "سنة الصنع غير صالحة";
    }
    if (f.vin.trim() && !VIN_RE.test(f.vin.trim())) return "رقم الهيكل غير صالح";
    return null;
  };

  const submit = async () => {
    const e = check();
    setErr(e);
    if (e || !user) return;
    setBusy(true);
    try {
      const r = await createPartRequest(user.uid, requestId, { ...f, vin: f.vin.trim() }, image);
      if (r.duplicate) toast.info("لديك طلب مفتوح لنفس القطعة — فتحناه لك.");
      else toast.success("أُرسل طلبك إلى التجار المناسبين.");
      router.replace(`/part-requests/${r.id}`);
    } catch (x) {
      setErr(partRequestError(x));
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <section className="container max-w-2xl py-10 text-center" dir="rtl">
        <p className="text-sm text-slate-600 dark:text-slate-300">سجّل الدخول لطلب قطعة.</p>
        <Link href="/login?redirect=/part-requests/new" className="btn-primary mt-4 inline-flex h-11 items-center px-5 text-sm">
          تسجيل الدخول
        </Link>
      </section>
    );
  }

  return (
    <section className="container max-w-2xl py-6 sm:py-8" dir="rtl">
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">طلب قطعة جديد</h1>
      <p className="mt-1 text-sm text-slate-500">
        يصل طلبك إلى تجار القطع المناسبين، ويبقى مفتوحاً {PART_REQUEST_LIMITS.requestDays} يوماً.
      </p>

      <div className="mt-5 space-y-3">
        <label className="block text-sm font-bold">
          اسم القطعة *
          <input value={f.partName} onChange={set("partName")} maxLength={120} className={`${field} mt-1`} placeholder="مثال: فلتر زيت" />
        </label>

        <div>
          <span className="text-sm font-bold">صورة القطعة (اختياري)</span>
          {preview ? (
            <div className="relative mt-1 h-32 w-32">
              <img src={preview} alt="" className="h-32 w-32 rounded-2xl object-cover" />
              <button type="button" aria-label="إزالة الصورة" onClick={() => { setImage(null); setPreview(null); }}
                className="absolute -left-2 -top-2 rounded-full bg-slate-900 p-1 text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label className="mt-1 flex h-24 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 text-sm text-slate-500 dark:border-slate-700">
              <ImagePlus className="h-5 w-5" /> أضف صورة
              <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-bold">
            الشركة المصنعة *
            <input value={f.brand} onChange={set("brand")} maxLength={60} className={`${field} mt-1`} placeholder="تويوتا" />
          </label>
          <label className="block text-sm font-bold">
            الموديل
            <input value={f.model} onChange={set("model")} maxLength={80} className={`${field} mt-1`} placeholder="كامري" />
          </label>
          <label className="block text-sm font-bold">
            سنة الصنع
            <input value={f.year} onChange={set("year")} inputMode="numeric" maxLength={4} className={`${field} mt-1`} />
          </label>
          <label className="block text-sm font-bold">
            المحرك
            <input value={f.engine} onChange={set("engine")} maxLength={80} className={`${field} mt-1`} placeholder="2.5L" />
          </label>
        </div>

        <label className="block text-sm font-bold">
          رقم الهيكل VIN (اختياري)
          <input value={f.vin} onChange={(e) => setF((x) => ({ ...x, vin: e.target.value.toUpperCase() }))} maxLength={17} dir="ltr"
            className={`${field} mt-1 font-mono`} />
        </label>

        <label className="block text-sm font-bold">
          المدينة *
          <input value={f.city} onChange={set("city")} list="pr-cities" maxLength={60} className={`${field} mt-1`} />
          <datalist id="pr-cities">{FEATURED_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
        </label>

        <div>
          <span className="text-sm font-bold">حالة القطعة المطلوبة</span>
          <div className="mt-1 flex gap-2">
            {Object.entries(PART_CONDITIONS).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setF((x) => ({ ...x, condition: k }))}
                className={`rounded-full border px-4 py-2 text-sm font-bold ${f.condition === k ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 dark:border-slate-700"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="block text-sm font-bold">
          وصف إضافي
          <textarea value={f.description} onChange={set("description")} maxLength={1000} rows={3}
            className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
        </label>

        {err && <p className="text-sm font-bold text-rose-600">{err}</p>}
        <button type="button" onClick={submit} disabled={busy} className="btn-primary h-12 w-full text-sm">
          {busy ? "جارٍ الإرسال..." : "أرسل الطلب إلى التجار"}
        </button>
      </div>
    </section>
  );
}
