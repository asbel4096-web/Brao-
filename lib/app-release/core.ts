/**
 * بيان إصدار تطبيق أندرويد (latest.json) — منطق خالص بلا Next ليُختبر وحده.
 * الملف يُنشر بجانب الـ APK على نطاق التنزيل، فيتغيّر الإصدار دون إعادة نشر الموقع.
 */

export interface AppRelease {
  versionName: string;
  versionCode: number;
  sizeBytes: number;
  publishedAt: string;
  minSdk: number;
  sha256: string;
  apkUrl: string;
  notes: string[];
}

const positiveInt = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v > 0;

/** يُرجع null لأي بيان ناقص، أو رابط APK خارج `${baseUrl}/android/`. */
export function parseRelease(data: unknown, baseUrl: string): AppRelease | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;

  const { versionName, versionCode, sizeBytes, publishedAt, minSdk, sha256, apkUrl } = d;
  if (typeof versionName !== "string" || !versionName.trim()) return null;
  if (!positiveInt(versionCode) || !positiveInt(sizeBytes) || !positiveInt(minSdk)) return null;
  if (typeof publishedAt !== "string" || Number.isNaN(Date.parse(publishedAt))) return null;
  if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return null;
  if (typeof apkUrl !== "string") return null;

  // new URL يطبّع ".." فلا يمكن الالتفاف على البادئة.
  let url: URL;
  try {
    url = new URL(apkUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.href !== apkUrl) return null;
  if (!url.href.startsWith(`${baseUrl}/android/`) || !url.pathname.endsWith(".apk")) return null;

  const notes = Array.isArray(d.notes)
    ? d.notes.filter((n): n is string => typeof n === "string" && n.trim() !== "")
    : [];

  return { versionName, versionCode, sizeBytes, publishedAt, minSdk, sha256, apkUrl, notes };
}

export function formatSize(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} م.ب`;
}

const ANDROID_BY_API: Record<number, string> = {
  23: "6.0",
  24: "7.0",
  25: "7.1",
  26: "8.0",
  27: "8.1",
  28: "9",
  29: "10",
  30: "11",
};

export function androidLabel(minSdk: number): string {
  const v = ANDROID_BY_API[minSdk];
  return v ? `Android ${v} أو أحدث` : `Android (API ${minSdk}) أو أحدث`;
}
