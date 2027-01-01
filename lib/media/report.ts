import { auth } from "@/lib/firebase";
import { reasonOf, type ErrorKind, type MediaError, type Reason, type Stage } from "@/lib/media-admin/errors";
import type { MediaKind } from "./kinds";
import { photoLimits } from "./settings";

const MAX_PER_VISIT = 20;
let sent = 0;

/** يسجل الخطأ في مركز الوسائط دون اسم الملف أو المستخدم. لا ينتظره أحد، وفشله لا يغيّر شيئاً. */
export function reportMedia(kind: ErrorKind, media: MediaError["media"], stage: Stage, reason: Reason, file?: Blob | null): void {
  const user = auth.currentUser;
  if (!user || sent >= MAX_PER_VISIT) return;
  sent++;
  void user.getIdToken().then((token) =>
    fetch("/api/media/errors", {
      method: "POST",
      keepalive: true,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ kind, media, stage, reason, bytes: file?.size ?? 0, platform: "web" }),
    })
  ).catch(() => {});
}

/** ينفّذ الرفع `send`، ويسجل فشله ثم يعيد الخطأ كما هو. */
export async function tracked<T>(kind: ErrorKind, media: MediaError["media"], file: Blob, send: () => PromiseLike<T>): Promise<T> {
  try {
    return await send();
  } catch (e) {
    // إلغاء المستخدم ليس خطأً.
    if ((e as { code?: string } | null)?.code !== "storage/canceled") reportMedia(kind, media, "upload", reasonOf(e), file);
    throw e;
  }
}

const stored = new WeakSet<File>();

/** صورة منشورة جُلبت للتعديل: حد الحجم للصور الجديدة فقط. */
export function markStored(file: File): File {
  stored.add(file);
  return file;
}

/** رسالة الرفض إن كانت الصورة أكبر من حد لوحة الإدارة (أو `mb` إن لم يُحدَّد)، وإلا "". */
export async function tooBig(file: File, kind: MediaKind, mb = Infinity): Promise<string> {
  if (stored.has(file)) return "";
  const max = (await photoLimits(kind)).mb ?? mb;
  if (file.size <= max * 1024 * 1024) return "";
  reportMedia(kind, "image", "rejected", "size", file);
  return `حجم الصورة أكبر من ${max} ميجابايت.`;
}

/** الصور المقبولة الحجم من مجموعة مختارة، ورسالة عمّا استُبعد. */
export async function withinSize(files: File[], kind: MediaKind): Promise<{ files: File[]; refused: string }> {
  const kept: File[] = [];
  let refused = "";
  for (const f of files) {
    const why = await tooBig(f, kind);
    if (why) refused = why;
    else kept.push(f);
  }
  return { files: kept, refused };
}
