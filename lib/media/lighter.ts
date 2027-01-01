import { NO_EDIT } from "@/lib/listing-image/core";
import { renderPhoto } from "@/lib/listing-image/process";
import type { MediaKind } from "./kinds";
import { reportMedia } from "./report";
import { photoLimits } from "./settings";

/** حد قواعد التخزين لهذه المسارات. */
const LIMIT = 10 * 1024 * 1024;

/** صور تُرفع كما اختيرت ما لم تحدّد لوحة الإدارة أبعاداً أو جودة لها، أو تتجاوز حد القواعد. */
export async function lighter(file: File, kind: MediaKind): Promise<File> {
  const { side, quality } = await photoLimits(kind);
  if (!side && !quality && file.size < LIMIT) return file;
  return renderPhoto(file, file.name || "photo", NO_EDIT, { stamp: false, kind }).catch(() => {
    reportMedia(kind, "image", "process", "compress", file);
    return file;
  });
}
