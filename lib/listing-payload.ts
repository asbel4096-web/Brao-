import { getAddListingConfig, resolveCategorySlug } from "./categories";
import { getCategoryConfig, type FieldDef } from "./category-config";
import { subcategoryBySlug } from "./subcategories";

/**
 * بناء مستند الإعلان لصفحة «إضافة إعلان» (مستخرج من الصفحة ليُختبر).
 * دوال نقيّة بلا Firebase: الطوابع الزمنية (serverTimestamp) تضيفها الصفحة.
 * المفاتيح والقيم العربية مطابقة للتطبيق (lib/category-config.ts = category_fields.dart).
 */

export interface ListingFormState {
  title: string;
  category: string;
  /** slug الفئة الفرعية ("" = بلا). */
  subcategory: string;
  brand: string;
  model: string;
  year: string;
  color: string;
  cylinders: string;
  vin: string;
  engine: string;
  transmission: string;
  fuel: string;
  mileage: string;
  price: string;
  city: string;
  address: string;
  mapLink: string;
  description: string;
  sellerName: string;
  phone: string;
  whatsapp: string;
  features: string;
  defects: string;
  area: string;
  coverageAreas: string;
  availableNow: boolean;
  latitude: string;
  longitude: string;
  locationUrl: string;
  condition: string;
  compatibleCar: string;
  rating: string;
  // حقول الأقسام المتخصّصة (Dynamic Forms)
  seats: string;
  payload: string;
  voltage: string;
  usagePercent: string;
  capacity: string;
  oilBrand: string;
  oilType: string;
  tireSize: string;
  tireCount: string;
  truckType: string;
  towType: string;
  available24h: boolean;
  damageType: string;
  repairable: boolean;
  // حقول الأقسام الجديدة (2026-12، مطابقة للتطبيق)
  operatingHours: string;
  engineType: string;
  operatingWeight: string;
  enginePower: string;
  lengthMeters: string;
  axles: string;
  loadCapacity: string;
  plateNumber: string;
  plateType: string;
  plateCity: string;
  batteryCapacity: string;
  rangeKm: string;
  topSpeed: string;
  bodyType: string;
  importSource: string;
  registration: string;
  customsStatus: string;
  paintStatus: string;
  modificationType: string;
  modificationNotes: string;
  technicalSpecs: string;
  compatibleBrand: string;
  compatibleModel: string;
  compatibleYear: string;
  originalAftermarket: string;
  // F04
  inspectionStatus: string;
  ownershipTransfer: string;
  mechanicalCondition: string;
}

/** مفاتيح حقول الأقسام الجديدة (تُحفظ فقط إن كانت من حقول القسم المختار). */
export const NEW_CATEGORY_FIELD_KEYS = [
  "operatingHours",
  "engineType",
  "operatingWeight",
  "enginePower",
  "lengthMeters",
  "axles",
  "loadCapacity",
  "plateNumber",
  "plateType",
  "plateCity",
  "batteryCapacity",
  "rangeKm",
  "topSpeed",
  "bodyType",
  "importSource",
  "registration",
  "customsStatus",
  "paintStatus",
  "modificationType",
  "modificationNotes",
  "technicalSpecs",
  "compatibleBrand",
  "compatibleModel",
  "compatibleYear",
  "originalAftermarket",
  // F04 (2026-12-21): فلاتر السوق الليبي — يعلنها البائع.
  "inspectionStatus",
  "ownershipTransfer",
  "mechanicalCondition",
] as const satisfies readonly (keyof ListingFormState)[];

/** الأقسام الـ12 الجديدة (توسعة 2026-12). */
export const NEW_CATEGORY_SLUGS = [
  "heavy-machinery",
  "marine",
  "caravans-trailers",
  "agricultural",
  "number-plates",
  "e-mobility",
  "accessible-vehicles",
  "workshop-equipment",
  "moto-bus-parts",
  "lighting",
  "body-parts",
  "suspension-brakes",
] as const;

export const PLATES_SLUG = "number-plates";

