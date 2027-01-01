"use client";

import { UploadProgress } from "@/components/media/upload-progress";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  deleteField, doc, getDoc, serverTimestamp, updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { loadOwnContact } from "@/lib/contact";
import {
  EditPhotos, commitPhotos, photosFromUrls, type EditPhoto,
} from "@/components/listing-images/edit-photos";
import { isPermissionDenied } from "@/lib/moderation/content";
import { useAuth } from "@/contexts/AuthContext";
import { useBannedWordsCheck } from "@/hooks/admin/use-banned-words-check";
import {
  libyaCities, listingCategories, fuelTypes, transmissionTypes, resolveCategoryName,
} from "@/lib/categories";
import { editClearsSubcategory, editedSpecs, isPlatesCategory } from "@/lib/listing-payload";

export default function EditListingPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  // فحص الكلمات المحظورة (نفس الـlist المُستخدمة في الإضافة)
  const { check: checkBannedWords } = useBannedWordsCheck();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState<any>(null);
  /** لوحات الأرقام تتطلب وثيقة ملكية: لا يُنقل إليها إعلان قائم (مطابق للتطبيق). */
  const [wasPlates, setWasPlates] = useState(false);
  /** القسم المخزّن عند التحميل: تغييره يحذف subcategory (slug القسم القديم). */
  const [origCategory, setOrigCategory] = useState("");
  /** إعلان محذوف/موقوف من «إدارة المحتوى» — لا يُعدَّل (القواعد ترفض تغيير حالته). */
  const [moderated, setModerated] = useState(false);
  const [photos, setPhotos] = useState<EditPhoto[]>([]);
  /** روابط الصور عند التحميل: لا نكتب images إلا إذا تغيّرت. */
  const [origImages, setOrigImages] = useState<string[]>([]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?redirect=/my-listings");
      return;
    }
    const load = async () => {
      try {
        const snap = await getDoc(doc(db, "listings", params.id));
        if (!snap.exists()) {
          setError("الإعلان غير موجود.");
          setLoading(false);
          return;
        }
        const data = { id: snap.id, ...(snap.data() as any) };
        if (data.ownerId !== user.uid) {
          setError("ليس لديك صلاحية تعديل هذا الإعلان.");
          setLoading(false);
          return;
        }
        if (data.moderation?.state === "removed" || data.moderation?.state === "paused") {
          setModerated(true);
          setError(
            data.moderation.state === "removed"
              ? "حذفت الإدارة هذا الإعلان، ولا يمكن تعديله الآن."
              : "أوقفت الإدارة هذا الإعلان مؤقتاً، ولا يمكن تعديله حتى تستأنفه."
          );
          setLoading(false);
          return;
        }
        // A number that could not be read stops here: an empty field would be saved over it.
        const numbers = await loadOwnContact("listing", snap.id, data).catch(() => null);
        if (!numbers) {
          setError("تعذّر تحميل رقم التواصل. تحقّق من اتصالك ثم أعد فتح الصفحة.");
          setLoading(false);
          return;
        }
        setWasPlates(isPlatesCategory(resolveCategoryName(String(data?.category ?? ""))));
        setOrigCategory(String(data?.category ?? ""));
        const loaded = photosFromUrls(data.images);
        setPhotos(loaded);
        setOrigImages(loaded.map((p) => p.url!));
        setForm({ ...data, ...numbers });
        setLoading(false);
      } catch (err: any) {
        setError(err?.message || "تعذّر تحميل الإعلان.");
        setLoading(false);
      }
    };
    load();
  }, [params.id, user, authLoading, router]);

  const set = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form) return;
    setError(""); setMessage("");

    // فحص الكلمات المحظورة قبل المتابعة
    const title = form.title?.trim() || "";
    const description = form.description?.trim() || "";
    const titleHit = checkBannedWords(title);
    if (titleHit && titleHit.severity === "block") {
      setError(`عنوان الإعلان يحوي كلمة غير مسموحة: "${titleHit.matchedWord}".`);
      return;
    }
    const descHit = checkBannedWords(description);
    if (descHit && descHit.severity === "block") {
      setError(`وصف الإعلان يحوي كلمة غير مسموحة: "${descHit.matchedWord}".`);
      return;
    }

    setSaving(true);
    try {
      // الجديد والمعدَّل يُرفع أولاً؛ الترتيب = ترتيب الشاشة والأولى هي الرئيسية.
      const images = await commitPhotos(user.uid, photos, setPhotos, (done, total) => setSent({ done, total }), form.category);
      const imagesChanged = JSON.stringify(images) !== JSON.stringify(origImages);

      await updateDoc(doc(db, "listings", params.id), {
        ...(imagesChanged ? { images } : {}),
        title: form.title?.trim() || "",
        category: form.category || "",
        // تغيير القسم: الفئة الفرعية القديمة لا تخص القسم الجديد → تُحذف (مطابق للتطبيق).
        ...(editClearsSubcategory(origCategory, form.category || "")
          ? { subcategory: deleteField() }
          : {}),
        brand: form.brand?.trim() || "",
        model: form.model?.trim() || "",
        color: form.color?.trim() || "",
        cylinders: form.cylinders ? Number(form.cylinders) || null : null,
        vin: form.vin?.trim() || "",
        engine: form.engine?.trim() || "",
        price: Number(form.price) || 0,
        city: form.city || "",
        address: form.address?.trim() || "",
        mapLink: form.mapLink?.trim() || "",
        description: form.description?.trim() || "",
        phone: form.phone?.trim() || "",
        whatsapp: form.whatsapp?.trim() || "",
        sellerName: form.sellerName?.trim() || "",
        year: form.year ? Number(form.year) : null,
        mileage: form.mileage ? Number(form.mileage) : null,
        ...editedSpecs(form),
        // إعادة المراجعة بعد أي تعديل
        status: "pending",
        rejectionReason: "",
        updatedAt: serverTimestamp(),
      });
      setMessage("تم حفظ التعديلات. سيتم إعادة مراجعة الإعلان.");
      setTimeout(() => router.push("/my-listings"), 1200);
    } catch (err: any) {
      setError(
        isPermissionDenied(err)
          ? "تعذّر الحفظ: ربما حذفت الإدارة هذا الإعلان أو أوقفته. راجع «إعلاناتي» لمعرفة السبب."
          : err?.message || "تعذّر حفظ التعديلات."
      );
    } finally {
      setSaving(false);
      setSent(null);
    }
  };

  if (authLoading || loading) {
    return (
      <section className="container py-10">
        <div className="card mx-auto max-w-md p-8 text-center text-slate-500">
          جارٍ التحميل...
        </div>
      </section>
    );
  }

  if (error && !form) {
    return (
      <section className="container py-10">
        <div className="card mx-auto max-w-md p-8 text-center">
          <p className="text-rose-700 font-bold">{error}</p>
          {moderated && (
            <Link href={`/moderation/listing/${params.id}`} className="btn-primary mt-4 inline-flex">
              تفاصيل قرار الإدارة
            </Link>
          )}
          <button onClick={() => router.push("/my-listings")} className={`btn-secondary mt-4 ${moderated ? "ms-2" : ""}`}>
            العودة
          </button>
        </div>
      </section>
    );
  }

  if (!form) return null;

  const featuresStr = Array.isArray(form.features)
    ? form.features.join("، ")
    : (form._featuresStr || "");
  const defectsStr = Array.isArray(form.defects)
    ? form.defects.join("، ")
    : (form._defectsStr || "");

  return (
    <section className="container py-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6">
          <h1 className="section-title">تعديل الإعلان</h1>
          <p className="section-subtitle">
            بعد التعديل سيُعاد إرسال الإعلان للمراجعة قبل النشر.
          </p>
        </div>

        {error && (
          <div className="card mb-4 border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700">
            {error}
          </div>
        )}
        {message && (
          <div className="card mb-4 border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-700">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="card p-5 sm:p-6 space-y-4">
          <EditPhotos
            photos={photos}
            onChange={setPhotos}
            minPhotos={Math.min(3, origImages.length)}
            disabled={saving}
            category={form.category || ""}
          />
          {sent && <UploadProgress done={sent.done} total={sent.total} />}
          <div>
            <label className="label">عنوان الإعلان</label>
            <input className="input" value={form.title || ""} onChange={(e) => set("title", e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">القسم</label>
              <select className="input" value={form.category || ""} onChange={(e) => set("category", e.target.value)}>
                {listingCategories
                  .filter((c) => wasPlates || !isPlatesCategory(c))
                  .map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label">السعر (د.ل)</label>
              <input className="input" type="number" value={form.price || ""} onChange={(e) => set("price", e.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">الماركة</label>
              <input className="input" value={form.brand || ""} onChange={(e) => set("brand", e.target.value)} />
            </div>
            <div>
              <label className="label">الموديل</label>
              <input className="input" value={form.model || ""} onChange={(e) => set("model", e.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">السنة</label>
              <input className="input" type="number" value={form.year || ""} onChange={(e) => set("year", e.target.value)} />
            </div>
            <div>
              <label className="label">العداد</label>
              <input className="input" type="number" value={form.mileage || ""} onChange={(e) => set("mileage", e.target.value)} />
            </div>
            <div>
              <label className="label">اللون</label>
              <input className="input" value={form.color || ""} onChange={(e) => set("color", e.target.value)} />
            </div>
            <div>
              <label className="label">عدد الأسطوانات</label>
              <input className="input" type="number" value={form.cylinders || ""} onChange={(e) => set("cylinders", e.target.value)} />
            </div>
            <div>
              <label className="label">رقم الهيكل (VIN)</label>
              <input className="input" value={form.vin || ""} onChange={(e) => set("vin", e.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">الوقود</label>
              <select className="input" value={form.fuel || ""} onChange={(e) => set("fuel", e.target.value)}>
                {!form.fuel && <option value="">غير محدد</option>}
                {fuelTypes.map((f) => <option key={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label className="label">ناقل الحركة</label>
              <select className="input" value={form.transmission || ""} onChange={(e) => set("transmission", e.target.value)}>
                {!form.transmission && <option value="">غير محدد</option>}
                {transmissionTypes.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">المدينة</label>
              <select className="input" value={form.city || ""} onChange={(e) => set("city", e.target.value)}>
                {libyaCities.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label">العنوان المختصر</label>
              <input className="input" value={form.address || ""} onChange={(e) => set("address", e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label">رابط الموقع</label>
            <input className="input" dir="ltr" value={form.mapLink || ""} onChange={(e) => set("mapLink", e.target.value)} />
          </div>
          <div>
            <label className="label">الوصف</label>
            <textarea className="input min-h-[140px]" value={form.description || ""} onChange={(e) => set("description", e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">المميزات (افصلها بفاصلة)</label>
              <textarea
                className="input min-h-[80px]"
                value={featuresStr}
                onChange={(e) => {
                  set("_featuresStr", e.target.value);
                  set("features", e.target.value.split(/[,\n،]/).map((s) => s.trim()).filter(Boolean));
                }}
              />
            </div>
            <div>
              <label className="label">العيوب (افصلها بفاصلة)</label>
              <textarea
                className="input min-h-[80px]"
                value={defectsStr}
                onChange={(e) => {
                  set("_defectsStr", e.target.value);
                  set("defects", e.target.value.split(/[,\n،]/).map((s) => s.trim()).filter(Boolean));
                }}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">اسم المعلن</label>
              <input className="input" value={form.sellerName || ""} onChange={(e) => set("sellerName", e.target.value)} />
            </div>
            <div>
              <label className="label">الهاتف</label>
              <input className="input" dir="ltr" value={form.phone || ""} onChange={(e) => set("phone", e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-3">
            <button type="button" className="btn-secondary" onClick={() => router.push("/my-listings")}>إلغاء</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "جارٍ الحفظ..." : "حفظ التعديلات"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
