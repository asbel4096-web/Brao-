import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { storage } from "@/lib/firebase";
import { madeFrom } from "@/lib/listing-image/process";
import type { MediaKind } from "@/lib/media/kinds";
import { reportMedia, tooBig, tracked } from "@/lib/media/report";
import { photoLimits } from "@/lib/media/settings";

/**
 * Centralized storage helpers لرفع ملفات المعرض إلى Firebase Storage.
 *
 * البنية في Storage:
 *   users/{uid}/dealer/logo.jpg           (واحد)
 *   users/{uid}/dealer/cover.jpg          (واحد)
 *   users/{uid}/dealer/gallery/{n}.jpg    (حتى 12)
 *   users/{uid}/dealer/stories/{id}.jpg   (متعدد، يُحذف عند انتهاء صلاحية القصة)
 */

export interface UploadResult {
  url: string;
  path: string;
}

/** فحوص أساسية على الصورة قبل الرفع. `maxMB` ما لم تحدّد لوحة الإدارة غيره لهذا النوع. */
export async function validateImageFile(
  file: File,
  opts: { kind: MediaKind; maxMB: number; allowedTypes?: string[] }
): Promise<{ ok: boolean; error?: string }> {
  const allowedTypes = opts.allowedTypes || [
    "image/jpeg",
    "image/png",
    "image/webp",
  ];

  if (!file) return { ok: false, error: "لا يوجد ملف" };
  if (!allowedTypes.includes(file.type)) {
    reportMedia(opts.kind, "image", "rejected", "type", file);
    return {
      ok: false,
      error: `صيغة غير مدعومة. المسموح: JPG, PNG, WebP`,
    };
  }
  const error = await tooBig(file, opts.kind, opts.maxMB);
  return error ? { ok: false, error } : { ok: true };
}

/**
 * ضغط صورة client-side قبل الرفع (يوفّر bandwidth + storage).
 * - يُحوّل لـJPEG بـquality 0.85
 * - يُصغّر إلى أقصى عرض/ارتفاع
 *
 * يُرجع Blob قابل للرفع كـFile.
 */
export async function compressImage(
  file: File,
  maxDimension: number,
  quality: number,
  kind: MediaKind
): Promise<File> {
  // لا تضغط لو الصورة صغيرة أصلاً (< 500KB)، أو جاهزة من محرر الصور.
  const limits = await photoLimits(kind);
  if ((file.size < 500 * 1024 && !limits.side) || madeFrom(file)) return file;
  if (limits.side) maxDimension = limits.side;
  if (limits.quality) quality = limits.quality / 100;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        // حساب الأبعاد الجديدة
        let w = img.width;
        let h = img.height;
        if (w > maxDimension || h > maxDimension) {
          if (w > h) {
            h = (h * maxDimension) / w;
            w = maxDimension;
          } else {
            w = (w * maxDimension) / h;
            h = maxDimension;
          }
        }

        // رسم على canvas
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        // إخراج blob
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            // إنشاء File جديد بنفس الاسم
            const compressed = new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
              type: "image/jpeg",
              lastModified: Date.now(),
            });
            resolve(compressed);
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => reject(new Error("فشل تحميل الصورة"));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error("فشل قراءة الملف"));
    reader.readAsDataURL(file);
  });
}

/**
 * قصّ الصورة لنسبة عرض/ارتفاع محدّدة (قصّ من المركز - center crop).
 * مثال: aspect=1 للـlogo (مربّع)، aspect=16/9 للـcover.
 * يحافظ على أكبر مساحة ممكنة من المركز ويزيل الأطراف الزائدة،
 * فلا تظهر الصورة مشوّهة أو بنسبة خاطئة.
 */
