"use client";

import { SmartImage } from "@/components/listing-images/smart-image";
import Link from "next/link";
import { trackContact } from "@/lib/analytics/track";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { MapPin, Phone, MessageCircle, ChevronLeft } from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import type { Listing } from "@/lib/types";
import { formatPrice, normalizeLibyanPhone } from "@/lib/utils";
import { trackEvent } from "@/lib/track-event";
import { loginHref, useContactLocked } from "@/hooks/use-contact-locked";

/**
 * SponsoredSpotlight — بانر "ممول 📢" موحّد على مستوى المنصة.
 *
 * يظهر إعلاناً ممولاً واحداً كبيراً في كل لحظة (دوّار) أعلى النتائج:
 *  - الصفحة الرئيسية / صفحات الأقسام / صفحة البحث / تفاصيل الإعلان.
 *
 * الميزات:
 *  - Auto-play (يتوقف عند لمس المستخدم).
 *  - Swipe (سحب أفقي) + نقاط تنقّل.
 *  - شارة "ممول" واضحة.
 *  - Impression tracking (مرّة لكل إعلان لكل تحميل) + Click tracking
 *    عبر /api/listings/track (Admin SDK، آمن).
 *  - Mobile-first، غير مزعج، وبطاقة كبيرة واحدة فقط في نفس الوقت.
 *  - يُخفي نفسه تماماً لو لا توجد إعلانات ممولة.
 *
 * مصدر البيانات:
 *  - إن مُرّر `items` (مثل صفحة الإعلانات التي حمّلتها مسبقاً) نفلتر منها.
 *  - وإلا نجلب الممولة عبر استعلام boostedUntil (فهرس مفرد تلقائي — بلا
 *    composite index).
 */

/**
 * إعلان "ممول" بأي باقة نشطة: ممول (boostedUntil) أو مميّز (featuredUntil)
 * أو VIP (vipUntil). كان سابقاً يفحص boostedUntil فقط، فلا تظهر إعلانات
 * المميّز/VIP في البانر — هذا سبب «الممول لا يظهر للجميع».
 */
function isBoosted(l: Listing): boolean {
  const now = Date.now();
  const boosted = (l as any).boostedUntil?.toMillis?.() || 0;
  const featured = (l as any).featuredUntil?.toMillis?.() || 0;
  const vip = (l as any).vipUntil?.toMillis?.() || 0;
  return boosted > now || featured > now || vip > now;
}

/**
 * مجمّع الإعلانات المعتمدة (cache مشترك على مستوى الوحدة).
 *
 * بدل ٣ استعلامات تتطلب فهارس مركّبة (status + boostedUntil/featuredUntil/
 * vipUntil) قد لا تكون منشورة في Firebase Console — وهو سبب اختفاء الممول
 * للجميع — نجلب أحدث الإعلانات المعتمدة باستخدام الفهرس الموجود أصلاً
 * (status==approved + createdAt) ثم نفلتر الممولة في الذاكرة. هذا:
 *  - لا يتطلب أي فهرس جديد (يعمل فوراً بلا أي إجراء في Console).
 *  - يعمل للزوّار (مقيّد بـ approved حسب قواعد القراءة).
 *  - يُجلب مرّة واحدة ويُشارَك بين كل نسخ البانر في الصفحة.
 */
let _pool: Listing[] | null = null;
let _poolAt = 0;
let _poolPromise: Promise<Listing[]> | null = null;
const POOL_TTL = 120_000; // دقيقتان

async function loadSponsoredPool(): Promise<Listing[]> {
  const fresh = _pool && Date.now() - _poolAt < POOL_TTL;
  if (fresh) return _pool as Listing[];
  if (_poolPromise) return _poolPromise;

  _poolPromise = (async () => {
    try {
      const snap = await getDocs(
        query(
          collection(db, "listings"),
          where("status", "==", "approved"),
          orderBy("createdAt", "desc"),
          limit(120)
        )
      );
      const arr = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as any) }) as Listing
      );
      _pool = arr;
      _poolAt = Date.now();
      return arr;
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[sponsored] pool:", (err as any)?.code);
      return _pool || [];
    } finally {
      _poolPromise = null;
    }
  })();

  return _poolPromise;
}

