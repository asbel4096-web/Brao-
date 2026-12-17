export const libyaCities = [
  "طرابلس", "بنغازي", "مصراتة", "الزاوية", "زليتن", "سبها", "الخمس", "سرت",
  "البيضاء", "درنة", "طبرق", "أجدابيا", "غريان", "صبراتة", "صرمان", "ترهونة",
  "الجفارة", "بني وليد", "الكفرة", "نالوت", "يفرن", "غات", "أوباري", "مرزق",
  "هون", "ودان", "سوكنة", "المرج", "شحات", "القيقب", "رأس لانوف", "البريقة",
  "راس اجدير", "زوارة", "العجيلات", "جنزور", "تاجوراء", "عين زارة",
  "قصر بن غشير", "السواني", "ورشفانة", "مسلاتة", "سلوق", "توكرة", "قمينس",
  "القلعة", "الأصابعة", "الرياينة", "مزدة", "العربان", "الجميل", "رقدالين", "الماية",
];

export interface SubcategoryDef {
  slug: string;
  name: string;
}

export interface CategoryDef {
  slug: string;
  name: string;
  icon: string;
  group: "vehicles" | "parts" | "services" | "special" | "equipment";
  /** الأقسام الفرعية (اختيارية). القيمة المخزَّنة في الإعلان هي الـslug. */
  subcategories?: SubcategoryDef[];
}

