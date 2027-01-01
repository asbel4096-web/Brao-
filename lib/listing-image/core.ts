/**
 * منطق صور الإعلانات — دوال صافية بلا DOM (قابلة للاختبار).
 *
 * قاعدة الأمانة: كل التعديلات عالمية على الإضاءة/التشبع/الحدة فقط. لا موازنة
 * بياض ولا تغيير صبغة ولا إزالة محتوى، والحدود مقيّدة حتى لا يُضلَّل المشتري.
 */

import { type Crop, fitCrop, flipCrop, isWhole, turnCrop, zoomOf } from "../media/geometry";
import { parseRatio } from "../media/kinds";

export interface PhotoEdit {
  /** -30..30 */
  brightness: number;
  /** -30..30 */
  contrast: number;
  /** -20..15 */
  saturation: number;
  /** 0..100 */
  sharpness: number;
  /** 0..100 */
  denoise: number;
  /** 0..60 — رفع المناطق المظلمة (صور الإضاءة المنخفضة). */
  shadows: number;
  /** نقطتا الأسود/الأبيض للموازنة التلقائية (0 و255 = بلا تغيير). */
  black: number;
  white: number;
  rotate: 0 | 90 | 180 | 270;
  /** القلب يُطبَّق بعد التدوير، ثم القص (انظر lib/media/geometry.ts). */
  flipH: boolean;
  flipV: boolean;
  /** null = الصورة كاملة. */
  crop: Crop | null;
  /** النسبة المختارة («4:3»)، أو null عند عرض الصورة بنسبتها. للواجهة فقط. */
  ratio: string | null;
}

export const NO_EDIT: PhotoEdit = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  sharpness: 0,
  denoise: 0,
  shadows: 0,
  black: 0,
  white: 255,
  rotate: 0,
  flipH: false,
  flipV: false,
  crop: null,
  ratio: null,
};

export const EDIT_LIMITS = {
  brightness: [-30, 30],
  contrast: [-30, 30],
  saturation: [-20, 15],
  sharpness: [0, 100],
  denoise: [0, 100],
  shadows: [0, 60],
  black: [0, 40],
  white: [215, 255],
} as const;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function clampEdit(e: PhotoEdit): PhotoEdit {
  const out = { ...e };
  (Object.keys(EDIT_LIMITS) as (keyof typeof EDIT_LIMITS)[]).forEach((k) => {
    const [lo, hi] = EDIT_LIMITS[k];
    out[k] = clamp(Number.isFinite(e[k]) ? e[k] : NO_EDIT[k], lo, hi);
  });
  out.rotate = ((((Math.round((e.rotate || 0) / 90) % 4) + 4) % 4) * 90) as PhotoEdit["rotate"];
  return out;
}

/** لا يتغير لون أي بكسل (قد يبقى تدوير أو قلب أو قص). */
export function isNeutral(e: PhotoEdit): boolean {
  return (Object.keys(EDIT_LIMITS) as (keyof typeof EDIT_LIMITS)[]).every((k) => e[k] === NO_EDIT[k]);
}

export function isNoEdit(e: PhotoEdit): boolean {
  return isNeutral(e) && e.rotate === 0 && !e.flipH && !e.flipV && isWhole(e.crop);
}

/** جزء الهندسة من التعديل: يبقى عند تغيير الإضاءة أو مقارنة «قبل». */
export const geometryOf = ({ rotate, flipH, flipV, crop, ratio }: PhotoEdit) => ({ rotate, flipH, flipV, crop, ratio });

/** أبعاد الصورة بعد التدوير. */
export const turnedSize = (e: Pick<PhotoEdit, "rotate">, width: number, height: number) =>
  e.rotate === 90 || e.rotate === 270 ? { w: height, h: width } : { w: width, h: height };

/** تدوير ربع دورة: يبقى ما في الإطار في مكانه، بالنسبة المختارة نفسها. */
export function withTurn(e: PhotoEdit, quarters: number, width: number, height: number): PhotoEdit {
  const rotate = ((((e.rotate / 90 + quarters) % 4) + 4) % 4) * 90 as PhotoEdit["rotate"];
  if (!e.crop) return { ...e, rotate };
  const crop = turnCrop(e.crop, quarters);
  const ratio = parseRatio(e.ratio);
  if (!ratio) return { ...e, rotate, crop };
  const before = turnedSize(e, width, height);
  const { w, h } = turnedSize({ rotate }, width, height);
  return { ...e, rotate, crop: fitCrop(w, h, ratio, crop.x + crop.w / 2, crop.y + crop.h / 2, zoomOf(e.crop, before.w, before.h)) };
}

