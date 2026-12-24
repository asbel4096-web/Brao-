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
  isNoEdit,
  outputSize,
  type PhotoEdit,
} from "./core";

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

/** يرسم الصورة (بعد التدوير) على canvas بأطول ضلع `maxSide` أو بحجم الرفع. */
export function drawPhoto(
  source: PhotoSource,
  rotate: PhotoEdit["rotate"],
  maxSide?: number
): HTMLCanvasElement {
  const sw = source.width;
  const sh = source.height;
  const out = outputSize(sw, sh);
  const k = maxSide ? Math.min(1, maxSide / Math.max(out.width, out.height)) : 1;
  const w = Math.max(1, Math.round(out.width * k));
  const h = Math.max(1, Math.round(out.height * k));
  const turned = rotate === 90 || rotate === 270;

  const canvas = document.createElement("canvas");
  canvas.width = turned ? h : w;
  canvas.height = turned ? w : h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas غير مدعوم");
  // خلفية بيضاء: PNG الشفافة تصير سوداء في JPEG بدونها.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotate * Math.PI) / 180);
  ctx.drawImage(source, -w / 2, -h / 2, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

export function editCanvas(canvas: HTMLCanvasElement, edit: PhotoEdit): void {
  if (isNoEdit({ ...edit, rotate: 0 })) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyAdjustments(image.data, canvas.width, canvas.height, edit);
  ctx.putImageData(image, 0, 0);
}

export function analyzePhoto(source: PhotoSource): PhotoEdit {
  const small = drawPhoto(source, 0, 256);
  const ctx = small.getContext("2d");
  if (!ctx) return { ...NO_EDIT };
  return autoEdit(ctx.getImageData(0, 0, small.width, small.height).data);
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("تعذّر حفظ الصورة."))),
      "image/jpeg",
      QUALITY
    );
  });
}

/** يُنتج ملف الرفع النهائي. `stamp: false` للصور التي تحمل العلامة أصلاً. */
export async function renderPhoto(
  file: Blob,
  name: string,
  choice: EditChoice,
  { stamp = true, maxSide }: { stamp?: boolean; maxSide?: number } = {}
): Promise<File> {
  const source = await loadPhoto(file);
  try {
    const edit = choice === "auto" ? analyzePhoto(source) : choice;
    const canvas = drawPhoto(source, edit.rotate, maxSide);
    editCanvas(canvas, edit);
    if (stamp) {
      const ctx = canvas.getContext("2d");
      if (ctx) drawBratshoWatermark(ctx, canvas.width, canvas.height);
    }
    const blob = await toJpeg(canvas);
    return new File([blob], `${name.replace(/\.[^.]+$/, "")}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    releasePhoto(source);
  }
}
