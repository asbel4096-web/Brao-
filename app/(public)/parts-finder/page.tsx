"use client";

/**
 * F07 — «ابحث عن قطعة لسيارتك» (VIN-to-Part).
 * The car comes from «سياراتي» (signed-in) or a VIN (NHTSA via /api/vehicle-report).
 * Compatibility shown is only what the seller declared; the photo is a reference, never recognised.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Car, ImagePlus, MessageCircle, Phone, ScanLine, Search, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { formatPrice, normalizeLibyanPhone } from "@/lib/utils";
import { validateVin } from "@/lib/vin";
import { validateImageFile } from "@/lib/dealer/storage";
import { arabicBrandName, brandVariants, rankParts, type FinderCar, type PartFit } from "@/lib/parts-finder/match";
import {
  decodeVin, fetchMyCars, fetchPartCandidates, savePartSearch, type DecodedVin, type GarageCar,
} from "@/lib/parts-finder/client";

const SECTIONS: [PartFit, string][] = [
  ["confirmed", "متوافقة حسب تأكيد البائع"],
  ["partial", "قد تناسب — البائع لم يحدّد الموديل أو السنة"],
  ["unknown", "قطع أخرى — التوافق غير مصرَّح به، تحقّق مع البائع"],
];
const BADGE: Record<string, [string, string]> = {
  confirmed: ["متوافقة", "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"],
  partial: ["توافق جزئي", "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"],
  unknown: ["غير مؤكّد", "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"],
};

export default function PartsFinderPage() {
  const { user } = useAuth() as any;
  const toast = useToast();
  const [source, setSource] = useState<"garage" | "vin">("garage");
  const [cars, setCars] = useState<GarageCar[] | null>(null);
  const [carId, setCarId] = useState<string | null>(null);
  const [vin, setVin] = useState("");
  const [vinError, setVinError] = useState<string | null>(null);
  const [decoding, setDecoding] = useState(false);
  const [decoded, setDecoded] = useState<DecodedVin | null>(null);
  const [modelAr, setModelAr] = useState("");
  const [partName, setPartName] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [car, setCar] = useState<FinderCar | null>(null);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Record<string, any>[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("car");
    if (id) setCarId(id);
  }, []);

  useEffect(() => {
    if (!user) {
      setCars(null);
      return;
    }
    fetchMyCars(user.uid).then(setCars).catch(() => setCars([]));
  }, [user]);

  useEffect(() => {
    if (!image) {
      setPreview(null);
      return;
    }
    const u = URL.createObjectURL(image);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [image]);

  const picked: FinderCar | null = useMemo(() => {
    if (source === "garage") {
      const c = cars?.find((x) => x.id === carId);
      if (!c) return null;
      return {
        brandNames: brandVariants(c.makeName),
        modelNames: c.modelName ? [c.modelName] : [],
        year: c.year,
        engine: c.engineLabel,
        label: c.nickname || `${c.makeName} ${c.modelName} ${c.year ?? ""}`.trim(),
        vin: c.vin || undefined,
      };
    }
    if (!decoded) return null;
    const ar = arabicBrandName(decoded.make);
    return {
      brandNames: brandVariants(decoded.make),
      modelNames: [modelAr.trim(), decoded.model].filter(Boolean),
      year: decoded.year,
      engine: decoded.engine,
      label: `${ar ?? decoded.make} ${modelAr.trim() || decoded.model} ${decoded.year ?? ""}`.trim(),
      vin: vin.trim().toUpperCase(),
    };
  }, [source, cars, carId, decoded, modelAr, vin]);

  const decode = async () => {
    const v = validateVin(vin);
    if (!v.valid) {
      setVinError(v.reason || "رقم الهيكل غير صالح.");
      return;
    }
    setVinError(null);
    setDecoding(true);
    setDecoded(null);
    try {
      setDecoded(await decodeVin(vin.trim().toUpperCase()));
    } catch (e: any) {
      setVinError(e?.message || "تعذّر فك رقم الهيكل");
    } finally {
      setDecoding(false);
    }
  };

  const pickImage = (f: File | undefined) => {
    if (!f) return;
    const v = validateImageFile(f, { maxMB: 10 });
    if (!v.ok) {
      toast.error(v.error || "صورة غير صالحة");
      return;
    }
    setImage(f);
  };

  const search = async () => {
    if (!picked) {
      toast.error(source === "garage" ? "اختر سيارة من «سياراتي» أولاً" : "تحقّق من رقم الهيكل أولاً");
      return;
    }
    if (image && !partName.trim()) {
      toast.error("اكتب اسم القطعة — لا نتعرّف على القطعة من الصورة تلقائياً");
      return;
    }
    setCar(picked);
    setQuery(partName.trim());
    if (!items) {
      fetchPartCandidates()
        .then((x) => {
          setItems(x);
          setLoadError(false);
        })
        .catch(() => setLoadError(true));
    }
    if (user && (partName.trim() || image)) {
      savePartSearch(user.uid, picked, partName, image).catch(() =>
        toast.info("تعذّر حفظ صورة البحث، والنتائج معروضة."),
      );
    }
  };

  const ranked = car && items ? rankParts(items, car, query) : null;

  return (
    <section className="container max-w-3xl py-6 sm:py-8" dir="rtl">
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">ابحث عن قطعة لسيارتك</h1>
      <p className="mt-1 text-sm text-slate-500">
        من «سياراتي» أو برقم الهيكل. نعرض التوافق كما صرّح به البائع فقط.
      </p>

      <div className="mt-5 inline-flex rounded-2xl border border-slate-200 p-1 dark:border-slate-800" role="tablist">
        {([["garage", "من سياراتي", Car], ["vin", "رقم الهيكل", ScanLine]] as const).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={source === k}
            onClick={() => setSource(k)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-black ${
              source === k ? "bg-blue-600 text-white" : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {source === "garage" ? (
          !user ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              <Link href="/login?redirect=/parts-finder" className="font-bold text-blue-600">سجّل الدخول</Link>{" "}
              لاختيار سيارة من «سياراتي»، أو ابحث برقم الهيكل.
            </p>
          ) : cars && cars.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              لا توجد سيارات في «سياراتي» بعد — أضفها من تطبيق براتشو كار، أو ابحث برقم الهيكل.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {(cars ?? []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCarId(c.id)}
                  className={`rounded-full border px-4 py-2 text-sm font-bold ${
                    carId === c.id ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {c.nickname || `${c.makeName} ${c.modelName} ${c.year ?? ""}`}
                </button>
              ))}
            </div>
          )
        ) : (
          <div>
            <div className="flex gap-2" dir="ltr">
              <input
                value={vin}
                onChange={(e) => setVin(e.target.value.toUpperCase())}
                maxLength={17}
                placeholder="VIN — 17"
                aria-label="رقم الهيكل (VIN)"
                className="h-11 flex-1 rounded-xl border border-slate-200 px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <button type="button" onClick={decode} disabled={decoding} className="btn-primary h-11 px-4 text-sm">
                {decoding ? "..." : "تحقّق"}
              </button>
            </div>
            {vinError && <p className="mt-2 text-sm text-rose-600">{vinError}</p>}
            {decoded && (
              <div className="mt-3 rounded-2xl border border-slate-200 p-4 text-sm dark:border-slate-800">
                <div className="text-xs text-slate-500">بيانات السيارة من المصدر الرسمي (NHTSA)</div>
                <dl className="mt-2 grid grid-cols-[80px_1fr] gap-y-1">
                  <dt className="text-slate-500">الشركة</dt>
                  <dd>{arabicBrandName(decoded.make) ? `${arabicBrandName(decoded.make)} (${decoded.make})` : decoded.make}</dd>
                  <dt className="text-slate-500">الموديل</dt>
                  <dd>{decoded.model || "—"}</dd>
                  <dt className="text-slate-500">السنة</dt>
                  <dd>{decoded.year ?? "—"}</dd>
                  <dt className="text-slate-500">المحرك</dt>
                  <dd>{decoded.engine || "—"}</dd>
                </dl>
                <label className="mt-3 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  اسم الموديل كما يكتبه البائعون (اختياري)
                  <input
                    value={modelAr}
                    onChange={(e) => setModelAr(e.target.value)}
                    placeholder="مثال: كامري"
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-5 space-y-3">
        <input
          value={partName}
          onChange={(e) => setPartName(e.target.value)}
          placeholder="اسم القطعة (اختياري) — مثال: فلتر زيت، صدام أمامي، فحمات"
          aria-label="اسم القطعة"
          className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
        />
        {!preview ? (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold dark:border-slate-700">
            <ImagePlus size={16} /> صورة القطعة
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pickImage(e.target.files?.[0])} />
          </label>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="صورة القطعة" className="h-20 w-20 rounded-xl object-cover" />
            <p className="flex-1 text-xs text-slate-600 dark:text-slate-300">
              الصورة للمرجع وتُحفظ مع بحثك. لا نتعرّف على القطعة من الصورة تلقائياً — اكتب اسمها.
            </p>
            <button type="button" aria-label="إزالة الصورة" onClick={() => setImage(null)}>
              <X size={18} />
            </button>
          </div>
        )}
        <button type="button" onClick={search} className="btn-primary inline-flex h-11 items-center gap-2 px-5 text-sm">
          <Search size={16} /> ابحث عن القطع
        </button>
      </div>

      {car && (
        <div className="mt-8">
          <h2 className="text-lg font-black text-slate-900 dark:text-white">نتائج: {car.label}</h2>
          {car.engine && <p className="text-xs text-slate-500">{car.engine}</p>}
          {loadError && <p className="mt-3 text-sm text-rose-600">تعذّر تحميل القطع. حاول مجدداً.</p>}
          {!ranked && !loadError && <div className="skeleton mt-3 h-28 w-full rounded-3xl" />}
          {ranked && ranked.length === 0 && (
            <div className="mt-3">
              <p className="text-sm text-slate-600">لا توجد قطع معروضة تطابق بحثك حالياً. جرّب اسماً أعمّ للقطعة.</p>
              {/* F08: اطلبها من التجار بنفس بيانات السيارة */}
              <Link
                href={`/part-requests/new?${new URLSearchParams({
                  part: query,
                  brand: car.brandNames[0] ?? "",
                  model: car.modelNames[0] ?? "",
                  year: car.year ? String(car.year) : "",
                  engine: car.engine ?? "",
                  vin: car.vin ?? "",
                }).toString()}`}
                className="btn-primary mt-3 inline-flex h-11 items-center px-5 text-sm"
              >
                اطلبها من التجار واستقبل عروض أسعار
              </Link>
            </div>
          )}
          {ranked &&
            SECTIONS.filter(([fit]) => ranked.some((r) => r.fit === fit)).map(([fit, title]) => (
              <div key={fit} className="mt-5">
                <h3 className="text-base font-black text-slate-900 dark:text-white">{title}</h3>
                <ul className="mt-2 space-y-3">
                  {ranked.filter((r) => r.fit === fit).map(({ listing: l }) => (
                    <PartRow key={l.id} l={l} fit={fit} />
                  ))}
                </ul>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}

function PartRow({ l, fit }: { l: Record<string, any>; fit: PartFit }) {
  const wa = normalizeLibyanPhone(String(l.whatsapp || l.phone || ""));
  const phone = String(l.phone || "");
  const cond = typeof l.condition === "string" ? l.condition : "";
  const img = Array.isArray(l.images) && typeof l.images[0] === "string" ? l.images[0] : null;
  const [label, cls] = BADGE[fit];
  return (
    <li className="rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
      <Link href={`/listings/${l.id}`} className="flex gap-3">
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <span className="line-clamp-2 font-black text-slate-900 dark:text-white">{l.title || "قطعة"}</span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>
          </div>
          <div className="mt-1 font-black text-blue-700 dark:text-blue-300">{formatPrice(l.price)}</div>
          <div className="mt-1 text-xs text-slate-500">
            {[l.sellerName, l.city, cond].filter(Boolean).join(" · ")}
          </div>
        </div>
      </Link>
      <div className="mt-3 flex gap-2">
        {wa && (
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-black text-white"
          >
            <MessageCircle size={13} /> واتساب
          </a>
        )}
        {phone && (
          <a href={`tel:${phone}`} className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-black">
            <Phone size={13} /> اتصال
          </a>
        )}
        <Link href={`/listings/${l.id}`} className="inline-flex items-center rounded-xl border px-3 py-1.5 text-xs font-black">
          التفاصيل والمراسلة
        </Link>
      </div>
    </li>
  );
}
