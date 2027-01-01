"use client";

/**
 * F09 — a service account edits its directory card. Saved by the server (saveServiceProfile);
 * the business phone/WhatsApp/location entered here are published in the directory on purpose.
 */
import { Photo } from "@/components/listing-images/photo";
import { editPhoto } from "@/lib/media/edit-photo";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { libyaCities } from "@/lib/categories";
import { DAY_LABELS, PROVIDER_ACCOUNT_TYPES, SERVICE_CATEGORIES, SERVICE_DAYS, SERVICE_LIMITS, type DayHours, type ServiceItem, type ServiceProvider } from "@/lib/service-providers/core";
import { saveServiceProfile, serviceError, uploadServicePhoto, watchProvider } from "@/lib/service-providers/client";
import { ProvidersMap } from "@/components/service-providers/providers-map";

const input = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950";

export default function EditServiceProfilePage() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const [card, setCard] = useState<ServiceProvider | null | undefined>(undefined);
  useEffect(() => (user ? watchProvider(user.uid, (p) => setCard((c) => (c === undefined ? p : c)), () => setCard(null)) : undefined), [user]);

  if (loading || (user && card === undefined)) return <div className="container max-w-3xl py-8"><div className="skeleton h-48 w-full rounded-3xl" /></div>;
  if (!user) {
    return <p className="container py-10 text-center text-sm" dir="rtl"><Link className="font-bold text-blue-600" href="/login?redirect=/service-providers/edit">سجّل الدخول</Link> لتعديل ملفك.</p>;
  }
  if (!PROVIDER_ACCOUNT_TYPES.includes(profile?.accountType)) {
    return <p className="container py-10 text-center text-sm text-slate-600" dir="rtl">الدليل متاح لحسابات «مقدم خدمة». غيّر نوع حسابك من تعديل الملف الشخصي أولاً.</p>;
  }
  return <Editor uid={user.uid} initial={card ?? null} defaultCity={profile?.city ?? ""} onSaved={() => router.push(`/service-providers/${user.uid}`)} />;
}

