/**
 * حدود الصور والفيديو من لوحة الإدارة (config/media) — مطابقة لـ lib/core/media/media_settings.dart في التطبيق.
 * حقل غائب = القيمة المعمول بها في الكود اليوم. لا شيء هنا يتجاوز ما تقبله قواعد التخزين والخوادم.
 */
import { MEDIA_KINDS, readRatios, type MediaKind, type RatioSettings } from "./kinds";

export interface PhotoLimits {
  /** أطول ضلع في الملف المرفوع، بالبكسل. */
  side?: number;
  quality?: number;
  /** حجم الملف المختار قبل الضغط، بالميغابايت. */
  mb?: number;
}

export interface VideoLimits {
  seconds?: number;
  mb?: number;
  /** الضلع الأقصر بعد الضغط. لا 480: ضاغط التطبيق ينزل بالفيديو العريض معها إلى 360. */
  height?: number;
}

export const VIDEO_KINDS = ["story", "listing", "property", "reel"] as const;
export type VideoKind = (typeof VIDEO_KINDS)[number];

export const VIDEO_LABELS: Record<VideoKind, string> = {
  story: "فيديو القصص", listing: "فيديو الإعلانات", property: "فيديو العقارات", reel: "الريلز",
};

export const PHOTO_BOUNDS: Record<keyof PhotoLimits, readonly [number, number]> = {
  side: [640, 2560], quality: [50, 95], mb: [1, 25],
};
export const VIDEO_HEIGHTS = [540, 720] as const;
export const videoBounds = (kind: VideoKind): Record<"seconds" | "mb", readonly [number, number]> => ({
  seconds: [5, kind === "story" ? 30 : 60], mb: [5, 200],
});

export interface MediaLimits {
  photos: Partial<Record<MediaKind, PhotoLimits>>;
  videos: Partial<Record<VideoKind, VideoLimits>>;
}
export interface MediaSettings extends MediaLimits {
  ratios: RatioSettings;
  /** false: يعرض التطبيق الصور الأصلية بدل النسخ الأصغر من مولّد الموقع. */
  appSizes: boolean;
}
export const NO_SETTINGS: MediaSettings = { ratios: {}, photos: {}, videos: {}, appSizes: true };

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const within = (v: unknown, [lo, hi]: readonly [number, number]): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

const photoOk = (key: string, v: unknown) => key in PHOTO_BOUNDS && within(v, PHOTO_BOUNDS[key as keyof PhotoLimits]);
const videoOk = (kind: VideoKind, key: string, v: unknown) =>
  key === "height" ? (VIDEO_HEIGHTS as readonly unknown[]).includes(v)
    : (key === "seconds" || key === "mb") && within(v, videoBounds(kind)[key]);

/** يأخذ الصالح من `input`. الحقل الفارغ (null) يُحذف؛ و`strict` يعيد null عند أي قيمة غير صالحة. */
function take(input: unknown, kinds: readonly string[], ok: (kind: string, key: string, v: unknown) => boolean, strict: boolean) {
  if (strict && (!input || typeof input !== "object" || Array.isArray(input))) return null;
  const out: Record<string, Record<string, number>> = {};
  for (const [kind, values] of Object.entries(obj(input))) {
    if (!kinds.includes(kind)) {
      if (strict) return null;
      continue;
    }
    for (const [key, v] of Object.entries(obj(values))) {
      if (v === null || v === undefined) continue;
      if (ok(kind, key, v)) (out[kind] ??= {})[key] = v as number;
      else if (strict) return null;
    }
  }
  return out;
}

/** ما هو صالح فقط من وثيقة config/media. */
export function readSettings(data: unknown): MediaSettings {
  const d = obj(data);
  return {
    ratios: readRatios(data),
    photos: take(d.photos, MEDIA_KINDS, (_, k, v) => photoOk(k, v), false)!,
    videos: take(d.videos, VIDEO_KINDS, (kind, k, v) => videoOk(kind as VideoKind, k, v), false)!,
    appSizes: d.appSizes !== false,
  };
}

/** ما تحفظه لوحة الإدارة، أو null إن كان فيه قيمة خارج الحدود. */
export function checkLimits(input: unknown): MediaLimits | null {
  const d = obj(input);
  const photos = take(d.photos, MEDIA_KINDS, (_, k, v) => photoOk(k, v), true);
  const videos = take(d.videos, VIDEO_KINDS, (kind, k, v) => videoOk(kind as VideoKind, k, v), true);
  return photos && videos ? { photos, videos } : null;
}
