/** الجزء المحفوظ من الفيديو بالملي ثانية — مطابق لـ lib/core/media/video_range.dart في التطبيق. */
export interface VideoRange {
  start: number;
  end: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const firstRange = (total: number, max: number): VideoRange => ({ start: 0, end: Math.min(total, max) });

export const rangeLength = (r: VideoRange) => r.end - r.start;

/** الفيديو كله محفوظ: لا حاجة إلى قص. */
export const coversAll = (r: VideoRange, total: number) => r.start <= 0 && r.end >= total;

/** بعد سحب أحد الطرفين: يجرّ الطرف الآخر عند تجاوز `max`، ويقف حين يبقى أقل من `min`. */
export function moveRange(
  r: VideoRange,
  start: number,
  end: number,
  { min, max, total }: { min: number; max: number; total: number }
): VideoRange {
  const least = Math.min(min, total);
  let s = clamp(start, 0, total);
  let e = clamp(end, 0, total);
  if (s !== r.start) {
    s = Math.min(s, total - least);
    e = clamp(e, s + least, Math.min(total, s + max));
  } else {
    e = Math.max(e, least);
    s = clamp(s, Math.max(0, e - max), e - least);
  }
  return { start: s, end: e };
}

/** «0:07.5» */
export function videoTime(ms: number): string {
  const tenths = Math.round(ms / 100);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")}.${tenths % 10}`;
}