const emptyNewFields = Object.fromEntries(
  NEW_CATEGORY_FIELD_KEYS.map((k) => [k, ""])
) as Record<(typeof NEW_CATEGORY_FIELD_KEYS)[number], string>;

export const initialListingForm: ListingFormState = {
  title: "",
  category: "سيارات",
  subcategory: "",
  brand: "",
  model: "",
  year: "",
  color: "",
  cylinders: "",
  vin: "",
  engine: "",
  transmission: "أوتوماتيك",
  fuel: "بنزين",
  mileage: "",
  price: "",
  city: "طرابلس",
  address: "",
  mapLink: "",
  description: "",
  sellerName: "",
  phone: "",
  whatsapp: "",
  features: "",
  defects: "",
  area: "",
  coverageAreas: "",
  availableNow: true,
  latitude: "",
  longitude: "",
  locationUrl: "",
  condition: "",
  compatibleCar: "",
  rating: "",
  seats: "",
  payload: "",
  voltage: "",
  usagePercent: "",
  capacity: "",
  oilBrand: "",
  oilType: "",
  tireSize: "",
  tireCount: "",
  truckType: "",
  towType: "",
  available24h: false,
  damageType: "",
  repairable: false,
  ...emptyNewFields,
};

export function isNewCategory(categoryName: string): boolean {
  return (NEW_CATEGORY_SLUGS as readonly string[]).includes(
    resolveCategorySlug(categoryName)
  );
}

export function isPlatesCategory(categoryName: string): boolean {
  return resolveCategorySlug(categoryName) === PLATES_SLUG;
}

/**
 * صفحة «تعديل الإعلان»: تغيير القسم يجعل الـslug المخزّن في subcategory تابعاً للقسم القديم،
 * فيجب حذفه (deleteField) — updateDoc لا يلمس المفاتيح الغائبة. المقارنة بالـslug، فالاسم
 * العربي والـslug لنفس القسم ليسا تغييراً.
 */
export function editClearsSubcategory(prevCategory: string, nextCategory: string): boolean {
  const key = (c: string) => resolveCategorySlug((c ?? "").trim()) || (c ?? "").trim();
  return key(prevCategory) !== key(nextCategory);
}

/** مثل int.tryParse في Dart: عدد صحيح أو null (يُحفظ null إن كان النص غير صالح). */
function intOrNull(t: string): number | null {
  return /^[+-]?\d+$/.test(t) ? parseInt(t, 10) : null;
}

/** قيم الحقول الجديدة لقسم ما بنفس قواعد التطبيق (DynamicFormModel.toData). */
function newCategoryFields(form: ListingFormState): Record<string, unknown> {
  const keys = new Set<string>(NEW_CATEGORY_FIELD_KEYS);
  const out: Record<string, unknown> = {};
  for (const f of getCategoryConfig(form.category).fields) {
    if (!keys.has(f.key)) continue;
    const raw = form[f.key as keyof ListingFormState];
    const t = typeof raw === "string" ? raw.trim() : "";
    if (!t) continue;
    out[f.key] = f.type === "number" || f.type === "year" ? intOrNull(t) : t;
  }
  return out;
}

export interface PayloadContext {
  /** روابط الصور المرفوعة. */
  images?: string[];
  /** رقم الواتساب بعد التطبيع. */
  whatsapp?: string;
  ownerName?: string;
  ownerAvatar?: string;
  ownerEmail?: string;
}

const DEFAULT_OWNER_NAME = "مستخدم براتشو كار";

/**
 * مستند الإعلان الجديد (بدون createdAt/updatedAt — تضيفهما الصفحة بـserverTimestamp).
 * - subcategory: فقط إن كان slug فئة فرعية للقسم المختار.
 * - حقول الأقسام الجديدة: فقط حقول القسم المختار (لا تتسرّب قيم قسم سابق).
 * - لوحات الأرقام: plateOwnershipDeclared:true (الصفحة تفرض الإقرار + الوثيقة).
 */
