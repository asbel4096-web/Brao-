"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject, SyntheticEvent } from "react";
import { ChevronLeft, ChevronRight, ArrowLeft } from "lucide-react";
import { useViewerCountry } from "@/hooks/use-viewer-country";
import {
  bannerHref,
  libyaDayKey,
  objectPositionOf,
  type VisibleBanner,
} from "@/lib/banners/banner-model";
import {
  markFirst,
  TrackQueue,
  type KeyValueStore,
  type TrackEvent,
  type TrackPayload,
} from "@/lib/banners/track-client";

/**
 * Hero Banner Slider — الصفحة الرئيسية (بأسلوب Dubizzle / OpenSooq / Haraj).
 *
 * يُرسم مباشرة بعد القصص كـ Hero حقيقي (لا مجرد صورة داخل الصفحة).
 *
 * المزايا:
 *  - Auto Play كل 5 ثوانٍ (يتوقف عند تفاعل المستخدم: لمس/سحب).
 *  - Swipe يمين/يسار عبر scroll-snap (يحترم RTL).
 *  - Infinite Loop: بعد آخر شريحة يعود للأولى بسلاسة.
 *  - Pagination Dots سفلية فوق الصورة.
 *  - Smooth Transition (scroll-smooth + behavior:smooth).
 *  - Lazy Loading للصور غير الأولى، priority للأولى (LCP).
 *  - Skeleton أثناء التحميل (لا قفزة تخطيط).
 *  - يخفي نفسه تماماً لو لا بنرات نشطة (لا فراغ بصري).
 *  - object-position من النقطة المهمة (mobileFocus للجوال، focus للحاسوب)، والرابط من bannerHref.
 *  - العدّ (B12): ظهور = نصف الشريحة لثانية متصلة والصفحة ظاهرة والصورة معروضة، مرة لكل
 *    بانر في كل تحميل للصفحة؛ والنقرة تُسجَّل قبل فتح الوجهة. الإرسال عبر bannerTrack، ولا
 *    يُرسل شيء لحساب موظف. أي خطأ في العدّ صامت ولا يمسّ الشريط.
 *
 * إصلاح مهم: كل الـHooks تُستدعى قبل أي return شرطي (قاعدة الـHooks)،
 * لتفادي أخطاء React #310/#418.
 */

interface Props {
  banners: VisibleBanner[];
  loading?: boolean;
}

const AUTOPLAY_MS = 5000;
const MOBILE_BREAKPOINT = 640;

// ===== العدّ (B12) — على مستوى الوحدة فيبقى عبر التنقّل داخل الموقع =====

/** دولة الزائر للإحصائيات (null = غير معروفة)، يحدّثها الشريط. */
let statsCountry: string | null = null;
let queue: TrackQueue | null = null;
/** البانرات التي حُسب ظهورها في هذا التحميل للصفحة. */
const counted = new Set<string>();

/** مكتبة الإرسال تُحمَّل عند أول حدث فقط (لا تثقل الصفحة الرئيسية). */
const loadSender = () => import("@/lib/banners/track-send");

/** دور الحساب يُعرف قبل الإرسال: الموظف لا يُرسل شيئاً، وغير المعروف يبقى في الطابور. */
async function sendUnlessStaff(payload: TrackPayload): Promise<void> {
  const { sendBannerTrack, viewerIsStaff } = await loadSender();
  if (await viewerIsStaff()) return;
  await sendBannerTrack(payload);
}

function trackQueue(): TrackQueue {
  if (!queue) {
    queue = new TrackQueue(sendUnlessStaff, { country: () => statsCountry });
    // تحميل مسبق، فالإرسال عند إخفاء الصفحة لا ينتظر تنزيلها.
    loadSender().catch(() => undefined);
  }
  return queue;
}

/** localStorage يُقرأ داخل markFirst، فأي خطأ وصول يعطي false. */
const reachStore: KeyValueStore = {
  getItem: (k) => window.localStorage.getItem(k),
  setItem: (k, v) => window.localStorage.setItem(k, v),
};

function recordImpression(id: string): void {
  try {
    if (counted.has(id)) return;
    counted.add(id);
    const e: TrackEvent = { b: id, t: "imp", p: "web_home" };
    if (markFirst(reachStore, id, libyaDayKey(Date.now()))) e.first = true;
    trackQueue().push(e);
  } catch {
    /* صامت */
  }
}

