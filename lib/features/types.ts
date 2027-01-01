import type { Timestamp } from "firebase/firestore";

/**
 * Feature Flags System
 *
 * الفلسفة: نُريد القدرة على تشغيل/إيقاف ميزات كاملة بدون redeploy.
 * كل flag هو وثيقة في `featureFlags/{key}` يحوي `enabled: boolean`.
 *
 * الاستخدام:
 *  - في الـUI: `useFeatureFlag("wallet")` → boolean
 *  - في API: نفس المنطق server-side للحماية المزدوجة
 *  - في rules: نقرأ الـflag قبل السماح بعمليات حساسة
 *
 * عند `enabled=false`:
 *  - الـUI لا يعرض الميزة (الأزرار/الصفحات/...) - كأنها غير موجودة
 *  - الـAPI ترفض الكتابات (طبقة حماية ثانية)
 *  - الـrules ترفض writes (طبقة حماية ثالثة)
 *
 * هذا يعطينا 3 طبقات دفاع، يكفي إغلاق flag واحد لإيقاف ميزة بالكامل.
 */

/**
 * القائمة المعتمدة في contracts/bratsho_contracts.json (featureFlags)، وتطابقها يُفحص في
 * tests/features. اسم غير موجود هنا يرفضه الخادم بخطأ «Unknown flag».
 */
export const FEATURE_FLAGS = {
  WALLET: "wallet",
  REFERRALS: "referrals",
  VIP: "vip",
  BOOSTS: "boosts",
  /** اشتراك توثيق المعارض (paid). flag منفصل عن wallet لأن مدفوعات
   *  التوثيق قد تكون أحياناً منفصلة (admin manually verifies). */
  VERIFICATION_PAID: "verification_paid",
  /** قصص المعارض (Stories) في الصفحة الرئيسية. */
  STORIES: "stories",
  /** خدمة الساحبات/السطحة. */
  TOW_SERVICE: "tow_service",
  /** التسجيل الجديد — عند الإيقاف يُمنع إنشاء حسابات جديدة. */
  REGISTRATION: "registration",
  /** بانرات الصفحة الرئيسية. */
  BANNERS: "banners",
  /** سوق الجمعة — حدث أسبوعي يفتح يوم الجمعة فقط. */
  FRIDAY_MARKET: "friday_market",
  /** وضع الصيانة — عند التفعيل يُغلق التطبيق للزوّار (يبقى للأدمن). */
  MAINTENANCE: "maintenance",
  /** قسم المعارض والتجّار الموثّقين في الصفحة الرئيسية. */
  DEALERS: "dealers",
  /** التعليقات على الإعلانات. */
  COMMENTS: "comments",
  /** الدردشة/مراسلة البائعين. */
  CHAT: "chat",
  /** نظام الإعجاب (👍) على الإعلانات. */
  LIKES: "likes",
  /** نظام متابعة المعارض. */
  FOLLOWS: "follows",
  /** مفاتيح يتحكم بها التطبيق من لوحته؛ الموقع يحفظها فقط. */
  CAR_SCAN: "car_scan",
  NEARBY_GEO_QUERY: "nearby_geo_query",
  REELS: "reels",
  OTP_VIA_PROVIDER: "otp_via_provider",
  VEHICLE_AUCTION_HISTORY: "vehicle_auction_history",
  WHATSAPP_LOGIN: "whatsapp_login",
  LISTING_VIDEO: "listingVideo",
  MULTI_COUNTRY: "multiCountry",
  VOICE_VIDEO_CALLS: "voiceVideoCalls",
  GLOBALVIN_REPORTS: "globalvin_reports",
  REAL_ESTATE: "real_estate",
  ELECTRONICS: "electronics",
  UNIFIED_MERCHANT: "unified_merchant",
  MERCHANT_DASHBOARD: "merchant_dashboard",
  TRUSTED_STORES: "trusted_stores",
  PARTS_STORES: "parts_stores",
  DELIVERY: "delivery",
} as const;

export type FeatureFlagKey = (typeof FEATURE_FLAGS)[keyof typeof FEATURE_FLAGS];

export const ALL_FEATURE_FLAGS: FeatureFlagKey[] = Object.values(FEATURE_FLAGS);

/** Metadata لكل flag للعرض في UI الإدارة. */
export const FLAG_METADATA: Record<
  FeatureFlagKey,
  {
    label: string;
    description: string;
    icon?: string;
    /** افتراضي عند عدم وجود الـdoc (للأمان: غالباً false). */
    defaultEnabled: boolean;
  }