export function buildListingPayload(
  form: ListingFormState,
  uid: string,
  ctx: PayloadContext = {}
): Record<string, unknown> {
  const split = (s: string) =>
    s
      .split(/[,\n،]/)
      .map((x) => x.trim())
      .filter(Boolean);
  const categoryConfig = getAddListingConfig(form.category);
  const ownerName = ctx.ownerName || DEFAULT_OWNER_NAME;
  const sub = form.subcategory.trim();
  const hasSub = sub !== "" && subcategoryBySlug(form.category, sub) !== undefined;

  return {
    title: form.title.trim(),
    category: form.category,
    ...(hasSub ? { subcategory: sub } : {}),
    brand: form.brand.trim(),
    model: form.model.trim(),
    color: form.color.trim(),
    ...(form.cylinders ? { cylinders: Number(form.cylinders) || null } : {}),
    ...(form.vin.trim() ? { vin: form.vin.trim() } : {}),
    engine: form.engine.trim(),
    price: Number(form.price) || 0,
    city: form.city,
    address: form.address.trim(),
    mapLink: form.mapLink.trim(),
    description: form.description.trim(),
    phone: form.phone.trim(),
    whatsapp: ctx.whatsapp ?? form.whatsapp.trim(),
    sellerName: form.sellerName.trim() || ownerName,
    year: form.year ? Number(form.year) : null,
    mileage: form.mileage ? Number(form.mileage) : null,
    fuel: form.fuel,
    transmission: form.transmission,
    features: split(form.features),
    defects: split(form.defects),
    images: ctx.images ?? [],
    ownerId: uid,
    ownerName,
    ownerAvatar: ctx.ownerAvatar ?? "",
    ownerEmail: ctx.ownerEmail ?? "",
    entityType: categoryConfig.entityType,
    ...(form.condition ? { condition: form.condition } : {}),
    ...(form.compatibleCar.trim()
      ? { compatibleCar: form.compatibleCar.trim() }
      : {}),
    ...(form.rating ? { rating: Number(form.rating) || null } : {}),
    // حقول الأقسام المتخصّصة - تُحفظ فقط لو لها قيمة (لا حقل فارغ)
    ...(form.seats ? { seats: Number(form.seats) || null } : {}),
    ...(form.payload ? { payload: Number(form.payload) || null } : {}),
    ...(form.voltage.trim() ? { voltage: form.voltage.trim() } : {}),
    ...(form.usagePercent
      ? { usagePercent: Number(form.usagePercent) || null }
      : {}),
    ...(form.capacity.trim() ? { capacity: form.capacity.trim() } : {}),
    ...(form.oilBrand.trim() ? { oilBrand: form.oilBrand.trim() } : {}),
    ...(form.oilType.trim() ? { oilType: form.oilType.trim() } : {}),
    ...(form.tireSize.trim() ? { tireSize: form.tireSize.trim() } : {}),
    ...(form.tireCount ? { tireCount: Number(form.tireCount) || null } : {}),
    ...(form.truckType.trim() ? { truckType: form.truckType.trim() } : {}),
    ...(form.towType.trim() ? { towType: form.towType.trim() } : {}),
    ...(form.available24h ? { available24h: true } : {}),
    ...(form.damageType.trim() ? { damageType: form.damageType.trim() } : {}),
    ...(form.repairable ? { repairable: true } : {}),
    ...(categoryConfig.showTowTruckFields
      ? {
          availableNow: form.availableNow === true,
          area: form.area.trim(),
          coverageAreas: form.coverageAreas.trim(),
          locationUrl: form.locationUrl.trim(),
          latitude: form.latitude ? Number(form.latitude) : null,
          longitude: form.longitude ? Number(form.longitude) : null,
        }
      : {}),
    // حقول الأقسام الجديدة (2026-12)
    ...newCategoryFields(form),
    ...(isPlatesCategory(form.category) ? { plateOwnershipDeclared: true } : {}),
    status: "pending",
    featured: false,
    views: 0,
    likesCount: 0,
    commentsCount: 0,
    favoritesCount: 0,
  };
}