function recordClick(id: string): void {
  try {
    trackQueue().push({ b: id, t: "click", p: "web_home" });
  } catch {
    /* صامت: لا يمنع فتح الوجهة */
  }
}

/** ظهور الشريحة: IntersectionObserver واحد (عتبة 0.5) لثانية متصلة، بعد عرض الصورة. */
function useImpression(ref: RefObject<HTMLElement>, id: string, shown: boolean): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !shown || counted.has(id) || typeof IntersectionObserver === "undefined") return;
    let ratio = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let observer: IntersectionObserver | null = null;
    const stop = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const evaluate = () => {
      if (counted.has(id) || ratio < 0.5 || document.visibilityState !== "visible") {
        stop();
        return;
      }
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        recordImpression(id);
        observer?.disconnect();
      }, 1000);
    };
    try {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
          evaluate();
        },
        { threshold: 0.5 }
      );
      observer.observe(el);
    } catch {
      observer?.disconnect();
      return; // لا عدّ، والشريط يعمل كالمعتاد
    }
    document.addEventListener("visibilitychange", evaluate);
    return () => {
      stop();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", evaluate);
    };
  }, [ref, id, shown]);
}

/** هيكل تحميل (Skeleton) بنفس أبعاد الـHero. */
function BannerSkeleton() {
  return (
    <section className="container pt-3 sm:pt-4">
      <div className="aspect-[16/9] w-full animate-pulse rounded-[26px] bg-slate-200 sm:aspect-[5/2] dark:bg-slate-800" />
    </section>
  );
}

