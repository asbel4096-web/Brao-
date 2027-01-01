"use client";

/**
 * F09 — a provider's page: identity and badge, contacts, services and prices, hours, map, reviews.
 * Reviews are saved by the server (one per person, «تجربة موثّقة» when they really dealt together).
 */
import { useEffect, useState } from "react";
import { Photo } from "@/components/listing-images/photo";
import { trackServiceContact, trackServiceView } from "@/lib/analytics/track";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BadgeCheck, MessageCircle, MessagesSquare, Navigation, Pencil, Phone, ShieldCheck, Star } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { DAY_LABELS, SERVICE_CATEGORIES, SERVICE_DAYS, SERVICE_LIMITS, waDigits, type ServiceProvider, type ServiceReview } from "@/lib/service-providers/core";
import { deleteServiceReview, serviceError, submitServiceReview, watchProvider, watchReviews } from "@/lib/service-providers/client";
import { openDirectChat } from "@/lib/part-requests/client";
import { formatPrice } from "@/lib/utils";
import { loginHref } from "@/hooks/use-contact-locked";
import { ProvidersMap } from "@/components/service-providers/providers-map";

function Stars({ value, size = "h-4 w-4" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex" aria-label={`${value} من 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${size} ${value >= i - 0.25 ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
      ))}
    </span>
  );
}

