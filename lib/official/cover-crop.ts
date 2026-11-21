/**
 * 2026-11-21: حساب قصّ غلاف الحساب الرسمي — نسخة مطابقة لـ CoverCrop في التطبيق
 * (lib/features/official/domain/cover_crop.dart)، حتى يقصّ الموقع والتطبيق بالطريقة نفسها:
 * إطار 2:1 ثابت، والملف الناتج 1600×800 يُحفظ في coverURL (الحقل الموجود أصلاً).
 *  - scale ≥ 1 فوق مقياس «الملء» (الصورة تغطي الإطار دائماً).
 *  - offset موضع الزاوية العليا اليسرى للصورة المعروضة نسبةً إلى الإطار (≤ 0).
 */
export interface Size {
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const COVER_ASPECT = 2;
export const COVER_OUTPUT: Size = { width: 1600, height: 800 };
export const COVER_MAX_SCALE = 4;

/** ارتفاع غلاف صفحة الحساب الرسمي في التطبيق دون شريط الحالة (OfficialCover.heroHeight). */
export const APP_HERO_HEIGHT = 200;

/**
 * شكل غلاف صفحة الحساب الرسمي في التطبيق: عرض الشاشة ÷ (200 + شريط الحالة) — المعادلة نفسها في
 * التطبيق (OfficialCover.pageAspect). الموقع لا يعرف هاتف المشاهد، فالافتراضي هاتف شائع: عرض 360
 * وشريط حالة 40 (هاتف الاختبار Infinix) = 1.5:1. كانت المعاينة تفترض 1.75:1 فتُظهر أكثر مما يظهر فعلاً.
 */
export function appPageAspect(screenWidth = 360, statusBar = 40): number {
  return screenWidth / (APP_HERO_HEIGHT + statusBar);
}

const clamp =(v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

export function baseScale(image: Size, frame: Size): number {
  return Math.max(frame.width / image.width, frame.height / image.height);
}

export function clampOffset(offset: Point, image: Size, frame: Size, scale: number): Point {
  const s = baseScale(image, frame) * scale;
  return {
    x: clamp(offset.x, frame.width - image.width * s, 0),
    y: clamp(offset.y, frame.height - image.height * s, 0),
  };
}

export function centered(image: Size, frame: Size, scale: number): Point {
  const s = baseScale(image, frame) * scale;
  return { x: (frame.width - image.width * s) / 2, y: (frame.height - image.height * s) / 2 };
}

/** تكبير حول نقطة ثابتة في الإطار (تبقى تحت المؤشر/الإصبعين). */
export function zoomAround(offset: Point, focal: Point, fromScale: number, toScale: number): Point {
  const k = toScale / fromScale;
  return { x: focal.x - (focal.x - offset.x) * k, y: focal.y - (focal.y - offset.y) * k };
}

/** مستطيل المصدر في بكسلات الصورة الأصلية المقابل للإطار الظاهر. */
export function sourceRect(image: Size, frame: Size, scale: number, offset: Point): Rect {
  const s = baseScale(image, frame) * scale;
  const x = clamp(-offset.x / s, 0, image.width);
  const y = clamp(-offset.y / s, 0, image.height);
  const right = clamp((-offset.x + frame.width) / s, 0, image.width);
  const bottom = clamp((-offset.y + frame.height) / s, 0, image.height);
  return { x, y, width: right - x, height: bottom - y };
}

/** المنطقة الظاهرة على كل الشاشات داخل غلاف 2:1 (كسور): هاتف ضيق ≈ 1.34:1، حاسوب ≈ 2.4:1. */
export function safeZone(narrowest = 1.34, widest = 2.4): Rect {
  const w = clamp(narrowest / COVER_ASPECT, 0, 1);
  const h = clamp(COVER_ASPECT / widest, 0, 1);
  return { x: (1 - w) / 2, y: (1 - h) / 2, width: w, height: h };
}

/** ما يظهر من الغلاف المقصوص (src) في إطار بنسبة aspect (قصّ مركزي كالعرض الفعلي). */
export function visibleIn(src: Rect, aspect: number): Rect {
  if (aspect < COVER_ASPECT) {
    const w = src.height * aspect;
    return { x: src.x + (src.width - w) / 2, y: src.y, width: w, height: src.height };
  }
  const h = src.width / aspect;
  return { x: src.x, y: src.y + (src.height - h) / 2, width: src.width, height: h };
}
