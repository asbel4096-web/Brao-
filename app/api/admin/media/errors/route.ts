import { NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { getAdminApp, getAdminFirestore, jsonError, verifyAdminRequest } from "@/lib/admin/api-helpers";
import { DAY } from "@/lib/media-admin/core";
import type { MediaError } from "@/lib/media-admin/errors";

/** GET ?days=1|7|30 — أخطاء الرفع والملفات المرفوضة، الأحدث أولاً. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX = 500;
export type ShownError = MediaError & { count: number; at: number };

export async function GET(request: Request) {
  const caller = await verifyAdminRequest(request, "content.edit");
  if (caller instanceof NextResponse) return caller;
  const days = [1, 7, 30].find((d) => String(d) === new URL(request.url).searchParams.get("days")) ?? 7;
  try {
    const snap = await getAdminFirestore(getAdminApp()).collection("mediaErrors")
      .where("at", ">=", Timestamp.fromMillis(Date.now() - days * DAY)).orderBy("at", "desc").limit(MAX).get();
    const items = snap.docs.map((d) => {
      const { kind, media, stage, reason, bytes, platform, version, count, at } = d.data();
      return { kind, media, stage, reason, bytes, platform, version, count, at: (at as Timestamp).toMillis() } as ShownError;
    });
    return NextResponse.json({ ok: true, items, more: snap.size === MAX });
  } catch (e) {
    console.error("[media] errors:", (e as Error).message);
    return jsonError("تعذّر تحميل السجل.", 500);
  }
}
