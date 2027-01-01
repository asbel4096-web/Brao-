import { NextResponse } from "next/server";
import { jsonError, logAdminAction, verifyAdminRequest } from "@/lib/admin/api-helpers";
import { runTrash, type TrashAction } from "@/lib/media-admin/trash";

/** POST { action: "trash" | "restore" | "purge", names: [حتى 50 مساراً] } */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX = 50;
const ACTIONS: TrashAction[] = ["trash", "restore", "purge"];

export async function POST(request: Request) {
  const caller = await verifyAdminRequest(request, "content.edit");
  if (caller instanceof NextResponse) return caller;
  const body = await request.json().catch(() => null);
  const names: unknown = body?.names;
  if (!ACTIONS.includes(body?.action) || !Array.isArray(names) || !names.length || names.length > MAX
    || names.some((n) => typeof n !== "string" || !n || n.length > 1024)) return jsonError("طلب غير صالح", 400);

  try {
    const result = await runTrash(body.action, names as string[]);
    if (!result) return jsonError("افحص التخزين أولاً.", 409);
    if (result.done.length) {
      await logAdminAction({
        adminUid: caller.uid, action: `media_${body.action}`, targetType: "media",
        targetId: `${result.done.length}`, after: { files: result.done },
      });
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    console.error("[media] trash:", (e as Error).message);
    return jsonError("تعذّر التنفيذ.", 500);
  }
}
