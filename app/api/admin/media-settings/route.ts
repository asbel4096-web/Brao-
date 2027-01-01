import { NextResponse } from "next/server";
import { FieldValue, getAdminApp, getAdminFirestore, jsonError, logAdminAction, verifyAdminRequest } from "@/lib/admin/api-helpers";
import { checkRatios } from "@/lib/media/kinds";

/**
 * POST { ratios: { listing: "4:3", … } } — نسب قص الصور، في config/media.
 * الوثيقة تُقرأ من التطبيق والموقع مباشرة، ولا تُكتب إلا من هنا.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const caller = await verifyAdminRequest(request, "content.edit");
  if (caller instanceof NextResponse) return caller;

  const body = await request.json().catch(() => null);
  const ratios = checkRatios(body?.ratios);
  if (!ratios) return jsonError("نسبة غير صالحة", 400);

  const ref = getAdminFirestore(getAdminApp()).collection("config").doc("media");
  await ref.set({ ratios, updatedAt: FieldValue.serverTimestamp() }, { mergeFields: ["ratios", "updatedAt"] });
  await logAdminAction({
    adminUid: caller.uid,
    action: "media_ratios_update",
    targetType: "config",
    targetId: "media",
    after: { ratios },
  });
  return NextResponse.json({ ok: true });
}
