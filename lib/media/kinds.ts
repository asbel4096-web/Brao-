/**
 * أنواع الصور ونسب قصها — مطابقة لـ lib/core/media/media_kinds.dart في التطبيق.
 * النسب تُعدَّل من config/media، والقيم هنا هي الافتراضية.
 */
export type MediaKind =
  | "listing"
  | "property"
  | "electronics"
  | "parts"
  | "service"
  | "post"
  | "logo"
  | "avatar"
  | "cover"
  | "story"
  | "reel"
  | "banner";

export interface KindSpec {
  label: string;
  ratio: string;
  /** القص ثابت: المكان الذي تظهر فيه الصورة له شكل واحد. */
  locked: boolean;
  /** أطول ضلع في الملف الناتج. */
  maxSide: number;
}

export const KINDS: Record<MediaKind, KindSpec> = {
  listing: { label: "صور السيارات والإعلانات", ratio: "4:3", locked: false, maxSide: 1920 },
  property: { label: "العقارات", ratio: "4:3", locked: false, maxSide: 1920 },
  electronics: { label: "الإلكترونيات", ratio: "4:3", locked: false, maxSide: 1920 },
  parts: { label: "قطع الغيار", ratio: "1:1", locked: false, maxSide: 1920 },
  service: { label: "الخدمات", ratio: "4:3", locked: false, maxSide: 1920 },
  post: { label: "المنشورات", ratio: "1:1", locked: false, maxSide: 1920 },
  logo: { label: "الشعار", ratio: "1:1", locked: true, maxSide: 1024 },
  avatar: { label: "الصورة الشخصية", ratio: "1:1", locked: true, maxSide: 1024 },
  cover: { label: "الغلاف", ratio: "16:9", locked: true, maxSide: 1920 },
  story: { label: "القصص", ratio: "9:16", locked: true, maxSide: 1920 },
  reel: { label: "الريلز", ratio: "9:16", locked: true, maxSide: 1920 },
  banner: { label: "البنرات", ratio: "16:9", locked: false, maxSide: 1920 },
};

export const MEDIA_KINDS = Object.keys(KINDS) as MediaKind[];

/** نسب يختار منها المستخدم حين يكون القص اختيارياً. */
export const RATIO_CHOICES = ["4:3", "1:1", "16:9", "3:4", "9:16"] as const;

/** «4:3» ← 1.333، أو null إن كانت الصيغة خاطئة أو النسبة خارج 0.4..3. */
export function parseRatio(text: unknown): number | null {
  const m = typeof text === "string" ? /^(\d{1,4}):(\d{1,4})$/.exec(text.trim()) : null;
  if (!m) return null;
  const r = Number(m[1]) / Number(m[2]);
  return Number.isFinite(r) && r >= 0.4 && r <= 3 ? r : null;
}

export type RatioSettings = Partial<Record<MediaKind, string>>;

/** ما هو صالح فقط من وثيقة config/media. */
export function readRatios(data: unknown): RatioSettings {
  const ratios = (data as { ratios?: unknown } | null | undefined)?.ratios;
  const out: RatioSettings = {};
  if (!ratios || typeof ratios !== "object") return out;
  for (const k of MEDIA_KINDS) {
    const v = (ratios as Record<string, unknown>)[k];
    if (parseRatio(v) !== null) out[k] = (v as string).trim();
  }
  return out;
}

export interface ResolvedKind extends KindSpec {
  kind: MediaKind;
  value: number;
}

export function resolveKind(kind: MediaKind, settings: RatioSettings = {}): ResolvedKind {
  const spec = KINDS[kind];
  const ratio = parseRatio(settings[kind]) !== null ? settings[kind]! : spec.ratio;
  return { ...spec, kind, ratio, value: parseRatio(ratio)! };
}

const PARTS = new Set(["parts", "car-parts", "truck-parts", "electric-parts", "used-parts"]);

/** نوع صور الإعلان من قسمه. */
export const kindOfCategory = (category: string): MediaKind => (PARTS.has(category) ? "parts" : "listing");

/** ما تحفظه لوحة الإدارة: كل نوع معروف ونسبته صحيحة، وإلا null. القيم الافتراضية لا تُخزَّن. */
export function checkRatios(input: unknown): RatioSettings | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const out: RatioSettings = {};
  for (const [k, v] of Object.entries(input)) {
    if (!MEDIA_KINDS.includes(k as MediaKind) || parseRatio(v) === null) return null;
    if (v !== KINDS[k as MediaKind].ratio) out[k as MediaKind] = (v as string).trim();
  }
  return out;
}