export const withFlip = (e: PhotoEdit, horizontal: boolean, vertical: boolean): PhotoEdit => ({
  ...e,
  flipH: horizontal ? !e.flipH : e.flipH,
  flipV: vertical ? !e.flipV : e.flipV,
  crop: e.crop && flipCrop(e.crop, horizontal, vertical),
});

/** يختار نسبة («4:3») حول مركز القص الحالي، أو null للصورة كاملة. */
export function withRatio(e: PhotoEdit, ratio: string | null, width: number, height: number): PhotoEdit {
  const value = parseRatio(ratio);
  if (!value) return { ...e, ratio: null, crop: null };
  const { w, h } = turnedSize(e, width, height);
  const c = e.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  return { ...e, ratio, crop: fitCrop(w, h, value, c.x + c.w / 2, c.y + c.h / 2) };
}

/** يقص حول المحتوى (بعد إزالة الفراغات)، داخل النسبة المختارة إن وُجدت. */
export function withContent(e: PhotoEdit, content: Crop, width: number, height: number): PhotoEdit {
  const value = parseRatio(e.ratio);
  if (!value) return { ...e, crop: content };
  const { w, h } = turnedSize(e, width, height);
  const c = fitCrop(content.w * w, content.h * h, value);
  return {
    ...e,
    crop: { x: content.x + c.x * content.w, y: content.y + c.y * content.h, w: c.w * content.w, h: c.h * content.h },
  };
}

/** أقصى نسبة قصّ مقبولة قبل التحوّل إلى عرض الصورة كاملة. */
const MAX_CROP = 0.12;

/** cover إذا كان القص طفيفاً، وإلا contain (الصورة كاملة فوق خلفية ضبابية). */
export function chooseFit(width: number, height: number, boxRatio: number): "cover" | "contain" {
  if (!(width > 0) || !(height > 0) || !(boxRatio > 0)) return "contain";
  const r = width / height;
  const cropped = 1 - Math.min(r / boxRatio, boxRatio / r);
  return cropped <= MAX_CROP ? "cover" : "contain";
}

/** أبعاد الملف المرفوع: أطول ضلع `side`، أو 1920 (2560 للبانوراما)، دون تكبير أبداً. */
export function outputSize(width: number, height: number, side?: number): { width: number; height: number } {
  const long = Math.max(width, height);
  const max = side ?? (long / Math.max(1, Math.min(width, height)) > 2.5 ? 2560 : 1920);
  const scale = Math.min(1, max / long);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

const luma = (r: number, g: number, b: number) => (r * 299 + g * 587 + b * 114) / 1000;

function lumaPlane(data: Uint8ClampedArray): Float32Array {
  const out = new Float32Array(data.length >> 2);
  for (let p = 0, i = 0; p < out.length; p++, i += 4) out[p] = luma(data[i], data[i + 1], data[i + 2]);
  return out;
}

/** متوسط 3×3 للإضاءة (الحواف تُكرَّر). */
function blur3(src: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : y;
    const y2 = y < h - 1 ? y + 1 : y;
    for (let x = 0; x < w; x++) {
      const x0 = x > 0 ? x - 1 : x;
      const x2 = x < w - 1 ? x + 1 : x;
      out[y * w + x] =
        (src[y0 * w + x0] + src[y0 * w + x] + src[y0 * w + x2] +
          src[y * w + x0] + src[y * w + x] + src[y * w + x2] +
          src[y2 * w + x0] + src[y2 * w + x] + src[y2 * w + x2]) / 9;
    }
  }
  return out;
}

/** فرق أكبر من هذا = تفصيلة حقيقية (خدش، حافة) لا تُلمَّس عند تقليل التشويش. */
const NOISE_THRESHOLD = 10;