> = {
  wallet: {
    label: "نظام المحفظة",
    description: "تفعيل المحفظة + الرصيد + المعاملات لكل المستخدمين",
    defaultEnabled: false,
  },
  referrals: {
    label: "نظام الإحالات",
    description: "روابط الدعوة + مكافآت 10 BC لكل طرف",
    defaultEnabled: false,
  },
  vip: {
    label: "حسابات VIP",
    description: "اشتراكات VIP الخاصة + ميزاتها",
    defaultEnabled: false,
  },
  boosts: {
    label: "تعزيز الإعلانات",
    description: "Boost سريع للإعلانات بـBC",
    defaultEnabled: false,
  },
  verification_paid: {
    label: "اشتراكات توثيق المعارض",
    description: "اشتراك شهري مدفوع للتوثيق (200 BC شهرياً)",
    defaultEnabled: false,
  },
  stories: {
    label: "قصص المعارض",
    description: "شريط القصص في أعلى الصفحة الرئيسية",
    defaultEnabled: true,
  },
  tow_service: {
    label: "خدمة الساحبات",
    description: "قسم وزر خدمة السطحة/الساحبات",
    defaultEnabled: true,
  },
  registration: {
    label: "التسجيل الجديد",
    description: "السماح بإنشاء حسابات جديدة (الإيقاف يمنع التسجيل الجديد فقط)",
    defaultEnabled: true,
  },
  banners: {
    label: "بانرات الصفحة الرئيسية",
    description: "عرض شريط البانرات الإعلانية في الواجهة",
    defaultEnabled: true,
  },
  friday_market: {
    label: "منشورات المجتمع",
    description: "حدث أسبوعي يفتح يوم الجمعة فقط للنشر السريع + بانر الصفحة الرئيسية",
    defaultEnabled: true,
  },
  maintenance: {
    label: "وضع الصيانة",
    description: "إغلاق التطبيق مؤقتاً للزوّار (يبقى متاحاً للأدمن فقط)",
    defaultEnabled: false,
  },
  dealers: {
    label: "قسم المعارض",
    description: "عرض المعارض والتجّار الموثّقين في الصفحة الرئيسية",
    defaultEnabled: true,
  },
  comments: {
    label: "التعليقات",
    description: "السماح بالتعليق على الإعلانات",
    defaultEnabled: true,
  },
  chat: {
    label: "الدردشة",
    description: "مراسلة البائعين عبر المحادثات",
    defaultEnabled: true,
  },
  likes: {
    label: "نظام الإعجاب 👍",
    description: "زر الإعجاب على الإعلانات في التطبيق والموقع",
    defaultEnabled: true,
  },
  follows: {
    label: "نظام المتابعة",
    description: "متابعة المعارض وعدّاد المتابعين",
    defaultEnabled: true,
  },
  car_scan: {
    label: "فحص السيارة بالكاميرا",
    description: "مدخل الفحص في رئيسية التطبيق",
    defaultEnabled: false,
  },
  nearby_geo_query: {
    label: "بحث الخدمات القريبة بالنطاق",
    description: "يجلب «خدمات قريبة» في التطبيق حسب المسافة من الخادم",
    defaultEnabled: false,
  },
  reels: {
    label: "الريلز",
    description: "إظهار الريلز لكل مستخدمي التطبيق",
    defaultEnabled: false,
  },
  otp_via_provider: {
    label: "رمز الدخول عبر رسالة SMS",
    description: "إرسال رمز الدخول عبر مزوّد الرسائل الليبي",
    defaultEnabled: false,
  },
  vehicle_auction_history: {
    label: "سجل مزادات Copart وIAAI",
    description: "تقارير المزادات لكل مستخدمي التطبيق",
    defaultEnabled: false,
  },
  whatsapp_login: {
    label: "زر الدخول عبر واتساب",
    description: "يظهر في شاشة الدخول. يحتاج «رمز الدخول عبر رسالة SMS»، ورقم واتساب حقيقياً قبل فتحه للعملاء",
    defaultEnabled: false,
  },
  listingVideo: {
    label: "فيديو الإعلان",
    description: "رفع فيديو مع الإعلان ومشاهدته في التطبيق",
    defaultEnabled: false,
  },
  multiCountry: {
    label: "تعدد الدول",
    description: "اختيار الدولة وترشيح الإعلانات حسبها في التطبيق",
    defaultEnabled: false,
  },
  voiceVideoCalls: {
    label: "المكالمات الصوتية والمرئية",
    description: "لكل المستخدمين؛ عند الإيقاف تبقى للمختبرين فقط",
    defaultEnabled: false,
  },
  globalvin_reports: {
    label: "تقارير Carfax وAutoCheck",
    description: "طلب التقارير لكل المستخدمين؛ فريق الإدارة يراها دائماً",
    defaultEnabled: false,
  },
  real_estate: {
    label: "قسم العقارات",
    description: "بيع وإيجار العقارات في التطبيق والموقع",
    defaultEnabled: false,
  },
  electronics: {
    label: "قسم الإلكترونيات",
    description: "بيع وشراء الإلكترونيات في التطبيق والموقع",
    defaultEnabled: false,
  },
  unified_merchant: {
    label: "المتجر الموحّد",
    description: "صفحة واحدة لكل أقسام التاجر في التطبيق والموقع",
    defaultEnabled: false,
  },
  merchant_dashboard: {
    label: "لوحة التاجر",
    description: "لوحة «متجري»: ما ينتظر التاجر وأداء إعلاناته وإدارتها (تحتاج المتجر الموحّد)",
    defaultEnabled: false,
  },
  trusted_stores: {
    label: "المتاجر الموثوقة",
    description: "قسم المعارض والمكاتب والمتاجر الموثّقة في الرئيسية، ويحلّ محلّ صف المعارض (يراه المشرفون قبل فتحه)",
    defaultEnabled: false,
  },
  parts_stores: {
    label: "محلات قطع الغيار",
    description: "محلات بمخزونها الخاص في التطبيق والموقع (تراها الإدارة ومحلات التجربة قبل فتحها)",
    defaultEnabled: false,
  },
  delivery: {
    label: "توصيل براتشو",
    description: "طلبات التوصيل والسائقون في التطبيق والموقع (تراها الإدارة وحسابات التجربة قبل فتحها)",
    defaultEnabled: false,
  },
};

/** بنية وثيقة flag في Firestore. */
export interface FeatureFlagDoc {
  key: FeatureFlagKey;
  enabled: boolean;
  updatedBy?: string;
  updatedByEmail?: string;
  updatedAt?: Timestamp | null;
  /** ملاحظات اختيارية من الأدمن (مثلاً "أُغلق مؤقتاً للصيانة"). */
  note?: string;
}
