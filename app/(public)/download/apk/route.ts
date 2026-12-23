import { NextResponse } from "next/server";
import { getLatestRelease } from "@/lib/app-release/server";

export const dynamic = "force-dynamic";

/** الرابط الثابت: bratshocar.com/download/apk يحوّل دائماً إلى أحدث APK. */
export async function GET(request: Request) {
  const release = await getLatestRelease();
  const target = release ? release.apkUrl : new URL("/download", request.url);
  return NextResponse.redirect(target, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });
}
