import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { getDatabaseWithUrl } from "firebase-admin/database";
import { getAdminApp, getAdminFirestore, jsonError, verifyAdminRequest } from "@/lib/admin/api-helpers";
import { summarizeLive, type Live } from "@/lib/analytics/live";

/**
 * GET /api/admin/bratsho-analytics/live  (أدمن: analytics.view)
 * لقطة «الآن». تُخزَّن 15 ثانية كي لا تتضاعف القراءات بعدد اللوحات المفتوحة.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CACHE_MS = 15_000;
const WINDOW_MS = 5 * 60_000;
let cache: { at: number; live: Live } | null = null;

async function collect(now: number): Promise<Live> {
  const app = getAdminApp();
  const fs = getAdminFirestore(app);
  const databaseUrl = process.env.FIREBASE_DATABASE_URL;
  const since = Timestamp.fromMillis(now - WINDOW_MS);
  const actors = fs.collection("analytics_actors");

  const [presence, staff, guests, active, batches] = await Promise.all([
    databaseUrl ? getDatabaseWithUrl(databaseUrl, app).ref("presence").get().then((s) => s.val()) : null,
    fs.collection("users").where("isAdmin", "==", true).select().get(),
    // Indexes (merged, lastActiveAt) and (kind, merged, lastActiveAt) — firestore.indexes.json in bratsho-app.
    actors.where("kind", "==", "guest").where("merged", "==", false).where("lastActiveAt", ">=", since).count().get(),
    actors.where("merged", "==", false).where("lastActiveAt", ">=", since).count().get(),
    fs.collection("analytics_events").orderBy("receivedAt", "desc").limit(20).get(),
  ]);

  return summarizeLive({
    presence,
    nowMs: now,
    staffIds: new Set(staff.docs.map((d) => d.id)),
    guests5m: guests.data().count,
    active5m: active.data().count,
    batches: batches.docs.map((d) => {
      const t = d.data();
      return { platform: t.platform, receivedAtMs: t.receivedAt?.toMillis?.() ?? 0, events: t.events ?? [] };
    }),
  });
}

export async function GET(req: NextRequest) {
  const gate = await verifyAdminRequest(req, "analytics.view");
  if (gate instanceof NextResponse) return jsonError("غير مصرّح — للأدمن فقط", 403);

  try {
    const now = Date.now();
    if (!cache || now - cache.at >= CACHE_MS) cache = { at: now, live: await collect(now) };
    return NextResponse.json({ ok: true, at: cache.at, ...cache.live }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("bratsho-analytics live", err);
    return jsonError("تعذّر تحميل البيانات", 500);
  }
}
