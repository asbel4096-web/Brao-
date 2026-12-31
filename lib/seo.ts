/**
 * إعدادات SEO المركزية لـ Bratsho Car (كود نقيّ بلا Firebase).
 *
 * SITE_URL هو النطاق الأساسي الوحيد. bratshocar.com يحوّل إلى www، فالروابط القياسية تبدأ بـ www.
 * NEXT_PUBLIC_SITE_URL يغيّره، ما عدا نطاقات vercel.app: كانت تجعل الموقع يقول لجوجل إن نسخته
 * الأصلية على brao-chi.vercel.app.
 */
const PRODUCTION_URL = "https://www.bratshocar.com";

export function resolveSiteUrl(env: string | undefined): string {
  const url = (env ?? "").trim().replace(/\/+$/, "");
  if (!url || /\.vercel\.app$/i.test(url) || url === "https://bratshocar.com") return PRODUCTION_URL;
  return url;
}

export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export const SITE_NAME = "براتشو كار";
export const SITE_NAME_EN = "Bratsho Car";

export const DEFAULT_TITLE = "براتشو كار | سيارات للبيع وقطع غيار وخدمات في ليبيا";
export const DEFAULT_DESCRIPTION =
  "براتشو كار (Bratsho Car) سوق ليبي لبيع وشراء السيارات الجديدة والمستعملة وقطع الغيار وخدمات السيارات في طرابلس وكل مدن ليبيا.";

/** الصورة الافتراضية للمشاركة (شعار/بانر). */
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.png`;

/** المدن التي لها صفحة. slug إنجليزي → الاسم كما يُخزَّن في الإعلان. */
export const SEO_CITIES: { slug: string; ar: string }[] = [
  { slug: "tripoli", ar: "طرابلس" },
  { slug: "benghazi", ar: "بنغازي" },
  { slug: "misrata", ar: "مصراتة" },
  { slug: "zawiya", ar: "الزاوية" },
  { slug: "sebha", ar: "سبها" },
  { slug: "khoms", ar: "الخمس" },
  { slug: "zliten", ar: "زليتن" },
  { slug: "sabratha", ar: "صبراتة" },
  { slug: "sorman", ar: "صرمان" },
  { slug: "zuwara", ar: "زوارة" },
  { slug: "gharyan", ar: "غريان" },
  { slug: "tarhuna", ar: "ترهونة" },
  { slug: "bani-walid", ar: "بني وليد" },
  { slug: "sirte", ar: "سرت" },
  { slug: "ajdabiya", ar: "أجدابيا" },
  { slug: "bayda", ar: "البيضاء" },
  { slug: "derna", ar: "درنة" },
  { slug: "tobruk", ar: "طبرق" },
  { slug: "janzour", ar: "جنزور" },
  { slug: "tajoura", ar: "تاجوراء" },
];

export function citySlugToAr(slug: string): string | null {
  return SEO_CITIES.find((c) => c.slug === slug)?.ar || null;
}

export function cityArToSlug(ar: string): string | null {
  return SEO_CITIES.find((c) => c.ar === ar)?.slug || null;
}

/** يختصر نصاً لوصف meta (≤160 حرفاً). */
export function truncateDescription(text: string, max = 160): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + "…";
}

/** وسوم صفحة عامة: عنوان ووصف ورابط قياسي ومشاركة. index=false يبقي الروابط متبوعة. */
export function pageMetadata(p: { title: string; description: string; path: string; image?: string; index?: boolean; type?: "website" | "article" }) {
  const url = `${SITE_URL}${p.path === "/" ? "" : p.path}`;
  const description = truncateDescription(p.description);
  const title = p.title.includes(SITE_NAME) ? p.title : `${p.title} | ${SITE_NAME}`;
  const image = p.image ?? DEFAULT_OG_IMAGE;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url || SITE_URL },
    openGraph: { type: p.type ?? "website", siteName: SITE_NAME, title, description, url, locale: "ar_LY", images: [{ url: image, alt: p.title }] },
    twitter: { card: "summary_large_image" as const, title, description, images: [image] },
    ...(p.index === false && { robots: { index: false, follow: true } }),
  };
}