export default function ServiceProviderPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth() as any;
  const toast = useToast();
  const router = useRouter();
  const [p, setP] = useState<ServiceProvider | null | undefined>(undefined);
  const [reviews, setReviews] = useState<ServiceReview[]>([]);

  useEffect(() => (id ? watchProvider(id, setP, () => setP(null)) : undefined), [id]);
  useEffect(() => (id ? watchReviews(id, setReviews) : undefined), [id]);

  const category = p?.categories[0];
  const viewable = !!p?.visible && user?.uid !== id;
  useEffect(() => {
    if (viewable) trackServiceView(category, id);
  }, [viewable, category, id]);

  if (p === undefined) return <div className="container max-w-3xl py-8"><div className="skeleton h-48 w-full rounded-3xl" /></div>;
  const own = user?.uid === id;
  if (!p || (!p.visible && !own)) return <p className="container py-10 text-center text-sm text-slate-500" dir="rtl">مقدم الخدمة غير متاح.</p>;

  const chat = async () => {
    if (!user) return router.push(`/login?redirect=/service-providers/${id}`);
    try {
      router.push(`/messages/${await openDirectChat(user.uid, p.uid)}`);
    } catch {
      toast.error("تعذّر فتح المحادثة");
    }
  };
  const btn = "inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 px-4 text-sm font-bold dark:border-slate-700";

  return (
    <section className="container max-w-3xl py-6 sm:py-8" dir="rtl">
      <Link href="/service-providers" className="text-sm font-bold text-blue-600">← دليل الورش والخدمات</Link>
      {!p.visible && <p className="mt-3 rounded-2xl bg-amber-50 p-3 text-sm font-bold text-amber-700">ملفك مخفي عن الدليل الآن.</p>}

      <div className="mt-3 rounded-3xl border border-slate-200 p-5 dark:border-slate-800">
        <div className="flex items-center gap-4">
          {p.logo ? <Photo src={p.logo} size={80} alt="" className="h-20 w-20 rounded-3xl object-cover" /> : <div className="h-20 w-20 rounded-3xl bg-slate-100 dark:bg-slate-800" />}
          <div className="min-w-0">
            <h1 className="text-xl font-black text-slate-900 dark:text-white">{p.name}</h1>
            {p.verified ? (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700"><BadgeCheck className="h-3.5 w-3.5" /> حساب موثّق</span>
            ) : (
              <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-500 dark:bg-slate-800">غير موثّق</span>
            )}
            <div className="mt-1 flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
              <Stars value={p.rating.avg} />
              {p.rating.count ? `${p.rating.avg} · ${p.rating.count} تقييم` : "لا تقييمات بعد"}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {p.categories.map((c) => <span key={c} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{SERVICE_CATEGORIES[c] ?? c}</span>)}
        </div>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{[p.city, p.address].filter(Boolean).join(" — ")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {own && <Link href="/service-providers/edit" className="btn-primary inline-flex h-10 items-center gap-1.5 px-4 text-sm"><Pencil className="h-4 w-4" /> تعديل ملفي</Link>}
          {user && p.phone && <a href={`tel:${p.phone}`} onClick={() => trackServiceContact(category)} className="btn-primary inline-flex h-10 items-center gap-1.5 px-4 text-sm"><Phone className="h-4 w-4" /> اتصال</a>}
          {user && p.whatsapp && <a href={`https://wa.me/${waDigits(p.whatsapp)}`} target="_blank" rel="noreferrer" onClick={() => trackServiceContact(category)} className={btn}><MessageCircle className="h-4 w-4" /> واتساب</a>}
          {!user && (p.phone || p.whatsapp) && <Link href={loginHref(`/service-providers/${id}`)} rel="nofollow" className="btn-primary inline-flex h-10 items-center gap-1.5 px-4 text-sm"><Phone className="h-4 w-4" /> سجّل الدخول لعرض الرقم</Link>}
          {!own && <button type="button" onClick={chat} className={btn}><MessagesSquare className="h-4 w-4" /> مراسلة</button>}
          {p.lat != null && p.lng != null && (
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`} target="_blank" rel="noreferrer" className={btn}><Navigation className="h-4 w-4" /> الاتجاهات</a>
          )}
        </div>
      </div>

      {p.photos.length > 0 && (
        <div className="mt-4 flex gap-2 overflow-x-auto">
          {p.photos.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><Photo src={u} size={176} alt="" className="h-32 w-44 shrink-0 rounded-2xl object-cover" /></a>)}
        </div>
      )}
      {p.about && <p className="mt-4 whitespace-pre-line rounded-3xl border border-slate-200 p-4 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300">{p.about}</p>}

      {p.services.length > 0 && (
        <div className="mt-4 rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
          <h2 className="font-black text-slate-900 dark:text-white">الخدمات والأسعار</h2>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            {p.services.map((s, i) => (
              <li key={i} className="flex justify-between py-2 text-sm">
                <span>{s.name}</span>
                <span className="font-bold text-blue-700 dark:text-blue-300">{s.price == null ? "عند الطلب" : formatPrice(s.price)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {Object.keys(p.hours).length > 0 && (
        <div className="mt-4 rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
          <h2 className="font-black text-slate-900 dark:text-white">ساعات العمل</h2>
          <ul className="mt-2 text-sm">
            {SERVICE_DAYS.filter((d) => p.hours[d]).map((d) => {
              const h = p.hours[d] as any;
              return <li key={d} className="flex justify-between py-1"><span>{DAY_LABELS[d]}</span><span>{h.closed ? "مغلق" : `${h.open} – ${h.close}`}</span></li>;
            })}
          </ul>
        </div>
      )}

      {p.lat != null && p.lng != null && (
        <div className="mt-4">
          <ProvidersMap className="h-56 w-full overflow-hidden rounded-3xl" center={{ lat: p.lat, lng: p.lng }} points={[{ id: p.uid, lat: p.lat, lng: p.lng, label: p.name, verified: p.verified }]} />
        </div>
      )}

      <Reviews p={p} reviews={reviews} me={user?.uid ?? null} />
    </section>
  );
}

function Reviews({ p, reviews, me }: { p: ServiceProvider; reviews: ServiceReview[]; me: string | null }) {
  const toast = useToast();
  const mine = reviews.find((r) => r.raterId === me) ?? null;
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const start = () => {
    setRating(mine?.rating ?? 0);
    setComment(mine?.comment ?? "");
    setOpen(true);
  };
  const save = async () => {
    setBusy(true);
    try {
      await submitServiceReview(p.uid, rating, comment.trim());
      toast.success("شكراً، حُفظ تقييمك.");
      setOpen(false);
    } catch (e) {
      toast.error(serviceError(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm("حذف تقييمك؟")) return;
    try {
      await deleteServiceReview(p.uid);
    } catch (e) {
      toast.error(serviceError(e));
    }
  };

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black text-slate-900 dark:text-white">التقييمات ({p.rating.count})</h2>
        {me !== p.uid && (me ? (
          <button type="button" onClick={start} className="text-sm font-bold text-blue-600">{mine ? "عدّل تقييمك" : "قيّم الخدمة"}</button>
        ) : (
          <Link href={`/login?redirect=/service-providers/${p.uid}`} className="text-sm font-bold text-blue-600">سجّل الدخول للتقييم</Link>
        ))}
      </div>
      {p.rating.verifiedCount > 0 && <p className="text-xs text-slate-500">{p.rating.verifiedCount} من التقييمات من عملاء تواصلوا فعلاً مع مقدم الخدمة</p>}

      {open && (
        <div className="mt-3 space-y-3 rounded-3xl border border-blue-200 p-4 dark:border-blue-500/30">
          <div className="flex justify-center gap-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" aria-label={`${i} نجوم`} onClick={() => setRating(i)}>
                <Star className={`h-8 w-8 ${rating >= i ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
              </button>
            ))}
          </div>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={SERVICE_LIMITS.reviewCommentMax} rows={3}
            placeholder="تعليقك (اختياري) — بدون روابط أو أرقام هواتف"
            className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
          <p className="text-xs text-slate-500">تُعرض علامة «تجربة موثّقة» إذا راسلت مقدم الخدمة أو حجزت لديه موعداً.</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy || rating === 0} onClick={save} className="btn-primary h-11 flex-1 text-sm">{busy ? "جارٍ الحفظ..." : "حفظ التقييم"}</button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-slate-200 px-4 text-sm font-bold dark:border-slate-700">إلغاء</button>
          </div>
        </div>
      )}

      {reviews.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">لا تقييمات بعد.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {reviews.map((r) => (
            <li key={r.raterId} className="rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {r.raterPhoto ? <Photo src={r.raterPhoto} size={28} alt="" className="h-7 w-7 rounded-full object-cover" /> : <div className="h-7 w-7 rounded-full bg-slate-100 dark:bg-slate-800" />}
                <span className="flex-1 text-sm font-black text-slate-900 dark:text-white">{r.raterName}</span>
                {r.verifiedExperience && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700"><ShieldCheck className="h-3.5 w-3.5" /> تجربة موثّقة</span>}
              </div>
              <div className="mt-1"><Stars value={r.rating} size="h-3.5 w-3.5" /></div>
              {r.comment && <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{r.comment}</p>}
              {r.raterId === me && <button type="button" onClick={remove} className="mt-2 text-xs font-bold text-rose-600">حذف تقييمي</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
