import { NextResponse } from "next/server";
import { FieldValue, getAdminApp, getAdminFirestore, jsonError, logAdminAction, verifyAdminRequest } from "@/lib/admin/api-helpers";
import { checkRatios } from "@/lib/media/kinds";
import { checkLimits } from "@/lib/media/limits";

/**
 * POST { ratios: { listing: "4:3", … }, photos?, videos?, appSizes? } — إعدادات الوسائط، في config/media.
 * photos و videos معاً أو لا شيء منهما (lib/media/limits.ts). ما لم يُرسل يبقى كما هو.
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
  const limits = body.photos || body.videos ? checkLimits(body) : {};
  if (!limits) return jsonError("قيمة خارج الحدود المسموحة", 400);

  const { appSizes } = body;
  if (appSizes !== undefined && typeof appSizes !== "boolean") return jsonError("قيمة غير صالحة", 400);

  const ref = getAdminFirestore(getAdminApp()).collection("config").doc("media");
  const before = (await ref.get()).data() ?? {};
  const after = { ratios, ...limits, ...(appSizes === undefined ? {} : { appSizes }) };
  await ref.set({ ...after, updatedAt: FieldValue.serverTimestamp() }, { mergeFields: [...Object.keys(after), "updatedAt"] });
  await logAdminAction({
    adminUid: caller.uid,
    action: "media_ratios_update",
    targetType: "config",
    targetId: "media",
    before: Object.fromEntries(Object.keys(after).map((k) => [k, before[k] ?? null])),
    after,
  });
  return NextResponse.json({ ok: true });
}