function Editor({ uid, initial, defaultCity, onSaved }: { uid: string; initial: ServiceProvider | null; defaultCity: string; onSaved: () => void }) {
  const toast = useToast();
  const [cats, setCats] = useState<string[]>(initial?.categories ?? []);
  const [about, setAbout] = useState(initial?.about ?? "");
  const [city, setCity] = useState(initial?.city || defaultCity);
  const [address, setAddress] = useState(initial?.address ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [whatsapp, setWhatsapp] = useState(initial?.whatsapp ?? "");
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(initial?.lat != null && initial?.lng != null ? { lat: initial.lat, lng: initial.lng } : null);
  const [hours, setHours] = useState<Record<string, DayHours>>(initial?.hours ?? {});
  const [services, setServices] = useState<ServiceItem[]>(initial?.services ?? []);
  const [svcName, setSvcName] = useState("");
  const [svcPrice, setSvcPrice] = useState("");
  const [photos, setPhotos] = useState<string[]>(initial?.photos ?? []);
  const [logo, setLogo] = useState<string | null>(initial?.ownLogo ?? null);
  const [listed, setListed] = useState(initial?.listed ?? true);
  const [busy, setBusy] = useState(false);

  const upload = async (picked: File | undefined, kind: "logo" | "service", done: (url: string) => void) => {
    const f = picked && (await editPhoto(picked, kind));
    if (!f) return;
    setBusy(true);
    try {
      done(await uploadServicePhoto(uid, f));
    } catch {
      toast.error("تعذّر رفع الصورة");
    } finally {
      setBusy(false);
    }
  };

  const setDay = (d: string, mode: string) =>
    setHours((h) => {
      const n = { ...h };
      if (mode === "none") delete n[d];
      else if (mode === "closed") n[d] = { closed: true };
      else n[d] = { open: "08:00", close: "17:00" };
      return n;
    });
  const setTime = (d: string, k: "open" | "close", v: string) =>
    setHours((h) => ({ ...h, [d]: { ...(h[d] as { open: string; close: string }), [k]: v } }));

  const save = async () => {
    if (!cats.length) return toast.error("اختر نوع خدمة واحداً على الأقل");
    if (!city) return toast.error("اختر المدينة");
    if (!phone.trim() && !whatsapp.trim()) return toast.error("أضف رقم هاتف أو واتساب");
    setBusy(true);
    try {
      const r = await saveServiceProfile({
        categories: cats, about: about.trim(), city, address: address.trim(), phone: phone.trim(), whatsapp: whatsapp.trim(),
        ...(loc ? { location: loc } : {}), hours,
        services: services.map((s) => (s.price == null ? { name: s.name } : s)),
        photos, ...(logo ? { logo } : {}), listed,
      });
      toast.success(r.visible ? "حُفظ ملفك وهو ظاهر في الدليل." : "حُفظ ملفك (مخفي عن الدليل).");
      onSaved();
    } catch (e) {
      toast.error(serviceError(e));
    } finally {
      setBusy(false);
    }
  };

  const box = "rounded-3xl border border-slate-200 p-4 dark:border-slate-800";
  return (
    <section className="container max-w-3xl space-y-4 py-6 sm:py-8" dir="rtl">
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">ملفي في الدليل</h1>

      <div className={box}>
        <h2 className="font-black">أنواع الخدمة (حتى {SERVICE_LIMITS.maxCategories})</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.entries(SERVICE_CATEGORIES).map(([k, label]) => {
            const on = cats.includes(k);
            return (
              <button key={k} type="button" aria-pressed={on}
                onClick={() => setCats((c) => (on ? c.filter((x) => x !== k) : c.length < SERVICE_LIMITS.maxCategories ? [...c, k] : c))}
                className={`rounded-full border px-3 py-1.5 text-sm font-bold ${on ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 dark:border-slate-700"}`}>
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={`${box} space-y-3`}>
        <label className="flex items-center gap-3">
          {logo ? <Photo src={logo} size={64} alt="" className="h-16 w-16 rounded-2xl object-cover" /> : <span className="grid h-16 w-16 place-items-center rounded-2xl border border-slate-200 dark:border-slate-700"><ImagePlus className="h-5 w-5" /></span>}
          <span className="text-sm text-slate-600">الشعار (اختياري — وإلا تُستخدم صورة حسابك)</span>
          <input type="file" accept="image/*" className="hidden" onChange={(e) => (void upload(e.target.files?.[0], "logo", setLogo), (e.target.value = ""))} />
        </label>
        <textarea value={about} onChange={(e) => setAbout(e.target.value)} maxLength={SERVICE_LIMITS.aboutMax} rows={4} placeholder="نبذة عن الورشة أو الخدمة"
          className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
        <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="المدينة" className={input}>
          <option value="">المدينة *</option>
          {libyaCities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} placeholder="العنوان (اختياري)" className={input} />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="رقم الهاتف للتواصل" className={input} />
        <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" placeholder="رقم واتساب" className={input} />
        <p className="text-xs text-slate-500">هذه الأرقام تُنشر في الدليل ليتواصل معك العملاء.</p>
      </div>

      <div className={box}>
        <div className="flex items-center justify-between">
          <h2 className="font-black">الموقع على الخريطة</h2>
          {loc && <button type="button" onClick={() => setLoc(null)} className="text-xs font-bold text-rose-600">إزالة الموقع</button>}
        </div>
        <p className="mt-1 text-xs text-slate-500">{loc ? "تم تحديد الموقع — اضغط على الخريطة لتغييره." : "اضغط على الخريطة لتحديد موقع الورشة."}</p>
        <div className="mt-2">
          <ProvidersMap className="h-64 w-full overflow-hidden rounded-2xl" center={loc} points={loc ? [{ id: uid, lat: loc.lat, lng: loc.lng, label: "" }] : []} onPick={setLoc} />
        </div>
      </div>

      <div className={box}>
        <h2 className="font-black">ساعات العمل</h2>
        <ul className="mt-2 space-y-2">
          {SERVICE_DAYS.map((d) => {
            const h = hours[d] as any;
            const mode = !h ? "none" : h.closed ? "closed" : "open";
            return (
              <li key={d} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="w-20 font-bold">{DAY_LABELS[d]}</span>
                <select value={mode} onChange={(e) => setDay(d, e.target.value)} className="h-9 rounded-lg border border-slate-200 px-2 dark:border-slate-700 dark:bg-slate-950">
                  <option value="none">غير محدد</option>
                  <option value="open">مفتوح</option>
                  <option value="closed">مغلق</option>
                </select>
                {mode === "open" && (
                  <>
                    <input type="time" value={h.open} onChange={(e) => setTime(d, "open", e.target.value)} className="h-9 rounded-lg border border-slate-200 px-2 dark:border-slate-700 dark:bg-slate-950" />
                    <span>–</span>
                    <input type="time" value={h.close} onChange={(e) => setTime(d, "close", e.target.value)} className="h-9 rounded-lg border border-slate-200 px-2 dark:border-slate-700 dark:bg-slate-950" />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className={box}>
        <h2 className="font-black">الخدمات والأسعار</h2>
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {services.map((s, i) => (
            <li key={i} className="flex items-center justify-between py-2 text-sm">
              <span>{s.name}</span>
              <span className="flex items-center gap-2">
                {s.price == null ? "عند الطلب" : s.price}
                <button type="button" aria-label="حذف" onClick={() => setServices((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 text-rose-600" /></button>
              </span>
            </li>
          ))}
        </ul>
        {services.length < SERVICE_LIMITS.maxServices && (
          <div className="mt-2 flex gap-2">
            <input value={svcName} onChange={(e) => setSvcName(e.target.value)} maxLength={60} placeholder="اسم الخدمة" className={input} />
            <input value={svcPrice} onChange={(e) => setSvcPrice(e.target.value)} inputMode="decimal" placeholder="السعر (اختياري)" className={`${input} max-w-[9rem]`} />
            <button type="button" className="rounded-xl border border-slate-200 px-4 text-sm font-bold dark:border-slate-700"
              onClick={() => {
                if (svcName.trim().length < 2) return;
                const p = Number(svcPrice);
                setServices((x) => [...x, { name: svcName.trim(), price: svcPrice.trim() && isFinite(p) ? p : null }]);
                setSvcName("");
                setSvcPrice("");
              }}>إضافة</button>
          </div>
        )}
      </div>

      <div className={box}>
        <h2 className="font-black">صور الورشة (حتى {SERVICE_LIMITS.maxPhotos})</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {photos.map((u) => (
            <div key={u} className="relative">
              <Photo src={u} size={80} alt="" className="h-20 w-20 rounded-xl object-cover" />
              <button type="button" aria-label="إزالة" onClick={() => setPhotos((x) => x.filter((y) => y !== u))} className="absolute -top-1 -left-1 rounded-full bg-white p-0.5 shadow"><X className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          {photos.length < SERVICE_LIMITS.maxPhotos && (
            <label className="grid h-20 w-20 cursor-pointer place-items-center rounded-xl border border-dashed border-slate-300">
              <ImagePlus className="h-5 w-5" />
              <input type="file" accept="image/*" className="hidden" onChange={(e) => (void upload(e.target.files?.[0], "service", (u) => setPhotos((x) => [...x, u])), (e.target.value = ""))} />
            </label>
          )}
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} /> إظهار ملفي في الدليل
      </label>
      <button type="button" disabled={busy} onClick={save} className="btn-primary h-12 w-full text-sm">{busy ? "جارٍ الحفظ..." : "حفظ"}</button>
    </section>
  );
}
