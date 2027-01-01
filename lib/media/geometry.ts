/**
 * هندسة القص — دوال صافية، مطابقة لـ lib/core/media/photo_geometry.dart في التطبيق.
 * الترتيب: تدوير ← قلب ← قص. القص نسبي (0..1) من الصورة بعد تدويرها وقلبها،
 * و w و h في كل الدوال هما أبعادها بعد التدوير.
 */
export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MAX_ZOOM = 5;
export const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** يبقي القص داخل الصورة دون تغيير مقاسه. */
function inside(c: Crop): Crop {
  const w = Math.min(1, c.w);
  const h = Math.min(1, c.h);
  return { x: clamp(c.x, 0, 1 - w), y: clamp(c.y, 0, 1 - h), w, h };
}

/** أكبر قص بنسبة `ratio` (عرض ÷ ارتفاع) مكبّراً `zoom` مرة، مركزه أقرب ما يمكن إلى (cx, cy). */
export function fitCrop(w: number, h: number, ratio: number, cx = 0.5, cy = 0.5, zoom = 1): Crop {
  const cw = Math.min(1, (ratio * h) / w) / zoom;
  const ch = Math.min(1, w / (ratio * h)) / zoom;
  return inside({ x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch });
}

/** نسبة القص بالبكسل. */
export const cropRatio = (c: Crop, w: number, h: number) => (c.w * w) / (c.h * h);

export const zoomOf = (c: Crop, w: number, h: number) => fitCrop(w, h, cropRatio(c, w, h)).w / c.w;

/** سحب الصورة بمقدار (dx, dy) من عرض الإطار وارتفاعه. */
export const panCrop = (c: Crop, dx: number, dy: number): Crop =>
  inside({ ...c, x: c.x - dx * c.w, y: c.y - dy * c.h });

/** تكبير حول نقطة من الإطار (0..1): ما تحت الإصبع يبقى مكانه. */
export function zoomCrop(c: Crop, zoom: number, fx: number, fy: number, w: number, h: number): Crop {
  const base = fitCrop(w, h, cropRatio(c, w, h));
  const z = clamp(zoom, 1, MAX_ZOOM);
  const nw = base.w / z;
  const nh = base.h / z;
  return inside({ x: c.x + fx * (c.w - nw), y: c.y + fy * (c.h - nh), w: nw, h: nh });
}

/** القص نفسه بعد تدوير الصورة `quarters` أرباع دورة مع عقارب الساعة. */
export function turnCrop(c: Crop, quarters: number): Crop {
  let out = c;
  for (let i = ((quarters % 4) + 4) % 4; i > 0; i--) {
    out = { x: 1 - out.y - out.h, y: out.x, w: out.h, h: out.w };
  }
  return out;
}

export const flipCrop = (c: Crop, horizontal: boolean, vertical: boolean): Crop => ({
  ...c,
  x: horizontal ? 1 - c.x - c.w : c.x,
  y: vertical ? 1 - c.y - c.h : c.y,
});

export const isWhole = (c: Crop | null | undefined) =>
  !c || (c.x < 0.001 && c.y < 0.001 && c.w > 0.998 && c.h > 0.998);

/** القص بالبكسل: داخل الصورة دائماً، ولا يقل عن بكسل واحد. */
export function cropPixels(c: Crop | null | undefined, w: number, h: number): Crop {
  if (isWhole(c)) return { x: 0, y: 0, w, h };
  const pw = clamp(Math.round(c!.w * w), 1, w);
  const ph = clamp(Math.round(c!.h * h), 1, h);
  return { x: clamp(Math.round(c!.x * w), 0, w - pw), y: clamp(Math.round(c!.y * h), 0, h - ph), w: pw, h: ph };
}

/** فرق لون مقبول داخل الحافة الفارغة (تشويش JPEG). */
const TOLERANCE = 14;

/**
 * المحتوى دون الحواف الفارغة (لون واحد من كل جهة)، أو null إن لم توجد حواف
 * تستحق الإزالة. لا يقص أكثر من 45% من أي جهة.
 */
export function findContent(rgba: ArrayLike<number>, w: number, h: number): Crop | null {
  const blank = (start: number, step: number, count: number, ref: number) => {
    let off = 0;
    const allowed = Math.floor(count * 0.01);
    for (let n = 0, i = start; n < count; n++, i += step) {
      if (
        Math.abs(rgba[i] - rgba[ref]) > TOLERANCE ||
        Math.abs(rgba[i + 1] - rgba[ref + 1]) > TOLERANCE ||
        Math.abs(rgba[i + 2] - rgba[ref + 2]) > TOLERANCE
      ) {
        if (++off > allowed) return false;
      }
    }
    return true;
  };
  const row = (y: number, ref: number) => blank(y * w * 4, 4, w, ref);
  const col = (x: number, ref: number) => blank(x * 4, w * 4, h, ref);
  const last = (w * h - 1) * 4;
  const maxY = Math.floor(h * 0.45);
  const maxX = Math.floor(w * 0.45);
  let top = 0;
  let bottom = 0;
  let left = 0;
  let right = 0;
  while (top < maxY && row(top, 0)) top++;
  while (bottom < maxY && row(h - 1 - bottom, last)) bottom++;
  while (left < maxX && col(left, 0)) left++;
  while (right < maxX && col(w - 1 - right, last)) right++;
  // صورة من لون واحد: لا محتوى يُقص حوله.
  if (top === maxY && bottom === maxY) return null;
  if (left === maxX && right === maxX) return null;
  if ((top + bottom) / h < 0.01 && (left + right) / w < 0.01) return null;
  return { x: left / w, y: top / h, w: (w - left - right) / w, h: (h - top - bottom) / h };
}

/** سجل التراجع والإعادة. خطوات السحب المتتابعة (نفس `gesture`) خطوة واحدة. */
export interface History<T> {
  past: T[];
  now: T;
  future: T[];
  gesture: string | null;
}

const MAX_STEPS = 50;

export const startHistory = <T>(now: T): History<T> => ({ past: [], now, future: [], gesture: null });

export function pushHistory<T>(h: History<T>, next: T, gesture: string | null = null): History<T> {
  if (gesture && gesture === h.gesture) return { ...h, now: next };
  return { past: [...h.past, h.now].slice(-MAX_STEPS), now: next, future: [], gesture };
}

/** نهاية السحب: ما بعده خطوة جديدة. */
export const endGesture = <T>(h: History<T>): History<T> => (h.gesture ? { ...h, gesture: null } : h);

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future], gesture: null };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), gesture: null };
}