export const categories: CategoryDef[] = [
  { slug: "cars", name: "سيارات", icon: "Car", group: "vehicles" },
  { slug: "buses", name: "حافلات", icon: "Bus", group: "vehicles" },
  { slug: "trucks", name: "شاحنات", icon: "Truck", group: "vehicles" },
  { slug: "motorcycles", name: "دراجات نارية", icon: "Bike", group: "vehicles" },
  { slug: "bicycles", name: "دراجات هوائية", icon: "Bike", group: "vehicles" },
  { slug: "car-parts", name: "قطع غيار سيارات", icon: "Cog", group: "parts" },
  { slug: "truck-parts", name: "قطع غيار شاحنات", icon: "Cog", group: "parts" },
  { slug: "electric-parts", name: "قطع غيار كهربائية", icon: "Zap", group: "parts" },
  { slug: "used-parts", name: "قطع غيار مستعملة", icon: "Recycle", group: "parts" },
  {
    slug: "accessories",
    name: "كماليات سيارات",
    icon: "Sparkles",
    group: "parts",
    subcategories: [
      { slug: "screens", name: "شاشات" },
      { slug: "audio", name: "أنظمة صوت" },
      { slug: "seat-covers", name: "فرش وتنجيد" },
      { slug: "cameras-sensors", name: "كاميرات وحساسات" },
      { slug: "interior", name: "إكسسوارات داخلية" },
      { slug: "exterior", name: "إكسسوارات خارجية" },
      { slug: "other", name: "أخرى" },
    ],
  },
  { slug: "oils", name: "زيوت ومواد مضافة", icon: "Droplet", group: "parts" },
  { slug: "tires", name: "إطارات وجنوط", icon: "CircleDot", group: "parts" },
  { slug: "mobile-mechanic", name: "ميكانيكي متنقل", icon: "Wrench", group: "services" },
  { slug: "tow-truck", name: "ساحبة سيارات", icon: "Truck", group: "services" },
  { slug: "bodywork", name: "سمكرة وزواق", icon: "PaintBucket", group: "services" },
  { slug: "workshops", name: "ورش ميكانيكا", icon: "Settings", group: "services" },
  { slug: "auto-electric", name: "فني كهربائي سيارات", icon: "Plug", group: "services" },
  { slug: "accident-cars", name: "سيارات بها حوادث", icon: "ShieldAlert", group: "special" },
  { slug: "vehicle-services", name: "خدمات وتقارير المركبات", icon: "FileText", group: "special" },
  {
    slug: "heavy-machinery",
    name: "معدات ثقيلة وإنشائية",
    icon: "Construction",
    group: "equipment",
    subcategories: [
      { slug: "excavators", name: "حفارات" },
      { slug: "bulldozers", name: "بلدوزرات" },
      { slug: "wheel-loaders", name: "لوادر (شيولات)" },
      { slug: "cranes", name: "رافعات (كرينات)" },
      { slug: "road-equipment", name: "معدات طرق" },
      { slug: "concrete-equipment", name: "معدات خرسانة" },
      { slug: "other", name: "أخرى" },
    ],
  },
  {
    slug: "marine",
    name: "مركبات بحرية",
    icon: "Ship",
    group: "vehicles",
    subcategories: [
      { slug: "boats", name: "قوارب" },
      { slug: "jet-skis", name: "دراجات مائية" },
      { slug: "marine-engines", name: "محركات بحرية" },
      { slug: "fishing-boats", name: "قوارب صيد" },
      { slug: "other", name: "أخرى" },
    ],
  },
  {
    slug: "caravans-trailers",
    name: "كرفانات ومقطورات",
    icon: "Caravan",
    group: "vehicles",
    subcategories: [
      { slug: "motorhomes", name: "بيوت متنقلة" },
      { slug: "camping-caravans", name: "كرفانات تخييم" },
      { slug: "transport-trailers", name: "مقطورات نقل" },
      { slug: "car-trailers", name: "مقطورات نقل سيارات" },
      { slug: "containers", name: "حاويات شحن" },
      { slug: "tanker-trailers", name: "مقطورات صهاريج" },
      { slug: "other", name: "أخرى" },
    ],
  },
  {
    slug: "agricultural",
    name: "معدات زراعية",
    icon: "Tractor",
    group: "equipment",
    subcategories: [
      { slug: "tractors", name: "جرارات زراعية" },
      { slug: "harvesters", name: "حصادات" },
      { slug: "irrigation", name: "معدات ري" },
      { slug: "ag-machinery", name: "آلات زراعية" },
      { slug: "other", name: "أخرى" },
    ],
  },
  {
    slug: "number-plates",
    name: "لوحات أرقام مميزة",
    icon: "RectangleHorizontal",
    group: "special",
    subcategories: [
      { slug: "special-numbers", name: "أرقام مميزة" },
      { slug: "premium", name: "لوحات فاخرة" },
      { slug: "other", name: "لوحات أخرى" },
    ],
  },
  {
    slug: "e-mobility",
    name: "سكوترات ودراجات كهربائية",
    icon: "Zap",
    group: "vehicles",
    subcategories: [
      { slug: "e-scooters", name: "سكوترات كهربائية" },
      { slug: "e-bikes", name: "دراجات هوائية كهربائية" },
      { slug: "e-motorcycles", name: "دراجات نارية كهربائية" },
      { slug: "batteries", name: "بطاريات احتياطية" },
      { slug: "other", name: "أخرى" },
    ],
  },
  {
    slug: "accessible-vehicles",
    name: "مركبات ذوي الاحتياجات الخاصة",
    icon: "Accessibility",
    group: "vehicles",
    subcategories: [
      { slug: "wheelchair-accessible", name: "مركبات للكراسي المتحركة" },
      { slug: "modified", name: "سيارات معدّلة" },
      { slug: "adapted", name: "مركبات تنقّل مهيّأة" },
      { slug: "equipment", name: "معدات وتجهيزات" },
    ],
  },
  {
    slug: "workshop-equipment",
    name: "معدات ورش وفحص",
    icon: "Wrench",
    group: "equipment",
    subcategories: [
      { slug: "scanners", name: "أجهزة فحص كمبيوتر" },
      { slug: "lifts", name: "روافع هيدروليكية" },
      { slug: "compressors", name: "ضواغط هواء" },
      { slug: "tools", name: "عدد ورش" },
      { slug: "garage", name: "معدات كراجات" },
      { slug: "tire-equipment", name: "معدات خدمة الإطارات" },
      { slug: "other", name: "أخرى" },
    ],
  },
  {
    slug: "moto-bus-parts",
    name: "قطع غيار دراجات نارية وحافلات",
    icon: "Bike",
    group: "parts",
    subcategories: [
      { slug: "moto-engine", name: "محركات وقطع دراجات نارية" },
      { slug: "moto-body", name: "هيكل دراجات نارية" },
      { slug: "moto-electrical", name: "كهرباء دراجات نارية" },
      { slug: "bus-engine", name: "محركات وقطع حافلات" },
      { slug: "bus-body", name: "هيكل حافلات" },
      { slug: "other", name: "أخرى" },
    ],
  },
  {
    slug: "lighting",
    name: "إضاءة السيارات",
    icon: "Lightbulb",
    group: "parts",
    subcategories: [
      { slug: "led", name: "إضاءة LED" },
      { slug: "xenon", name: "زينون" },
      { slug: "headlights", name: "مصابيح أمامية" },
      { slug: "taillights", name: "مصابيح خلفية" },
      { slug: "fog", name: "مصابيح ضباب" },
      { slug: "interior-lighting", name: "إضاءة داخلية" },
    ],
  },
  {
    slug: "body-parts",
    name: "قطع الهيكل الخارجي",
    icon: "Car",
    group: "parts",
    subcategories: [
      { slug: "doors", name: "أبواب" },
      { slug: "bumpers", name: "صدامات" },
      { slug: "mirrors", name: "مرايا" },
      { slug: "glass", name: "زجاج ونوافذ" },
      { slug: "fenders", name: "رفارف" },
      { slug: "panels", name: "ألواح هيكل" },
    ],
  },
  {
    slug: "suspension-brakes",
    name: "التعليق والفرامل",
    icon: "Disc",
    group: "parts",
    subcategories: [
      { slug: "shocks", name: "مساعدات" },
      { slug: "arms", name: "مقصات وأذرع" },
      { slug: "brake-discs", name: "أقراص فرامل" },
      { slug: "brake-pads", name: "فحمات فرامل" },
      { slug: "brake-systems", name: "أنظمة فرامل" },
      { slug: "steering", name: "قطع التوجيه" },
    ],
  },
];

