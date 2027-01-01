import { NextResponse } from "next/server";
import { jsonError, logAdminAction, verifyAdminRequest } from "@/lib/admin/api-helpers";
import { ShortScan, cancelScan, startScan, stepScan } from "@/lib/media-admin/scan";

/** POST { action: "start" } · { action: "step" | "cancel", id } — الصفحة تطلب الخطوات واحدة بعد الأخرى. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const caller = await verifyAdminRequest(request, "content.edit");
  if (caller instanceof NextResponse) return caller;
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";

  try {
    if (body?.action === "start") {
      const scan = await startScan();
      await logAdminAction({ adminUid: caller.uid, action: "media_scan_start", targetType: "media", targetId: scan.id });
      return NextResponse.json({ ok: true, scan });
    }
    if (body?.action === "cancel" && id) {
      await cancelScan(id);
      return NextResponse.json({ ok: true });
    }
    if (body?.action === "step" && id) {
      const scan = await stepScan(id);
      if (!scan) return jsonError("انتهى هذا الفحص أو أُلغي.", 410);
      return NextResponse.json(scan === "busy" ? { ok: true, busy: true } : { ok: true, scan });
    }
    return jsonError("طلب غير صالح", 400);
  } catch (e) {
    console.error("[media] scan:", (e as Error).message);
    if (e instanceof ShortScan) return jsonError("لم تُقرأ قاعدة البيانات كاملة، فأُلغي الفحص. أعد المحاولة.", 410);
    return jsonError("تعذّرت خطوة الفحص.", 500);
  }
}
