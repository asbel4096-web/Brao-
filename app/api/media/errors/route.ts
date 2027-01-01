import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";
import { parseError } from "@/lib/media-admin/errors";

/**
 * POST — خطأ رفع أو ملف مرفوض، من الموقع أو التطبيق. للمسجَّلين فقط (الرفع نفسه لهم).
 * وثيقة واحدة لكل شخص في اليوم لكل سبب، فيها عدّاد: لا يملأ جهاز واحد السجل.
 * لا اسم ولا رقم مستخدم ولا اسم ملف؛ الشخص يظهر فقط ضمن بصمة مفتاحها سري.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const refuse = (status: number) => NextResponse.json({ ok: false }, { status });

export async function POST(request: Request) {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return refuse(401);
  const error = parseError(await request.json().catch(() => null));
  if (!error) return refuse(400);

  let uid: string;
  try {
    uid = (await getAuth(getAdminApp()).verifyIdToken(token)).uid;
  } catch {
    return refuse(401);
  }
  try {
    const day = new Date().toISOString().slice(0, 10);
    const { kind, media, stage, reason, platform } = error;
    const id = createHmac("sha256", process.env.FIREBASE_ADMIN_PRIVATE_KEY!)
      .update([uid, day, kind, media, stage, reason, platform].join("|")).digest("hex").slice(0, 32);
    await getAdminFirestore(getAdminApp()).collection("mediaErrors").doc(id)
      .set({ ...error, day, count: FieldValue.increment(1), at: FieldValue.serverTimestamp() }, { merge: true });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[media] error log:", (e as Error).message);
    return refuse(500);
  }
}