/** يطبّق التعديل على RGBA في مكانه. التدوير يتم على الـcanvas لا هنا. */
export function applyAdjustments(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  edit: PhotoEdit
): void {
  const e = clampEdit(edit);

  // 1) تقليل التشويش (إضاءة فقط، مع الحفاظ على الحواف).
  if (e.denoise > 0) {
    const y = lumaPlane(data);
    const soft = blur3(y, width, height);
    const k = (e.denoise / 100) * 0.6;
    for (let p = 0, i = 0; p < y.length; p++, i += 4) {
      const d = soft[p] - y[p];
      if (Math.abs(d) > NOISE_THRESHOLD) continue;
      data[i] += d * k;
      data[i + 1] += d * k;
      data[i + 2] += d * k;
    }
  }

  // 2) منحنى الإضاءة: يُحسب على الإضاءة ثم تُضرب القنوات بنفس النسبة
  //    فتبقى صبغة اللون كما هي. السقف 255/max يمنع قصّ قناة واحدة.
  if (e.black !== 0 || e.white !== 255 || e.shadows || e.brightness || e.contrast) {
    const lut = new Float32Array(256);
    const range = e.white - e.black;
    for (let v = 0; v < 256; v++) {
      let t = clamp((v - e.black) / range, 0, 1);
      t += (e.shadows / 100) * 1.5 * t * (1 - t) * (1 - t);
      t += (e.brightness / 100) * 0.8 * t * (1 - t) + (e.brightness / 100) * 0.3 * t;
      t = 0.5 + (t - 0.5) * (1 + e.contrast / 100);
      lut[v] = clamp(t, 0, 1) * 255;
    }
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const y = luma(r, g, b);
      const top = Math.max(r, g, b);
      if (y < 1 || top === 0) continue;
      const ratio = Math.min(lut[Math.round(y)] / y, 255 / top);
      data[i] = r * ratio;
      data[i + 1] = g * ratio;
      data[i + 2] = b * ratio;
    }
  }

  // 3) التشبع حول رمادية البكسل (لا يغيّر الصبغة).
  if (e.saturation) {
    const wanted = 1 + e.saturation / 100;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const gray = luma(r, g, b);
      let f = wanted;
      if (f > 1) {
        const hi = Math.max(r, g, b) - gray;
        const lo = gray - Math.min(r, g, b);
        if (hi > 0) f = Math.min(f, (255 - gray) / hi);
        if (lo > 0) f = Math.min(f, gray / lo);
      }
      data[i] = gray + (r - gray) * f;
      data[i + 1] = gray + (g - gray) * f;
      data[i + 2] = gray + (b - gray) * f;
    }
  }

  // 4) الحدة (unsharp mask على الإضاءة).
  if (e.sharpness > 0) {
    const y = lumaPlane(data);
    const soft = blur3(y, width, height);
    const k = (e.sharpness / 100) * 0.9;
    for (let p = 0, i = 0; p < y.length; p++, i += 4) {
      const d = (y[p] - soft[p]) * k;
      data[i] += d;
      data[i + 1] += d;
      data[i + 2] += d;
    }
  }
}

/** يحلّل الإضاءة ويقترح تحسيناً محافظاً. */
export function autoEdit(data: Uint8ClampedArray): PhotoEdit {
  const hist = new Array<number>(256).fill(0);
  let count = 0;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const y = Math.round(luma(data[i], data[i + 1], data[i + 2]));
    hist[y]++;
    sum += y;
    count++;
  }
  if (!count) return { ...NO_EDIT };

  const percentile = (q: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc > count * q) return v;
    }
    return 255;
  };
  const mean = sum / count;
  const low = percentile(0.005);
  const high = percentile(0.995);
  const dark = clamp((105 - mean) / 70, 0, 1); // 0 = إضاءة جيدة، 1 = مظلمة جداً

  return clampEdit({
    ...NO_EDIT,
    // في الصور المظلمة لا نقصّ السواد ولا نزيد التباين: كلاهما يزيدها ظلاماً.
    black: Math.round(Math.min(low, 25) * (1 - clamp(dark * 3, 0, 1))),
    white: Math.max(high, 225),
    shadows: Math.round(dark * 55),
    denoise: Math.round(dark * 40),
    contrast: !dark && high - low < 160 ? 8 : 0,
    saturation: 4,
    sharpness: dark > 0.3 ? 15 : 30, // الحدة تضخّم تشويش الليل
  });
}

/** منذ هذا التاريخ يدمج الموقع علامته في كل صورة يرفعها (مطابق لـsite_stamp.dart). */
const SITE_STAMP_SINCE_MS = 1778861800000;
const SITE_UPLOAD = /listing-images\/[^/]+\/(\d{13})-\d+-[^/]+\.jpg$/;

export function hasSiteStamp(url: string): boolean {
  try {
    const m = SITE_UPLOAD.exec(decodeURIComponent(new URL(url).pathname));
    return !!m && Number(m[1]) >= SITE_STAMP_SINCE_MS;
  } catch {
    return false;
  }
}

/** نطاقات `images.remotePatterns` في next.config.mjs — غيرها يرمي next/image خطأً. */
const OPTIMIZABLE =
  /^https:\/\/(firebasestorage\.googleapis\.com\/v0\/b\/|lh3\.googleusercontent\.com\/|storage\.googleapis\.com\/)/;

export function isOptimizableSrc(src: string): boolean {
  return OPTIMIZABLE.test(src);
}
