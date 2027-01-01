/** سجل أخطاء الرفع (mediaErrors) — القيم نفسها في lib/core/media/media_errors.dart في التطبيق. */
import { KINDS, MEDIA_KINDS, type MediaKind } from "../media/kinds";

export const STAGES = { rejected: "ملف مرفوض", process: "خطأ في المعالجة", upload: "خطأ في الرفع" } as const;
export const REASONS = {
  type: "نوع غير مدعوم",
  size: "الحجم أكبر من المسموح",
  empty: "ملف فارغ",
  unreadable: "تعذّرت قراءته",
  duration: "مدة الفيديو غير مسموحة",
  shape: "أبعاد غير مدعومة",
  compress: "فشل الضغط أو القص",
  network: "انقطاع الاتصال أو انتهاء المهلة",
  denied: "رفضته قواعد التخزين",
  unknown: "سبب غير معروف",
} as const;
export const PLATFORMS = { web: "الموقع", android: "أندرويد", ios: "آيفون" } as const;
export const errorKindLabel = (kind: string) => (kind in KINDS ? KINDS[kind as MediaKind].label : "غير محدد");

export type Stage = keyof typeof STAGES;
export type Reason = keyof typeof REASONS;
export type ErrorKind = MediaKind | "other";

export interface MediaError {
  kind: ErrorKind;
  media: "image" | "video";
  stage: Stage;
  reason: Reason;
  /** حجم الملف، أو 0 إن لم يُعرف. */
  bytes: number;
  platform: keyof typeof PLATFORMS;
  version: string;
}

const has = <T extends object>(o: T, k: unknown): k is keyof T => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);

/** لا يمر إلا ما هو معروف: لا نص حر يصل إلى السجل. */
export function parseError(body: unknown): MediaError | null {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (!has(STAGES, b.stage) || !has(REASONS, b.reason) || !has(PLATFORMS, b.platform)) return null;
  if (b.media !== "image" && b.media !== "video") return null;
  const bytes = typeof b.bytes === "number" && Number.isFinite(b.bytes) && b.bytes > 0 ? Math.min(Math.round(b.bytes), 1e11) : 0;
  return {
    kind: MEDIA_KINDS.includes(b.kind as MediaKind) ? (b.kind as MediaKind) : "other",
    media: b.media, stage: b.stage, reason: b.reason, bytes, platform: b.platform,
    version: typeof b.version === "string" && /^[\w.+-]{1,20}$/.test(b.version) ? b.version : "",
  };
}

/** سبب خطأ من Firebase Storage أو الشبكة. */
export function reasonOf(error: unknown): Reason {
  const code = String((error as { code?: unknown } | null)?.code ?? "");
  if (/unauthorized|unauthenticated|permission-denied/.test(code)) return "denied";
  if (/retry-limit|network|unavailable|deadline|canceled/.test(code) || (error as Error | null)?.name === "TimeoutError") return "network";
  return "unknown";
}
