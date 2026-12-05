import { NextResponse } from "next/server";

/**
 * GET /api/geo  (عام)
 * دولة الزائر من ترويسة Vercel x-vercel-ip-country، لاختيار البانرات حسب الدولة.
 * محلياً لا توجد الترويسة → null، والعميل يعامله كليبيا في العرض.
 * XX تعني «غير معروفة» (لا تظهر إلا في الإحصائيات) فتُعاد null أيضاً.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(req: Request): Response {
  const raw = (req.headers.get("x-vercel-ip-country") ?? "").trim().toUpperCase();
  const country = /^[A-Z]{2}$/.test(raw) && raw !== "XX" ? raw : null;
  return NextResponse.json({ country }, { headers: { "Cache-Control": "no-store" } });
}
