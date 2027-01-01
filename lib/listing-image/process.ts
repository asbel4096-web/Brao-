/**
 * معالجة صور الإعلانات في المتصفح: فكّ → تدوير → تحسين → تصغير → علامة → JPEG.
 * ترميز واحد فقط، ولا يُرفع إلا ملف واحد لكل صورة.
 *
 * الملف المرفوع JPEG دائماً (التطبيق يعتمد على امتداد .jpg لمعرفة أن العلامة
 * مدمجة)؛ أما WebP/AVIF فيقدّمها مُحسّن Next.js عند العرض.
 */
import { drawBratshoWatermark } from "@/lib/image-watermark";
import {
  NO_EDIT,
  applyAdjustments,
  autoEdit,
  isNeutral,
  isNoEdit,
  outputSize,
  turnedSize,
  type PhotoEdit,
} from "./core";
import { type Crop, cropPixels, findContent } from "../media/geometry";
import { KINDS, type MediaKind } from "../media/kinds";
import { photoLimits } from "../media/settings";

/** "auto" = تحليل تلقائي للصورة نفسها. */
export type EditChoice = PhotoEdit | "auto";

export type PhotoSource = ImageBitmap | HTMLImageElement;

const QUALITY = 0.85;

export async function loadPhoto(file: Blob): Promise<PhotoSource> {
  try {
    // يطبّق دوران EXIF (صور الهواتف العمودية).
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("تعذّرت قراءة الصورة. استخدم صورة JPG أو PNG أو WebP."));
      };
      img.src = url;
    });
  }
}

export function releasePhoto(source: PhotoSource): void {
  if ("close" in source) source.close();
}

type Geometry = Pick<PhotoEdit, "rotate" | "flipH" | "flipV" | "crop">;

/** يرسم الصورة (تدوير ← قلب ← قص) على canvas بأطول ضلع `maxSide` أو بحجم الرفع (`side` من لوحة الإدارة). */
export function drawPhoto(source: PhotoSource, geometry: Geometry, maxSide?: number, side?: number): HTMLCanvasElement {
  const { width: sw, height: sh } = source;
  const turned = turnedSize(geometry, sw, sh);
  // القص من الدقة الأصلية، ثم التصغير: لا تضيع جودة عند التكبير.
  const cut = cropPixels(geometry.crop, turned.w, turned.h);
  const out = outputSize(cut.w, cut.h, side);
  const k = maxSide ? Math.min(1, maxSide / Math.max(out.width, out.height)) : 1;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(out.width * k));
  canvas.height = Math.max(1, Math.round(out.height * k));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas غير مدعوم");
  // خلفية بيضاء: PNG الشفافة تصير سوداء في JPEG بدونها.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.scale(canvas.width / cut.w, canvas.height / cut.h);
  ctx.translate(turned.w / 2 - cut.x, turned.h / 2 - cut.y);
  ctx.scale(geometry.flipH ? -1 : 1, geometry.flipV ? -1 : 1);
  ctx.rotate((geometry.rotate * Math.PI) / 180);
  ctx.drawImage(source, -sw / 2, -sh / 2, sw, sh);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

export function editCanvas(canvas: HTMLCanvasElement, edit: PhotoEdit): void {
  if (isNeutral(edit)) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyAdjustments(image.data, canvas.width, canvas.height, edit);
  ctx.putImageData(image, 0, 0);
}

/** يبحث عن حواف فارغة حول المحتوى، بعد التدوير والقلب. */
export function contentOf(source: PhotoSource, geometry: Geometry): Crop | null {
  const small = drawPhoto(source, { ...geometry, crop: null }, 400);
  const ctx = small.getContext("2d");
  return ctx && findContent(ctx.getImageData(0, 0, small.width, small.height).data, small.width, small.height);
}

export function analyzePhoto(source: PhotoSource): PhotoEdit {
  const small = drawPhoto(source, NO_EDIT, 256);
  const ctx = small.getContext("2d");
  if (!ctx) return { ...NO_EDIT };
  return autoEdit(ctx.getImageData(0, 0, small.width, small.height).data);
}

/** `percent` من لوحة الإدارة. */
function toJpeg(canvas: HTMLCanvasElement, percent = QUALITY * 100): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("تعذّر حفظ الصورة."))),
      "image/jpeg",
      percent / 100
    );
  });
}

/** ملفات أنتجها المحرر، مع أصلها وتعديلها: يُعاد فتحها من الأصل ولا تُرمَّز مرتين. */
const made = new WeakMap<Blob, { original: File; edit: PhotoEdit }>();

export const madeFrom = (file: Blob) => made.get(file);

/** صورة جاهزة للرفع من محرر الصور، بلا علامة مائية. */
export async function renderEdited(original: File, edit: PhotoEdit, kind: MediaKind): Promise<File> {
  const file = await renderPhoto(original, original.name || "photo", edit, { stamp: false, maxSide: KINDS[kind].maxSide, kind });
  made.set(file, { original, edit });
  return file;
}

/** نسخة من صورة المحرر مرسوم فوقها؛ فتحها في المحرر يعود إلى أصلها. */
export async function burnPhoto(
  file: File,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  quality?: number
): Promise<File> {
  const source = await loadPhoto(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas غير مدعوم");
    ctx.drawImage(source, 0, 0);
    draw(ctx, canvas.width, canvas.height);
    const out = new File([await toJpeg(canvas, quality)], file.name, { type: "image/jpeg", lastModified: Date.now() });
    const from = made.get(file);
    if (from) made.set(out, from);
    return out;
  } finally {
    releasePhoto(source);
  }
}

/**
 * يُنتج ملف الرفع النهائي. `stamp: false` للصور التي تحمل العلامة أصلاً.
 * مع `kind` تسري أبعاد لوحة الإدارة وجودتها لهذا النوع.
 */
export async function renderPhoto(
  file: Blob,
  name: string,
  choice: EditChoice,
  { stamp = true, maxSide, kind }: { stamp?: boolean; maxSide?: number; kind?: MediaKind } = {}
): Promise<File> {
  if (!stamp && !maxSide && choice !== "auto" && isNoEdit(choice) && made.has(file)) return file as File;
  const { side, quality } = kind ? await photoLimits(kind) : {};
  const source = await loadPhoto(file);
  try {
    const edit = choice === "auto" ? analyzePhoto(source) : choice;
    const canvas = drawPhoto(source, edit, side ? undefined : maxSide, side);
    editCanvas(canvas, edit);
    if (stamp) {
      const ctx = canvas.getContext("2d");
      if (ctx) drawBratshoWatermark(ctx, canvas.width, canvas.height);
    }
    const blob = await toJpeg(canvas, quality);
    return new File([blob], `${name.replace(/\.[^.]+$/, "")}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    releasePhoto(source);
  }
}
