import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "@/lib/firebase";
import type { MediaKind } from "@/lib/media/kinds";
import { reportMedia, tracked } from "@/lib/media/report";
import { renderPhoto, type EditChoice } from "./process";

/** أسماء الملفات فريدة ولا يُكتب فوقها، فالتخزين المؤقت لسنة آمن ويقلّل التحميل. */
const CACHE_CONTROL = "public, max-age=31536000, immutable";

/** حدّ قاعدة Storage لصور الإعلانات. */
const STORAGE_LIMIT = 10 * 1024 * 1024;

/** يعالج صورة إعلان ويرفعها إلى listing-images/{uid}/ ويعيد رابطها. */
export async function uploadListingPhoto(
  uid: string,
  file: File,
  index: number,
  choice: EditChoice,
  stamp = true,
  kind: MediaKind = "listing"
): Promise<string> {
  let ready = file;
  // الاسم «<ms>-<n>-<name>.jpg» هو ما يعرف به التطبيق أن العلامة مدمجة.
  let name = "";
  try {
    ready = await renderPhoto(file, file.name || "photo", choice, { stamp, kind });
    const safe = ready.name.replace(/[^\p{L}\p{N}._-]+/gu, "-").toLowerCase();
    name = `${Date.now()}-${index}-${safe}`;
  } catch (err) {
    reportMedia(kind, "image", "process", "compress", file);
    // تعذّرت المعالجة: نرفع الأصل إن قبلته القواعد، باسم لا يدّعي وجود العلامة.
    const ok = /^image\/(jpeg|png|webp)$/.test(file.type) && file.size < STORAGE_LIMIT;
    if (!ok) throw err;
    name = `${Date.now()}-original-${index}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
  }
  const target = ref(storage, `listing-images/${uid}/${name}`);
  await tracked(kind, "image", ready, () => uploadBytes(target, ready, { contentType: ready.type, cacheControl: CACHE_CONTROL }));
  return getDownloadURL(target);
}
