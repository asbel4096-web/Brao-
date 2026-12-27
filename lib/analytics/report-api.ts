import { NextRequest, NextResponse } from "next/server";
import type { Firestore } from "firebase-admin/firestore";
import { getAdminApp, getAdminFirestore, jsonError, verifyAdminRequest } from "@/lib/admin/api-helpers";
import { MAX_DAYS, parseRange, type DailyDoc } from "@/lib/analytics/reports";

const CACHE_MS = 60_000;
const CACHE_SIZE = 50;
const cache = new Map<string, { at: number; body: object }>();

export interface ReportQuery { fs: Firestore; days: string[]; country: string | null; daily: Record<string, DailyDoc> }

/** مسار تقرير للأدمن: صلاحية، مدى حتى 90 يوماً، ذاكرة 60 ثانية. */
export function reportRoute(name: string, build: (q: ReportQuery) => Promise<object>) {
  return async function GET(req: NextRequest) {
    const gate = await verifyAdminRequest(req, "analytics.view");
    if (gate instanceof NextResponse) return jsonError("غير مصرّح — للأدمن فقط", 403);

    const now = Date.now();
    const today = new Date(now).toLocaleDateString("en-CA", { timeZone: "Africa/Tripoli" });
    const query = req.nextUrl.searchParams;
    const days = parseRange(query.get("from"), query.get("to"), today);
    const country = query.get("country") || null;
    if (!days) return jsonError(`اختر مدى صحيحاً حتى ${MAX_DAYS} يوماً`, 400);
    if (country && !/^[A-Z]{2}$/.test(country)) return jsonError("رمز الدولة غير صحيح", 400);

    try {
      const key = [name, days[0], days[days.length - 1], country].join("|");
      let hit = cache.get(key);
      if (!hit || now - hit.at >= CACHE_MS) {
        const fs = getAdminFirestore(getAdminApp());
        const docs = await fs.getAll(...days.map((d) => fs.doc(`analytics_daily/${d}`)));
        const daily: Record<string, DailyDoc> = {};
        for (const d of docs) if (d.exists) daily[d.id] = d.data() as DailyDoc;
        hit = { at: now, body: await build({ fs, days, country, daily }) };
        cache.delete(key);
        cache.set(key, hit);
        if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
      }
      return NextResponse.json({ ok: true, at: hit.at, ...hit.body }, { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      console.error(`bratsho-analytics ${name}`, err);
      return jsonError("تعذّر تحميل البيانات", 500);
    }
  };
}