export const listingCategories: string[] = categories.map((c) => c.name);

export const findCategoryBySlug = (slug: string) =>
  categories.find((c) => c.slug === slug);

export const findCategoryByName = (name: string) =>
  categories.find((c) => c.name === name);

/**
 * يحوّل أي قيمة في URL (slug إنجليزي أو اسم عربي) إلى اسم القسم العربي
 * المخزَّن في Firestore. يُرجع نفس القيمة إذا لم يجد تطابق
 * (للحفاظ على التوافق مع الفلاتر اليدوية).
 */
export function resolveCategoryName(value: string | null | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  // محاولة كـ slug أولاً
  const bySlug = findCategoryBySlug(trimmed);
  if (bySlug) return bySlug.name;
  // محاولة كاسم عربي
  const byName = findCategoryByName(trimmed);
  if (byName) return byName.name;
  // fallback - رجّع كما هو
  return trimmed;
}

/**
 * عكسي: من الاسم العربي إلى الـ slug للاستخدام في URLs.
 */
export function resolveCategorySlug(name: string | null | undefined): string {
  if (!name) return "";
  const found = findCategoryByName(name.trim());
  return found?.slug || "";
}

export const marketplaceSections = [
  {
    title: "مركبات للبيع",
    accent: "from-brand-700 to-brand-500",
    items: categories.filter((c) => c.group === "vehicles"),
  },
  {
    title: "قطع غيار وكماليات",
    accent: "from-action-600 to-action-400",
    items: categories.filter((c) => c.group === "parts"),
  },
  {
    title: "ورش وخدمات الصيانة",
    accent: "from-slate-800 to-slate-500",
    items: categories.filter((c) => c.group === "services"),
  },
  {
    title: "معدات وآليات",
    accent: "from-yellow-600 to-amber-400",
    items: categories.filter((c) => c.group === "equipment"),
  },
  {
    title: "خدمات خاصة",
    accent: "from-rose-600 to-pink-400",
    items: categories.filter((c) => c.group === "special"),
  },
];

export const fuelTypes = ["بنزين", "ديزل", "هايبرد", "كهرباء", "غاز"];
export const transmissionTypes = ["أوتوماتيك", "عادي", "نصف أوتوماتيك"];

/**
 * حالة السيارة - للفلترة وإضافة الإعلان.
 * "جديدة" أو "مستعملة".
 */
export const vehicleConditions = ["جديدة", "مستعملة"];

/**
 * نوع الدفع - للفلترة وإضافة الإعلان.
 * أمامي (FWD) / خلفي (RWD) / رباعي (AWD/4WD).
 */
export const driveTypes = ["أمامي", "خلفي", "رباعي"];