export function HomepageBannersCarousel({ banners, loading }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [pausedByUser, setPausedByUser] = useState(false);

  const count = banners?.length ?? 0;

  // العدّ: دولة الإحصائيات للطابور، والإرسال عند إخفاء الصفحة أو إغلاقها أو مغادرة الرئيسية.
  const { stats } = useViewerCountry();
  useEffect(() => {
    statsCountry = stats;
  }, [stats]);
  useEffect(() => {
    const flush = () => void queue?.flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  // RTL: scrollLeft سالب في معظم المتصفحات الحديثة.
  const scrollToIdx = useCallback((idx: number, smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    const dir = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    el.scrollTo({
      left: dir * idx * el.clientWidth,
      behavior: smooth ? "smooth" : "auto",
    });
  }, []);

  // تتبّع التمرير لتحديث المؤشّر النشط.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || count <= 1) return;
    const onScroll = () => {
      const idx = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
      setActiveIdx(Math.min(Math.max(idx, 0), count - 1));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [count]);

  // Auto Play + Infinite Loop.
  useEffect(() => {
    if (count <= 1 || pausedByUser) return;
    const interval = setInterval(() => {
      const next = (activeIdx + 1) % count; // يعود للأولى بعد الأخيرة (loop)
      scrollToIdx(next);
    }, AUTOPLAY_MS);
    return () => clearInterval(interval);
  }, [activeIdx, count, pausedByUser, scrollToIdx]);

  // أثناء التحميل: Skeleton. وبعد كل الـHooks (قاعدة الـHooks).
  if (loading) return <BannerSkeleton />;
  if (!banners || count === 0) return null;

  const goPrev = () => {
    setPausedByUser(true);
    scrollToIdx((activeIdx - 1 + count) % count);
  };
  const goNext = () => {
    setPausedByUser(true);
    scrollToIdx((activeIdx + 1) % count);
  };

  return (
    <section className="container pt-3 sm:pt-4" aria-label="إعلانات مميزة">
      <div className="relative">
        <div
          ref={scrollRef}
          onTouchStart={() => setPausedByUser(true)}
          onPointerDown={() => setPausedByUser(true)}
          className="
            flex snap-x snap-mandatory overflow-x-auto scroll-smooth
            rounded-[26px]
            [scrollbar-width:none] [&::-webkit-scrollbar]:hidden
          "
        >
          {banners.map((b, i) => (
            <BannerSlide key={b.id} banner={b} idx={i} />
          ))}
        </div>

        {/* أزرار التوجيه — ديسكتوب فقط */}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="السابق"
              className="
                absolute right-2 top-1/2 hidden h-9 w-9 -translate-y-1/2
                place-items-center rounded-full bg-white/90 text-slate-700 shadow-lg
                backdrop-blur transition hover:bg-white
                dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-900
                sm:grid
              "
            >
              <ChevronRight size={18} />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="التالي"
              className="
                absolute left-2 top-1/2 hidden h-9 w-9 -translate-y-1/2
                place-items-center rounded-full bg-white/90 text-slate-700 shadow-lg
                backdrop-blur transition hover:bg-white
                dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-900
                sm:grid
              "
            >
              <ChevronLeft size={18} />
            </button>
          </>
        )}

        {/* المؤشرات النقطية — فوق الصورة (أسفل) */}
        {count > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
            {banners.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setPausedByUser(true);
                  scrollToIdx(i);
                }}
                aria-label={`الشريحة ${i + 1}`}
                className={`pointer-events-auto h-1.5 rounded-full transition-all ${
                  activeIdx === i
                    ? "w-6 bg-white"
                    : "w-1.5 bg-white/50 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function BannerSlide({ banner, idx }: { banner: VisibleBanner; idx: number }) {
  const slideRef = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);
  useImpression(slideRef, banner.id, shown);

  const hasText = Boolean(banner.title || banner.subtitle);
  const href = bannerHref(banner);

  // الصورة المعروضة في هذا المقاس اكتمل تحميلها (الأخرى display:none، والمكسورة عرضها 0).
  const onImageLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.offsetParent !== null) setShown(true);
  };

  const content = (
    <div
      ref={slideRef}
      className="
        relative aspect-[16/9] w-full shrink-0 snap-center overflow-hidden rounded-[26px]
        bg-slate-200 dark:bg-slate-900 sm:aspect-[5/2]
      "
    >
      {/* صورة الجوال (شاشات صغيرة) */}
      <Image
        src={banner.mobileImageUrl || banner.imageUrl}
        alt={banner.title || "بنر"}
        fill
        sizes="100vw"
        className="object-cover sm:hidden"
        style={{ objectPosition: objectPositionOf(banner.mobileFocus) }}
        onLoad={onImageLoad}
        priority={idx === 0}
        loading={idx === 0 ? undefined : "lazy"}
      />
      {/* صورة سطح المكتب (شاشات أكبر) */}
      <Image
        src={banner.imageUrl || banner.mobileImageUrl || ""}
        alt={banner.title || "بنر"}
        fill
        sizes="(min-width: 768px) 1024px, 100vw"
        className="hidden object-cover sm:block"
        style={{ objectPosition: objectPositionOf(banner.focus) }}
        onLoad={onImageLoad}
        priority={idx === 0}
        loading={idx === 0 ? undefined : "lazy"}
      />

      {/* تدرّج احترافي من الأسفل لقراءة النص */}
      {hasText && (
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
      )}

      {/* المحتوى النصّي + CTA اختياري */}
      {hasText && (
        <div className="absolute inset-x-0 bottom-0 p-4 pb-7 text-white sm:p-6 sm:pb-8">
          {banner.title && (
            <h3 className="text-lg font-black leading-tight drop-shadow-sm sm:text-2xl md:text-[26px]">
              {banner.title}
            </h3>
          )}
          {banner.subtitle && (
            <p className="mt-1 line-clamp-1 max-w-[90%] text-xs text-white/90 sm:text-sm">
              {banner.subtitle}
            </p>
          )}
          {href && (
            <span
              className="
                mt-2.5 inline-flex items-center gap-1 rounded-full
                bg-action-500 px-3.5 py-1.5 text-[12px] font-black text-white
                shadow-lg sm:text-[13px]
              "
            >
              اعرض التفاصيل
              <ArrowLeft size={14} strokeWidth={2.5} />
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (href) {
    // النقرة تُسجَّل متزامنة قبل فتح الوجهة.
    const onClick = () => recordClick(banner.id);
    const isExternal = /^https?:\/\//i.test(href);
    if (isExternal) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClick}
          className="block w-full shrink-0"
        >
          {content}
        </a>
      );
    }
    return (
      <Link href={href} prefetch={false} onClick={onClick} className="block w-full shrink-0">
        {content}
      </Link>
    );
  }

  return content;
}
