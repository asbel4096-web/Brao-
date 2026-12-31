/**
 * ما يجوز أن يراه Microsoft Clarity. دوال نقية بلا متصفح كي تُختبر وحدها.
 *
 * القاعدة: كل صفحة أو معامل رابط غير مذكور هنا لا يُسجَّل. صفحة جديدة تبقى خارج
 * التسجيل حتى تُضاف عمداً.
 */

/** صفحات عامة تُسجَّل بمسارها وما تحته. */
const PUBLIC_SECTIONS = [
  "/listings", "/categories", "/cars", "/spare-parts", "/car-services", "/guides", "/add-listing", "/traders", "/store", "/service-providers",
  "/tow-trucks", "/real-estate", "/electronics", "/friday-market", "/reels/watch", "/pricing",
  "/download", "/privacy", "/terms", "/p",
];
/** استثناءات خاصة بصاحبها داخل الأقسام العامة. */
const PRIVATE_SECTIONS = [
  "/service-providers/edit", "/friday-market/create-post", "/real-estate/mine", "/real-estate/card",
  "/real-estate/business", "/real-estate/edit", "/real-estate/favorites",
  "/real-estate/requests", "/real-estate/package", "/real-estate/projects/new", "/real-estate/projects/edit",
  "/electronics/mine", "/electronics/my-store", "/electronics/edit", "/electronics/favorites", "/electronics/stats", "/electronics/deals",
];
/** معاملات مغلقة القيم أو أرقام فلاتر. نص البحث (q) ورمز الإحالة (ref) ليسا منها. */
const SAFE_PARAMS = new Set([
  "category", "sub", "brand", "city", "cities", "sort", "min", "max", "traits", "purpose", "type", "period",
  "fbclid", "gclid", "msclkid", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term",
]);

const within = (path: string, sections: string[]) => sections.some((s) => path === s || path.startsWith(`${s}/`));
/** سبعة أرقام متتالية فأكثر، لاتينية أو عربية، ولو فصلتها مسافات أو شرطات. */
export const hasPhone = (text: string) => /[\d٠-٩۰-۹]{7,}/.test(text.replace(/[\s+().-]/g, ""));

/** رقم هاتف أو بريد وصل إلى قيمة معامل مسموح. */
const looksPersonal = (value: string) => /@/.test(value) || hasPhone(value);
const CLICK_IDS = new Set(["fbclid", "gclid", "msclkid"]);

export function isRecordable(url: URL): boolean {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const publicPath = path === "/" || path.startsWith("/@") || within(path, PUBLIC_SECTIONS);
  if (!publicPath || within(path, PRIVATE_SECTIONS)) return false;
  return [...url.searchParams].every(([key, value]) => SAFE_PARAMS.has(key) && (CLICK_IDS.has(key) || !looksPersonal(value)));
}

/**
 * الرابط كما يجوز أن يقرأه Clarity عند الضغط. Clarity يرسل رابط العنصر المضغوط كاملاً
 * حتى لو كان نصه مخفياً، فيخرج معه رقم البائع في tel: وwa.me. null = لا حاجة لتغيير.
 */
export function redactLink(href: string, origin: string): string | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return "about:blank";
  }
  if (url.origin === origin) return isRecordable(url) ? null : `${origin}/hidden`;
  if (url.protocol === "https:" || url.protocol === "http:") return `${url.origin}/`;
  return url.protocol;
}

/** أسماء الأحداث كلها. مغلقة، بلا خصائص: لا مكان لبيانات شخصية فيها. */
export type ClarityEvent =
  | "home_open" | "services_open" | "real_estate_open" | "electronics_open"
  | "listing_view" | "listing_image_click" | "phone_click" | "whatsapp_open"
  | "search_used" | "filter_used" | "ad_started" | "ad_published" | "favorite_added" | "dealer_followed";

/** أحداث نظام براتشو الداخلي التي لها مقابل في Clarity. المعاملات (رقم الإعلان مثلاً) لا تُنقل. */
export const FROM_TRACK: Readonly<Record<string, ClarityEvent>> = {
  search_performed: "search_used",
  listing_filter: "filter_used",
  ad_published: "ad_published",
  favorite_added: "favorite_added",
};

const SERVICE_CATEGORIES = new Set(["mobile-mechanic", "tow-truck", "bodywork", "workshops", "auto-electric", "vehicle-services"]);

/**
 * الحدث الذي يعنيه فتح الصفحة نفسها، أو null. مشاهدة الإعلان وبدء الإضافة من هنا لا من
 * FROM_TRACK: من يدخل من رابط خارجي تُسجَّل صفحته هناك قبل أن يجهز Clarity فيضيع الحدث.
 */
export function sectionEvent(url: URL): ClarityEvent | null {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const category = path === "/listings" ? url.searchParams.get("category") ?? "" : "";
  if (path === "/") return "home_open";
  if (path === "/add-listing") return "ad_started";
  if (/^\/listings\/[^/]+$/.test(path)) return "listing_view";
  if (within(path, ["/service-providers", "/tow-trucks", "/car-services"]) || SERVICE_CATEGORIES.has(category)) return "services_open";
  if (within(path, ["/real-estate"])) return "real_estate_open";
  if (within(path, ["/electronics"]) || category === "electronics") return "electronics_open";
  return null;
}

/** حدث التواصل لرابط مضغوط. مشاركة إعلان عبر wa.me/?text= ليست تواصلاً مع بائع. */
export function contactEvent(href: string): ClarityEvent | null {
  if (/^tel:/i.test(href)) return "phone_click";
  return /^https:\/\/(wa\.me\/\d|api\.whatsapp\.com\/send\/?\?phone=)/i.test(href) ? "whatsapp_open" : null;
}