/**
 * إعدادات نموذج إضافة الإعلان حسب مجموعة القسم.
 * - helper: نص إرشادي يظهر تحت اختيار القسم.
 * - showVehicleSpecs: إظهار حقول المركبة (ماركة/موديل/سنة/مسافة/محرك/وقود/ناقل).
 * - entityType: نوع الكيان المخزَّن في Firestore.
 * لا يغيّر التصميم — فقط يتحكم في إظهار/إخفاء المجموعات الموجودة.
 */
export interface AddListingCategoryConfig {
  helper: string;
  showVehicleSpecs: boolean;
  /** يظهر قسم خاص بالساحبات (إحداثيات، متاح الآن، مناطق التغطية...). */
  showTowTruckFields?: boolean;
  entityType: "listing" | "service";
}

export const addListingConfigByGroup: Record<
  CategoryDef["group"],
  AddListingCategoryConfig
> = {
  vehicles: {
    helper:
      "أدخل بيانات السيارة بشكل واضح مثل النوع، الفئة، سنة الصنع، المسافة، المحرك، الحالة، السعر، المدينة، ورقم التواصل.",
    showVehicleSpecs: true,
    entityType: "listing",
  },
  parts: {
    helper:
      "اكتب اسم القطعة، حالتها (جديدة/مستعملة)، نوع السيارة المناسبة، السعر، المدينة، ورقم التواصل.",
    showVehicleSpecs: false,
    entityType: "listing",
  },
  services: {
    helper:
      "اكتب نوع الخدمة التي تقدمها، المدينة، تفاصيل الخدمة، أوقات العمل، السعر إن وجد، ورقم التواصل.",
    showVehicleSpecs: false,
    entityType: "service",
  },
  special: {
    helper:
      "اكتب تفاصيل الإعلان بوضوح: العنوان، الوصف، السعر إن وجد، المدينة، ورقم التواصل.",
    showVehicleSpecs: false,
    entityType: "listing",
  },
  equipment: {
    helper:
      "أدخل بيانات المعدّة بوضوح: النوع، الماركة، الموديل، سنة الصنع، الحالة، السعر، المدينة، ورقم التواصل.",
    showVehicleSpecs: false,
    entityType: "listing",
  },
};

/**
 * Overrides خاصة بـcategory محدّدة (وليس بـgroup كاملة).
 * مثل "ساحبة سيارات" التي تحتاج حقولاً إضافية (إحداثيات، متاح الآن).
 */
const addListingConfigBySlug: Partial<Record<string, Partial<AddListingCategoryConfig>>> = {
  "tow-truck": {
    helper:
      "أضف بيانات خدمة السحب أو السطحة: المدينة، المناطق التي تغطيها، رقم التواصل، وحالة التوفر. يمكنك إضافة موقعك لتظهر للمستخدمين الأقرب إليك.",
    showTowTruckFields: true,
  },
  // الدراجات النارية والهوائية في مجموعة vehicles، لكنها لا تأخذ حقول
  // السيارة (وقود/ناقل/مسافة). نُطفئ showVehicleSpecs لتستخدم الحقول
  // الديناميكية الخاصة بها (نوع الدراجة...) عبر DynamicFields.
  motorcycles: {
    helper:
      "أدخل بيانات الدراجة النارية: النوع (رياضية/كروزر/سكوتر...)، الماركة، سنة الصنع، سعة المحرك، الحالة، السعر، والمدينة.",
    showVehicleSpecs: false,
  },
  bicycles: {
    helper:
      "أدخل بيانات الدراجة الهوائية: النوع (جبلية/سباق/مدينة/كهربائية)، الماركة، الحالة، السعر، والمدينة.",
    showVehicleSpecs: false,
  },
  // أقسام المركبات الجديدة بحقولها الخاصة (لا وقود/ناقل/مسافة السيارات).
  marine: { showVehicleSpecs: false },
  "caravans-trailers": { showVehicleSpecs: false },
  "e-mobility": { showVehicleSpecs: false },
};

/** يرجع إعدادات النموذج المناسبة لاسم القسم العربي. */
export function getAddListingConfig(categoryName: string): AddListingCategoryConfig {
  const cat = findCategoryByName(categoryName);
  const baseConfig = addListingConfigByGroup[cat?.group ?? "special"];
  // طبّق override لو موجود (مثل ساحبة سيارات)
  const overrides = cat ? addListingConfigBySlug[cat.slug] : undefined;
  return overrides ? { ...baseConfig, ...overrides } : baseConfig;
}
