import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import {
  getAdminApp,
  getAdminFirestore,
  jsonError,
} from "@/lib/admin/api-helpers";
import { verifyAdminRequest } from "@/lib/admin/api-helpers";
import { aggregate, parseWindow, COUNTRY_CODES, MAX_SCAN, type StoredLog } from "@/lib/search-insights/core";

/**
 * GET /api/admin/search-insights?days=7|30|90&country=LY&category=…  (أدمن: analytics.view)
 *
 * يجمّع عمليات البحث بلا نتائج (zero == true) ضمن نافذة زمنية ويرتّبها حسب التكرار،
 * ليرى الأدمن ما يطلبه المستخدمون ولا يجدونه (فرص نمو للسوق).
 * F03: نافذة زمنية، تصفية بالدولة/القسم، المصدر (تطبيق/موقع)، عدد يومي، وتجميع التهجئات.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  // W0: one authorization path — role + "analytics.view" permission (not just isAdmin), banned/revoked rejected.
  const gate = await verifyAdminRequest(req, "analytics.view");
  if (gate instanceof NextResponse) return jsonError("غير مصرّح — للأدمن فقط", 403);

  try {
    const url = new URL(req.url);
    const windowDays = parseWindow(url.searchParams.get("days"));
    const country = (url.searchParams.get("country") || "").toUpperCase();
    const category = (url.searchParams.get("category") || "").trim().slice(0, 40) || null;
    const now = Date.now();

    const fs = getAdminFirestore(getAdminApp());
    // Index (zero ASC, createdAt DESC) — firestore.indexes.json in bratsho-app.
    const snap = await fs
      .collection("searchLogs")
      .where("zero", "==", true)
      .where("createdAt", ">=", Timestamp.fromMillis(now - windowDays * 86_400_000))
      .orderBy("createdAt", "desc")
      .limit(MAX_SCAN)
      .get();

    const logs: StoredLog[] = snap.docs.map((d) => {
      const t = d.data() as Record<string, any>;
      return {
        query: t.query, queryRaw: t.queryRaw, city: t.city ?? null, category: t.category ?? null,
        countryCode: t.countryCode ?? null, source: t.source ?? null, zero: t.zero,
        filters: t.filters ?? null,
        atMs: t.createdAt?.toMillis?.() || 0,
      };
    });
    const result = aggregate(logs, {
      windowDays,
      nowMs: now,
      country: COUNTRY_CODES.includes(country) ? country : null,
      category,
      truncated: snap.size >= MAX_SCAN,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    return jsonError(err?.message || "فشل التجميع", 500);
  }
}
