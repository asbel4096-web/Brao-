import "server-only";
import { gunzipSync, gzipSync } from "node:zlib";
import { getStorage } from "firebase-admin/storage";
import { getAdminApp } from "@/lib/admin/api-helpers";
import { ADMIN_FOLDER, type MediaIndex } from "./core";

/** ملفات مركز الوسائط نفسه، في مجلد لا تقرؤه القواعد لأي عميل. */
export const INDEX = `${ADMIN_FOLDER}index.json.gz`;
export const SCAN = `${ADMIN_FOLDER}scan.json.gz`;

export function bucket() {
  const name = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!name) throw new Error("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET غير مضبوط");
  return getStorage(getAdminApp()).bucket(name);
}

export const codeOf = (e: unknown) => Number((e as { code?: unknown } | null)?.code) || 0;

export interface Stored<T> {
  value: T;
  /** نسخة الملف: لا يُكتب فوق نسخة كتبها غيرنا. */
  generation: string;
}

async function generationOf(name: string): Promise<string | null> {
  try {
    const [meta] = await bucket().file(name).getMetadata();
    return String(meta.generation);
  } catch (e) {
    if (codeOf(e) === 404) return null;
    throw e;
  }
}

export async function load<T>(name: string): Promise<Stored<T> | null> {
  const generation = await generationOf(name);
  if (!generation) return null;
  const [data] = await bucket().file(name).download({ decompress: false });
  // المحاكي وبعض الوسطاء يعيدونه مفكوكاً.
  const raw = data[0] === 0x1f && data[1] === 0x8b ? gunzipSync(data) : data;
  return { value: JSON.parse(raw.toString("utf8")) as T, generation };
}

/** «0» = يجب ألا يكون موجوداً. */
export async function save(name: string, value: unknown, generation: string): Promise<string> {
  const file = bucket().file(name);
  await file.save(gzipSync(JSON.stringify(value)), {
    resumable: false, contentType: "application/gzip",
    metadata: { cacheControl: "private, no-store" },
    preconditionOpts: { ifGenerationMatch: generation },
  });
  return String(file.metadata.generation ?? (await generationOf(name)));
}

let kept: Stored<MediaIndex> | null = null;

/** نتيجة آخر فحص مكتمل. تبقى في الذاكرة ما لم تتغير. */
export async function loadIndex(): Promise<Stored<MediaIndex> | null> {
  const generation = await generationOf(INDEX);
  if (!generation) return (kept = null);
  if (kept?.generation !== generation) kept = await load<MediaIndex>(INDEX);
  return kept;
}

export const forgetIndex = () => void (kept = null);
