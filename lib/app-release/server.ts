import { parseRelease, type AppRelease } from "./core";

/** نطاق التنزيل الرسمي (Cloudflare R2). يمكن تغييره بمتغيّر بيئة للمعاينة. */
const BASE_URL = (process.env.APP_DOWNLOAD_BASE_URL || "https://downloads.bratshocar.com").replace(
  /\/$/,
  "",
);

/** null = لم يُنشر إصدار بعد أو تعذّر الوصول إليه. */
export async function getLatestRelease(): Promise<AppRelease | null> {
  try {
    const res = await fetch(`${BASE_URL}/android/latest.json`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return parseRelease(await res.json(), BASE_URL);
  } catch {
    return null;
  }
}