/** مفاتيح تتحقق منها خطوات أخرى في الصفحة. */
const CHECKED_ELSEWHERE = new Set(["title", "price", "city", "phone", "description"]);

/**
 * أول حقل إلزامي ناقص في حقول قسم جديد (رسائل التطبيق: نص = «X: هذا الحقل مطلوب»،
 * اختيار/مدينة = «X مطلوب»). الأقسام القديمة لا تتغيّر (null).
 */
export function missingRequiredCategoryField(form: ListingFormState): string | null {
  if (!isNewCategory(form.category)) return null;
  for (const f of getCategoryConfig(form.category).fields) {
    if (!f.required || CHECKED_ELSEWHERE.has(f.key)) continue;
    const raw = form[f.key as keyof ListingFormState];
    const empty = typeof raw === "string" ? raw.trim() === "" : raw == null;
    if (!empty) continue;
    return isChoice(f) ? `${f.label} مطلوب` : `${f.label}: هذا الحقل مطلوب`;
  }
  return null;
}

function isChoice(f: FieldDef): boolean {
  return f.type === "select" || f.type === "city" || f.type === "brand" || f.type === "model";
}

/** تلميح الدراجات الكهربائية (نص التطبيق حرفياً). */
export const EBIKE_HINT = "للدراجات الكهربائية اختر قسم سكوترات ودراجات كهربائية";

export function showsEbikeHint(categoryName: string): boolean {
  const slug = resolveCategorySlug(categoryName);
  return slug === "bicycles" || slug === "motorcycles";
}

/* ---------------- وثيقة ملكية اللوحة (مطابقة للتطبيق T6) ---------------- */

export const PLATE_NOTICE_TEXT =
  "أُقرّ بأنني المالك القانوني لهذه اللوحة وأن نقل ملكيتها مسموح وفق الأنظمة الليبية. " +
  "ستراجع الإدارة وثيقة الملكية قبل النشر ولن تُعرض للعموم.";
export const PLATE_DECLARE_ERROR = "يجب الإقرار بملكية اللوحة";
export const PLATE_DOC_ERROR = "أرفق صورة وثيقة الملكية";
export const PLATE_DOC_TOO_LARGE = "حجم الصورة يجب أن يكون أقل من 15 ميغابايت";
export const PLATE_DOC_MAX_BYTES = 15 * 1024 * 1024;

// JPG/PNG/WebP فقط: الموقع يرفع الملف كما هو، وHEIC/HEIF لا تُعرض في Chrome (لوحة الإدارة).
const PLATE_DOC_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * تحقّق صورة الوثيقة بنفس ترتيب التطبيق: الحجم أولاً ثم النوع ثم الملف الفارغ.
 * الحجم: قاعدة Storage هي size < 15 MiB، لذا 15 MiB بالضبط مرفوضة (>=).
 */
export function validatePlateDoc(file: { type: string; size: number }): string | null {
  if (file.size >= PLATE_DOC_MAX_BYTES) return PLATE_DOC_TOO_LARGE;
  if (!PLATE_DOC_TYPES.includes((file.type || "").toLowerCase())) {
    return "نوع الصورة غير مدعوم (المسموح: JPG أو PNG أو WebP).";
  }
  if (file.size <= 0) return "ملف الصورة فارغ أو تالف.";
  return null;
}

/** مسار الوثيقة الخاصة في Storage (القواعد: private-docs/{uid}/plates/{listingId}/...). */
export function plateDocPath(uid: string, listingId: string, now: number): string {
  return `private-docs/${uid}/plates/${listingId}/${now}.jpg`;
}

/** Details of an edited listing. One it never had (a spare part has no fuel) is left out: Firestore refuses undefined. */
export function editedSpecs(form: Record<string, unknown>): Record<string, unknown> {
  const keys = ["fuel", "transmission", "features", "defects"];
  return Object.fromEntries(keys.filter((k) => form[k] !== undefined).map((k) => [k, form[k]]));
}