export async function cropToAspect(
  file: File,
  aspect: number
): Promise<File> {
  if (madeFrom(file)) return file; // قصّها المستخدم بنفسه في محرر الصور
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        const srcW = img.width;
        const srcH = img.height;
        const srcAspect = srcW / srcH;

        // حساب منطقة القصّ (center crop)
        let cropW = srcW;
        let cropH = srcH;
        if (srcAspect > aspect) {
          // الصورة أعرض من المطلوب → نقصّ العرض
          cropW = srcH * aspect;
        } else {
          // الصورة أطول من المطلوب → نقصّ الارتفاع
          cropH = srcW / aspect;
        }
        const sx = (srcW - cropW) / 2;
        const sy = (srcH - cropH) / 2;

        const canvas = document.createElement("canvas");
        canvas.width = cropW;
        canvas.height = cropH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            resolve(
              new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
                type: "image/jpeg",
                lastModified: Date.now(),
              })
            );
          },
          "image/jpeg",
          0.92
        );
      };
      img.onerror = () => reject(new Error("فشل تحميل الصورة"));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error("فشل قراءة الملف"));
    reader.readAsDataURL(file);
  });
}

/**
 * رفع صورة LOGO المعرض (يُقصّ لمربّع 1:1 ثم يُضغط).
 */
export async function uploadDealerLogo(
  uid: string,
  file: File
): Promise<UploadResult> {
  const cropped = await cropToAspect(file, 1); // 1:1 مربّع
  const compressed = await compressImage(cropped, 800, 0.9, "logo");
  const path = `users/${uid}/dealer/logo.jpg`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, compressed, {
    contentType: "image/jpeg",
    cacheControl: "public, max-age=31536000",
  });
  const url = await getDownloadURL(ref);
  return { url, path };
}

/**
 * رفع صورة COVER المعرض.
 */
export async function uploadDealerCover(
  uid: string,
  file: File
): Promise<UploadResult> {
  const cropped = await cropToAspect(file, 16 / 9); // 16:9 غلاف
  const compressed = await compressImage(cropped, 1920, 0.85, "cover");
  const path = `users/${uid}/dealer/cover.jpg`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, compressed, {
    contentType: "image/jpeg",
    cacheControl: "public, max-age=31536000",
  });
  const url = await getDownloadURL(ref);
  return { url, path };
}

/**
 * رفع صورة لمعرض الصور (gallery).
 * كل صورة باسم فريد عشوائي.
 */
export async function uploadGalleryImage(
  uid: string,
  file: File
): Promise<UploadResult> {
  const compressed = await compressImage(file, 1600, 0.85, "listing");
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/dealer/gallery/${id}.jpg`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, compressed, {
    contentType: "image/jpeg",
    cacheControl: "public, max-age=31536000",
  });
  const url = await getDownloadURL(ref);
  return { url, path };
}

/**
 * رفع صورة لقصة (story).
 */
export async function uploadStoryImage(
  uid: string,
  file: File
): Promise<UploadResult> {
  const compressed = await compressImage(file, 1080, 0.85, "story");
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/dealer/stories/${id}.jpg`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, compressed, {
    contentType: "image/jpeg",
    cacheControl: "public, max-age=31536000",
  });
  const url = await getDownloadURL(ref);
  return { url, path };
}

/**
 * استخراج storage path من URL.
 * مفيد لحذف ملف من Storage عند حذف صورة.
 */
export function pathFromDownloadURL(url: string): string | null {
  try {
    // Firebase Storage URL: https://firebasestorage.googleapis.com/v0/b/{bucket}/o/{path}?...
    const match = url.match(/\/o\/([^?]+)/);
    if (!match) return null;
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

/**
 * حذف صورة من Storage (best-effort - لا يُفشل لو الملف غير موجود).
 */
export async function deleteImageByURL(url: string): Promise<void> {
  const path = pathFromDownloadURL(url);
  if (!path) return;
  try {
    const ref = storageRef(storage, path);
    await deleteObject(ref);
  } catch {
    // قد يكون الملف محذوفاً سابقاً - تجاهل
  }
}
