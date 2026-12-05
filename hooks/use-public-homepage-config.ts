"use client";

import { useEffect, useRef, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  DEFAULT_HOMEPAGE_CONFIG,
  type HomepageConfig,
} from "@/lib/cms/types";
import {
  normalizeBanner,
  selectVisible,
  type VisibleBanner,
} from "@/lib/banners/banner-model";
import { useViewerCountry } from "@/hooks/use-viewer-country";

/**
 * Hook عام (public-side) لقراءة إعدادات الصفحة الرئيسية + البنرات.
 *
 * - One-shot read (لا realtime)
 * - cache في sessionStorage لمدة دقيقتين: كل البنرات بعد normalizeBanner وقبل أي فلترة
 * - الظاهر = selectVisible(…, "web_home", دولة الزائر): قاعدة التطبيق نفسها (منشور، داخل
 *   نافذته، المكان والدولة مطابقان، وله صورة) مع الترتيب حسب order ثم المعرّف.
 *   يُعاد حسابه كل دقيقة (البداية والنهاية المجدولتان دون إعادة تحميل) وعند تغيّر الدولة.
 * - الفلترة client-side لتجنّب الحاجة لـcomposite index في Firestore (where + orderBy)
 * - يُرجِع الإعدادات الافتراضية لو الـdoc غير موجود
 *
 * تكلفة Firestore:
 *  - 1 read للـconfig
 *  - N reads للبنرات (عادة 1-5)
 *  → ~6 reads أول مرة، 0 reads داخل cache window
 */

// v2: البنرات مطبَّعة وغير مفلترة. نسخة v1 كانت مفلترة بالقاعدة القديمة فلا تُقرأ.
const CACHE_KEY = "bratsho:homepage-config:v2";
const CACHE_TTL_MS = 2 * 60 * 1000;
const RECHECK_MS = 60 * 1000;

interface CachedData {
  config: HomepageConfig;
  banners: VisibleBanner[];
  ts: number;
}

function loadCache(): CachedData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedData;
    if (!Array.isArray(parsed?.banners)) return null;
    if (Date.now() - parsed.ts > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCache(data: Omit<CachedData, "ts">) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ ...data, ts: Date.now() })
    );
  } catch {
    /* تجاهل - sessionStorage قد يكون ممتلئاً أو معطّلاً */
  }
}

const visibleNow = (all: VisibleBanner[], country: string) =>
  selectVisible(all, Date.now(), "web_home", country);

const sameList = (a: VisibleBanner[], b: VisibleBanner[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

export function usePublicHomepageConfig() {
  // مهم: نبدأ دائماً بالافتراضي على السيرفر *و* أول رندر للعميل،
  // كي يتطابق رندر الخادم مع رندر الـhydration (تفادي React #310).
  // الـcache يُقرأ لاحقاً داخل useEffect (بعد الـhydration).
  const [config, setConfig] = useState<HomepageConfig>(
    DEFAULT_HOMEPAGE_CONFIG
  );
  // كل البنرات المطبَّعة، والظاهر منها الآن.
  const [all, setAll] = useState<VisibleBanner[]>([]);
  const [banners, setBanners] = useState<VisibleBanner[]>([]);
  const [loading, setLoading] = useState(true);

  const { display: country } = useViewerCountry();
  const countryRef = useRef(country);
  useEffect(() => {
    countryRef.current = country;
  }, [country]);

  useEffect(() => {
    let cancelled = false;

    // الظاهر يُحسب مع البيانات في الرندر نفسه (لا إطار فارغ بين الـSkeleton والشريط).
    const show = (nextConfig: HomepageConfig, nextAll: VisibleBanner[]) => {
      setConfig(nextConfig);
      setAll(nextAll);
      setBanners(visibleNow(nextAll, countryRef.current));
      setLoading(false);
    };

    // 1) محاولة استخدام الـcache (بعد الـhydration فقط - آمن الآن).
    const cached = loadCache();
    if (cached) {
      show(cached.config, cached.banners);
      return; // cache صالح، لا نقرأ من Firestore
    }

    (async () => {
      try {
        // قراءة بالتوازي. ملاحظة: لا نستخدم where+orderBy معاً
        // لتجنّب الحاجة لـcomposite index في Firestore. نجلب كل البنرات
        // ونفلتر+نُرتّب client-side (العدد عادة < 10، التكلفة لا تُذكر).
        const [configSnap, bannersSnap] = await Promise.all([
          getDoc(doc(db, "homepageConfig", "main")),
          getDocs(collection(db, "homepageConfig", "main", "banners")),
        ]);

        if (cancelled) return;

        const nextConfig: HomepageConfig = configSnap.exists()
          ? { ...DEFAULT_HOMEPAGE_CONFIG, ...(configSnap.data() as any) }
          : DEFAULT_HOMEPAGE_CONFIG;

        const nextAll = bannersSnap.docs.map((d) =>
          normalizeBanner(d.id, d.data())
        );

        show(nextConfig, nextAll);
        saveCache({ config: nextConfig, banners: nextAll });
      } catch (err: any) {
        if (cancelled) return;
        // eslint-disable-next-line no-console
        console.warn("[homepage-config] read failed:", err?.code);
        // عند الفشل، نستخدم defaults (لا نُفشل الصفحة الرئيسية)
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // كل دقيقة وعند تغيّر الدولة؛ بلا رندر إن لم يتغير الظاهر.
  useEffect(() => {
    // قبل البيانات لا شيء يُحسب: show() حسبت الظاهر، وحساب هنا بقائمة فارغة يمسحه في الرندر نفسه.
    if (all.length === 0) return;
    const recompute = () => {
      const next = visibleNow(all, country);
      setBanners((prev) => (sameList(prev, next) ? prev : next));
    };
    recompute();
    const id = setInterval(recompute, RECHECK_MS);
    return () => clearInterval(id);
  }, [all, country]);

  return { config, banners, loading };
}
