import { NextRequest, NextResponse } from "next/server";
import { getAdminApp, getAdminFirestore, jsonError, verifyAdminRequest } from "@/lib/admin/api-helpers";
import type { DailyDoc } from "@/lib/analytics/reports";
import { claritySnapshots } from "@/lib/clarity/export-api";
import { PERIODS, periodTotals, twoPeriods, type BehaviorReport, type Period } from "@/lib/clarity/report";

/**
 * GET /api/admin/user-behavior?days=7|30|90  (أدمن: analytics.view)
 * قراءة فقط من analytics_daily الموجودة + ملخص Clarity. لا يكتب شيئاً.
 */
// بلا force-dynamic: يلغي ذاكرة fetch التي تحمي حد Clarity اليومي. قراءة الترويسة تجعله ديناميكياً.
export const runtime = "nodejs";

const CACHE_MS = 10 * 60_000;
const cache = new Map<Period, { at: number; body: Pick<BehaviorReport, "current" | "previous"> }>();

async function periods(period: Period) {
  const now = Date.now();
  const hit = cache.get(period);
  if (hit && now - hit.at < CACHE_MS) return hit.body;
  const today = new Date(now).toLocaleDateString("en-CA", { timeZone: "Africa/Tripoli" });
  const { current, previous } = twoPeriods(today, period);
  const fs = getAdminFirestore(getAdminApp());
  const docs = await fs.getAll(...[...previous, ...current].map((d) => fs.doc(`analytics_daily/${d}`)));
  const daily: Record<string, DailyDoc> = {};
  for (const d of docs) if (d.exists) daily[d.id] = d.data() as DailyDoc;
  const body = { current: periodTotals(daily, current), previous: periodTotals(daily, previous) };
  cache.set(period, { at: now, body });
  return body;
}

export async function GET(req: NextRequest) {
  const gate = await verifyAdminRequest(req, "analytics.view");
  if (gate instanceof NextResponse) return jsonError("غير مصرّح — للأدمن فقط", 403);

  const period = PERIODS.find((p) => String(p) === (req.nextUrl.searchParams.get("days") ?? "7"));
  if (!period) return jsonError("اختر 7 أو 30 أو 90 يوماً", 400);

  try {
    const [totals, clarity] = await Promise.all([periods(period), claritySnapshots()]);
    const body: BehaviorReport = { period, clarity, ...totals };
    return NextResponse.json({ ok: true, ...body }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("user-behavior", err);
    return jsonError("تعذّر تحميل البيانات", 500);
  }
}