interface Props {
  /** قائمة محمّلة مسبقاً (اختياري) — تُفلتر منها الممولة بدل الجلب. */
  items?: Listing[];
  /** حصر النتائج بفئة معيّنة (لصفحات الأقسام). */
  category?: string;
  /** كلمة بحث لمطابقة العنوان (لصفحة البحث). */
  query?: string;
  /** استبعاد إعلان (لصفحة التفاصيل). */
  excludeId?: string;
  /** عنوان القسم. */
  title?: string;
  /** أقصى عدد إعلانات في الدوّار. */
  max?: number;
  /** يُلغي حاوية .container (عند التضمين داخل صفحة لها حاوية أصلاً). */
  bare?: boolean;
}

export function SponsoredSpotlight({
  items,
  category,
  query: searchQuery,
  excludeId,
  title = "إعلان ممول",
  max = 8,
  bare = false,
}: Props) {
  const [fetched, setFetched] = useState<Listing[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const { user } = useAuth();
  const locked = useContactLocked();
  const seen = useRef<Set<string>>(new Set());
  const touchX = useRef<number | null>(null);

  // جلب الممولة فقط إذا لم تُمرَّر قائمة جاهزة.
  useEffect(() => {
    if (items) return;
    let cancelled = false;
    void (async () => {
      const pool = await loadSponsoredPool();
      if (!cancelled) setFetched(pool);
    })();
    return () => {
      cancelled = true;
    };
  }, [items]);

  const ads = useMemo(() => {
    const source = items ?? fetched ?? [];
    const q = (searchQuery || "").trim().toLowerCase();
    return source
      .filter((l) => isBoosted(l))
      .filter((l) => (l as any).status === "approved" || items) // القائمة المُمرّرة معتمدة أصلاً
      .filter((l) => l.id !== excludeId)
      .filter((l) => (category ? l.category === category : true))
      .filter((l) =>
        q ? (l.title || "").toLowerCase().includes(q) : true
      )
      .slice(0, max);
  }, [items, fetched, category, searchQuery, excludeId, max]);

  // بداية عشوائية عند تغيّر القائمة — يمنع ظهور نفس الإعلان أولاً في كل
  // مرّة (منع التكرار المزعج) ويوزّع الظهور بعدالة على كل المعلنين.
  useEffect(() => {
    setIdx(ads.length > 1 ? Math.floor(Math.random() * ads.length) : 0);
  }, [ads.length]);

  // Auto-play (يتوقّف عند اللمس/التحويم أو عند إعلان واحد فقط).
  useEffect(() => {
    if (paused || ads.length <= 1) return;
    const t = setInterval(() => {
      setIdx((i) => (i + 1) % ads.length);
    }, 4500);
    return () => clearInterval(t);
  }, [paused, ads.length]);

  // Impression tracking — مرّة واحدة لكل إعلان يظهر فعلاً.
  useEffect(() => {
    const current = ads[idx];
    if (!current?.id) return;
    if (seen.current.has(current.id)) return;
    seen.current.add(current.id);
    void trackEvent(current.id, "sponsoredImpression");
  }, [idx, ads]);

  if (ads.length === 0) return null;

  const ad = ads[idx];
  const wa = normalizeLibyanPhone((ad as any).whatsapp || ad.phone || "");
  const img = ad.images?.[0] || "/icons/car-card.svg";
  const href = `/listings/${ad.id}`;

  const goNext = () => setIdx((i) => (i + 1) % ads.length);
  const goPrev = () => setIdx((i) => (i - 1 + ads.length) % ads.length);

  return (
    <section
      dir="rtl"
      aria-label="إعلان ممول"
      className={bare ? "my-3" : "container my-3"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className="
          group relative overflow-hidden rounded-[28px] bg-slate-900
          shadow-[0_16px_48px_-16px_rgba(249,115,22,0.5)]
          ring-1 ring-white/10
        "
        onTouchStart={(e) => {
          touchX.current = e.touches[0].clientX;
          setPaused(true);
        }}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          // RTL: سحب لليسار = التالي، لليمين = السابق
          if (dx < -40) goNext();
          else if (dx > 40) goPrev();
          touchX.current = null;
        }}
      >
        <Link
          href={href}
          onClick={() => void trackEvent(ad.id, "sponsoredClick")}
          className="block"
        >
          {/* الصورة + التراكب */}
          <div className="relative aspect-[16/11] w-full overflow-hidden sm:aspect-[16/7]">
            <SmartImage
              src={img}
              alt={ad.title || "إعلان ممول"}
              boxRatio={16 / 9}
              sizes="100vw"
              priority
              className="transition-transform duration-700 group-hover:scale-[1.04]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
            {/* توهّج برتقالي علوي خفيف للإحساس الشبابي */}
            <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-action-500/30 blur-3xl" />

            {/* شارة "ممول" — حبّة نابضة + تدرّج برتقالي */}
            <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-l from-action-600 to-action-400 px-3 py-1.5 text-[12px] font-black text-white shadow-lg shadow-action-500/40">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
              {user && (ad as any).ownerId === user.uid ? "إعلانك الممول" : "ممول"}
            </span>

            {/* النص أسفل الصورة */}
            <div className="absolute inset-x-0 bottom-0 p-4 text-white">
              <h3 className="line-clamp-1 text-lg font-black drop-shadow-md sm:text-2xl">
                {ad.title}
              </h3>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-baseline rounded-xl bg-action-500 px-3 py-1 text-lg font-black text-white shadow-md shadow-action-500/30 sm:text-xl">
                  {formatPrice(ad.price)}
                </span>
                {ad.city && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-md">
                    <MapPin size={12} />
                    {ad.city}
                  </span>
                )}
                <span className="ms-auto hidden items-center gap-0.5 text-xs font-black text-white/80 transition group-hover:text-white sm:inline-flex">
                  التفاصيل
                  <ChevronLeft size={14} />
                </span>
              </div>
            </div>
          </div>
        </Link>

        {/* أزرار CTA */}
        <div className="flex items-stretch gap-2 p-3">
          <a
            href={locked ? loginHref(`/listings/${ad.id}`) : ad.phone ? `tel:${ad.phone}` : "#"}
            rel="nofollow"
            onClick={(e) => {
              if (locked) return;
              if (!ad.phone) {
                e.preventDefault();
                return;
              }
              void trackEvent(ad.id, "sponsoredClick");
              void trackEvent(ad.id, "phone");
              trackContact("listing_contact_click", ad.id, ad.category);
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-white py-2.5 text-sm font-black text-slate-900 transition hover:bg-slate-100 active:scale-95"
          >
            <Phone size={16} />
            اتصال
          </a>
          {wa && !locked && (
            <a
              href={`https://wa.me/${wa}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void trackEvent(ad.id, "sponsoredClick");
                void trackEvent(ad.id, "whatsapp");
                trackContact("listing_whatsapp_click", ad.id, ad.category);
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 py-2.5 text-sm font-black text-white transition hover:bg-emerald-600 active:scale-95"
            >
              <MessageCircle size={16} />
              واتساب
            </a>
          )}
        </div>

        {/* نقاط التنقّل */}
        {ads.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 pb-3">
            {ads.map((a, i) => (
              <button
                key={a.id}
                type="button"
                aria-label={`إعلان ${i + 1}`}
                onClick={() => setIdx(i)}
                className={
                  i === idx
                    ? "h-1.5 w-6 rounded-full bg-action-500 transition-all"
                    : "h-1.5 w-1.5 rounded-full bg-white/30 transition-all"
                }
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default SponsoredSpotlight;
