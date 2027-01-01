"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";

import { BrowseByBrand } from "@/components/browse-by-brand";
import { CTASection } from "@/components/cta-section";
import { ExploreCategories } from "@/components/explore-categories";
import { FeaturedNearYou } from "@/components/featured-near-you";
import { FridayMarketBanner } from "@/components/friday-market/friday-market-banner";
import { HomepageBannersCarousel } from "@/components/homepage-banners-carousel";
import { DynamicCategorySections, LatestCarsSection, prefetchCategoryRows } from "@/components/home-sections/dynamic-category-sections";
import { MostSavedSection } from "@/components/most-saved-section";
import { MostViewedSection } from "@/components/most-viewed-section";
import { PlatformStats } from "@/components/platform-stats";
import { RealEstateCTA } from "@/components/real-estate/home-cta";
import { RecentlyViewedSection } from "@/components/recently-viewed-section";
import { SearchHero } from "@/components/search-hero";
import { SiteFooter } from "@/components/site-footer";
import { SponsoredSpotlight } from "@/components/sponsored-spotlight";
import { StoriesRow } from "@/components/stories/stories-row";
import { TowTrucksCTA } from "@/components/tow-trucks-cta";
import { VerifiedDealersRow } from "@/components/verified-dealers-row";
import { usePublicHomepageConfig } from "@/hooks/use-public-homepage-config";
import { useFeatureFlag } from "@/hooks/features/use-feature-flag";
import { useAuth } from "@/contexts/AuthContext";
import { useTrustedStores } from "@/hooks/use-trusted-stores";
import { webLayout, type WebLayout, type WebSectionKey } from "@/lib/home-layout";

/** يُحمَّل كوده فقط حين يكون القسم مفتوحاً (أو للأدمن)، فلا يثقل الصفحة على البقية. */
const ElectronicsHomeSection = dynamic(
  () => import("@/components/electronics/home-section").then((m) => m.ElectronicsHomeSection),
  { ssr: false }
);

const TrustedStoresHomeSection = dynamic(
  () => import("@/components/trusted-stores/home-section").then((m) => m.TrustedStoresHomeSection),
  { ssr: false }
);

const DeliveryCTA = dynamic(() => import("@/components/delivery/home-card").then((m) => m.DeliveryCTA), { ssr: false });

/** أقصى انتظار لترتيب الأدمن قبل عرض الترتيب الافتراضي. */
const LAYOUT_WAIT_MS = 1500;

/**
 * الصفحة الرئيسية — ترتيب الأقسام وإخفاؤها من لوحة الأدمن
 * («الصفحة الرئيسية» ← «ترتيب الأقسام»)، والافتراضي في lib/home-layout.ts.
 *
 * يُرسم البحث فوراً (وعلى السيرفر)، وتنتظر بقية الأقسام ترتيب الأدمن ثم يثبت
 * الترتيب طوال الزيارة، فلا تتحرّك الأقسام أمام الزائر. هذا الانتظار يُبقي أيضاً
 * رندر السيرفر والعميل متطابقين (تفادي #310/#418).
 */
export function HomePage({ links }: { links?: ReactNode }) {
  const { config, banners, loading: configLoading } = usePublicHomepageConfig();

  const [layout, setLayout] = useState<WebLayout | null>(null);
  useEffect(() => {
    if (!configLoading) setLayout((current) => current ?? webLayout(config));
  }, [config, configLoading]);
  useEffect(() => {
    prefetchCategoryRows(); // بالتوازي مع قراءة الترتيب
    const timer = setTimeout(() => setLayout((current) => current ?? webLayout({})), LAYOUT_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  // مفاتيح التحكّم من لوحة الأدمن (Feature Flags) — تشغيل/إيقاف فوري.
  const storiesOn = useFeatureFlag("stories");
  const towOn = useFeatureFlag("tow_service");
  const realEstateOn = useFeatureFlag("real_estate");
  const electronicsFlag = useFeatureFlag("electronics");
  const electronicsOn = useAuth().isAdmin || electronicsFlag; // الأدمن يراه قبل فتحه
  const bannersOn = useFeatureFlag("banners");
  const trusted = useTrustedStores();

  const sections: Record<WebSectionKey, ReactNode> = {
    banners: bannersOn && <HomepageBannersCarousel banners={banners} loading={configLoading} />,
    search: <SearchHero />,
    trustedStores: trusted.open && <TrustedStoresHomeSection activities={trusted.activities} />,
    cars: <LatestCarsSection />,
    friday: <FridayMarketBanner />,
    sponsored: <SponsoredSpotlight />,
    categories: <ExploreCategories />,
    realEstate: realEstateOn && <RealEstateCTA />,
    electronics: electronicsOn && <ElectronicsHomeSection />,
    stories: storiesOn && <StoriesRow />,
    recent: <RecentlyViewedSection />,
    brands: <BrowseByBrand />,
    featured: <FeaturedNearYou />,
    viewed: <MostViewedSection />,
    saved: <MostSavedSection />,
    dealers: trusted.open !== true && <VerifiedDealersRow />, // المفتوح يشمل المعارض
    tow: towOn && <TowTrucksCTA />,
    delivery: <DeliveryCTA />,
    more: <DynamicCategorySections />,
    stats: <PlatformStats />,
  };
  const shown: WebSectionKey[] = layout
    ? layout.order.filter((key) => !layout.hidden.has(key))
    : ["search"];

  return (
    <>
      {shown.map((key) => (
        <Fragment key={key}>{sections[key]}</Fragment>
      ))}
      {/* يحجز شاشة واحدة حتى تصل الأقسام، فلا تقفز الثوابت السفلية أمام الزائر. */}
      {!layout && <div aria-hidden="true" className="min-h-screen" />}

      {/* ===== الثوابت السفلية ===== */}
      {links}
      <CTASection />
      <SiteFooter />
    </>
  );
}
