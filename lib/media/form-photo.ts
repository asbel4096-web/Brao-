import { isOptimizableSrc } from "@/lib/listing-image/core";
import { madeFrom } from "@/lib/listing-image/process";
import { editPhoto } from "./edit-photo";
import type { MediaKind } from "./kinds";
import { markStored } from "./report";

/** جلب صورة مخزّنة من نفس النطاق (Storage لا يسمح بقراءتها من canvas مباشرة). */
export async function fetchStored(url: string): Promise<File> {
  const src = isOptimizableSrc(url) ? `/_next/image?url=${encodeURIComponent(url)}&w=1920&q=90` : url;
  const res = await fetch(src);
  if (!res.ok) throw new Error("fetch failed");
  const blob = await res.blob();
  return markStored(new File([blob], "photo.jpg", { type: blob.type || "image/jpeg" }));
}

/** الأصل الذي اختاره المستخدم، لمقارنة التكرار بعد التعديل. */
export const originalOf = (file: File): File => madeFrom(file)?.original ?? file;

/**
 * يعدّل صورة من نموذج يحفظ صوره بمفاتيح («local:…» أو رابط) في `files`.
 * يعيد المفتاح الجديد، أو null إن لم يتغير شيء: الصورة المنشورة تبقى برابطها ولا تُرفع ثانية.
 */
export async function editFormPhoto(key: string, files: Record<string, File>, kind: MediaKind): Promise<string | null> {
  const file = files[key] ?? (await fetchStored(key));
  const out = await editPhoto(file, kind);
  if (!out || out === file) return null;
  const next = `local:${crypto.randomUUID()}`;
  files[next] = out;
  return next;
}
