/** أقسام الصفحة الرئيسية للموقع، وترتيبها الافتراضي. الأسفل (CTA + الفوتر) ثابت خارج القائمة. */
export const WEB_SECTIONS = [
  { key: "banners", label: "البانر الإعلاني" },
  { key: "search", label: "البحث" },
  { key: "trustedStores", label: "المتاجر الموثوقة" },
  { key: "cars", label: "أحدث السيارات" },
  { key: "friday", label: "منشورات المجتمع" },
  { key: "sponsored", label: "الإعلان الممول" },
  { key: "categories", label: "استكشف الأقسام" },
  { key: "realEstate", label: "العقارات" },
  { key: "electronics", label: "الإلكترونيات" },
  { key: "stories", label: "القصص" },
  { key: "recent", label: "شاهدت مؤخراً" },
  { key: "brands", label: "تصفّح حسب الماركة" },
  { key: "featured", label: "سيارات مميزة قريبة منك" },
  { key: "viewed", label: "الأكثر مشاهدة" },
  { key: "saved", label: "الأكثر حفظاً" },
  { key: "dealers", label: "المعارض المميزة" },
  { key: "tow", label: "تعطّلت سيارتك؟ (الساحبات)" },
  { key: "delivery", label: "توصيل براتشو" },
  { key: "more", label: "أحدث الإعلانات لبقية الأقسام" },
  { key: "stats", label: "إحصائيات المنصّة" },
] as const;

export type WebSectionKey = (typeof WEB_SECTIONS)[number]["key"];

/** البحث يُنقل ولا يُخفى. */
export const ALWAYS_SHOWN: WebSectionKey = "search";

export interface WebLayout {
  order: WebSectionKey[];
  hidden: Set<WebSectionKey>;
}

interface SavedLayout {
  webOrder?: string[];
  webHidden?: string[];
  /** الإعدادات القديمة: تقرّر ظهور البانر فقط، إلى أن تُحفظ القائمة الجديدة. */
  sectionsOrder?: string[];
  enabledSections?: string[];
}

const KEYS = WEB_SECTIONS.map((s) => s.key);
const known = (v: unknown): WebSectionKey[] =>
  Array.isArray(v)
    ? Array.from(new Set(v)).filter((k): k is WebSectionKey => (KEYS as unknown[]).includes(k))
    : [];

/** الترتيب المحفوظ كما هو؛ القسم الناقص منه يلي أقرب قسم يسبقه في الترتيب الافتراضي. */
export function webLayout(saved: SavedLayout): WebLayout {
  const order = known(saved.webOrder);
  KEYS.forEach((key, i) => {
    if (order.includes(key)) return;
    order.splice(i === 0 ? 0 : order.indexOf(KEYS[i - 1]) + 1, 0, key);
  });

  const hidden = new Set(known(saved.webHidden));
  if (!Array.isArray(saved.webHidden)) {
    const off = (list?: string[]) => Array.isArray(list) && !list.includes("banners");
    if (off(saved.sectionsOrder) || off(saved.enabledSections)) hidden.add("banners");
  }
  hidden.delete(ALWAYS_SHOWN);
  return { order, hidden };
}

/** ينقل المفتاح خطوة واحدة؛ لا شيء يتغيّر عند الطرفين. */
export function moveKey<K extends string>(order: K[], key: K, step: 1 | -1): K[] {
  const from = order.indexOf(key);
  const to = from + step;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export function toggleKey<K extends string>(hidden: K[], key: K): K[] {
  if (key === ALWAYS_SHOWN) return hidden;
  return hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
}

/** أقسام رئيسية التطبيق (kHomeSections في التطبيق) بترتيبها الافتراضي. */
const APP_LABELS: Record<string, string> = {
  stories: "القصص",
  trusted_stores: "المتاجر الموثوقة",
  banner_strip: "الشريط الإعلاني",
  friday: "بانر منشورات المجتمع",
  sponsored: "إعلانات ممولة",
  services: "الخدمات القريبة",
  banner_mid: "البانر المتوسط",
  dealers: "المعارض الموثّقة",
  tow: "تعطّلت سيارتك؟",
  delivery: "توصيل براتشو",
  brands: "تصفّح حسب الماركة",
  cars: "أحدث السيارات",
  featured: "السيارات المميّزة",
  categories: "أحدث الأقسام",
};
const APP_KEYS = Object.keys(APP_LABELS);

export interface AppSection {
  id: string;
  label: string;
  visible: boolean;
}

interface AppNode {
  id: string;
  slug?: string;
  name?: string;
  order?: number;
  active?: boolean;
}

/** عقد التطبيق بالترتيب الذي يعرضها به. */
export function appSections(nodes: AppNode[]): AppSection[] {
  const rank = (n: AppNode) => {
    const i = APP_KEYS.indexOf(n.slug ?? "");
    return i < 0 ? APP_KEYS.length : i;
  };
  return [...nodes]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || rank(a) - rank(b))
    .map((n) => ({
      id: n.id,
      label: APP_LABELS[n.slug ?? ""] ?? n.name ?? n.slug ?? n.id,
      visible: n.active !== false,
    }));
}
