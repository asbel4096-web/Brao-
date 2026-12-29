import { NextRequest, NextResponse } from "next/server";
import { getDatabaseWithUrl } from "firebase-admin/database";
import type { Firestore } from "firebase-admin/firestore";
import { getAdminApp, getAdminFirestore, jsonError, verifyAdminRequest } from "@/lib/admin/api-helpers";
import { canPerform } from "@/lib/admin/permissions";
import {
  ACTIVITIES, PLACES, buildRows, userList,
  type Activity, type ActorInput, type Place, type Presence, type UserInput,
} from "@/lib/analytics/user-activity";

/**
 * GET /api/admin/bratsho-analytics/user-list  (أدمن: users.view + analytics.view)
 * من يستعمل التطبيق ومن يستعمل الموقع. الاسم والصورة فقط: لا هاتف ولا بريد في الناتج.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const LIMIT = 5000;
const OFFICIAL_UID = "bratsho_official";

/** القراءات الكبيرة تُخزَّن كي لا تتكرر مع كل فلتر أو تحديث. */
function cached<T>(ms: number, load: () => Promise<T>): () => Promise<T> {
  let hit: { at: number; value: Promise<T> } | null = null;
  return () => {
    const now = Date.now();
    if (!hit || now - hit.at >= ms) {
      const entry = { at: now, value: load() };
      entry.value.catch(() => { if (hit === entry) hit = null; });
      hit = entry;
    }
    return hit.value;
  };
}

const store = (): Firestore => getAdminFirestore(getAdminApp());
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

const loadUsers = cached(5 * 60_000, async () => {
  const snap = await store().collection("users")
    .select("name", "displayName", "businessName", "photoURL", "avatarUrl", "lastSeenAt", "isAdmin", "deleted", "deletionStatus")
    .limit(LIMIT).get();
  const users: UserInput[] = [];
  for (const doc of snap.docs) {
    const d = doc.data();
    if (d.isAdmin === true || d.deleted === true || d.deletionStatus || doc.id === OFFICIAL_UID) continue;
    users.push({
      uid: doc.id,
      name: text(d.name) || text(d.displayName) || text(d.businessName) || "بلا اسم",
      photo: text(d.photoURL) || text(d.avatarUrl) || null,
      lastSeenMs: d.lastSeenAt?.toMillis?.() ?? null,
    });
  }
  return { users, capped: snap.size === LIMIT };
});

const loadActors = cached(60_000, async () => {
  // Index (kind, merged, lastActiveAt) — firestore.indexes.json in bratsho-app.
  const snap = await store().collection("analytics_actors")
    .where("kind", "==", "user").where("merged", "==", false).orderBy("lastActiveAt", "desc")
    .select("platform", "lastActiveAt", "platformSeenMs").limit(LIMIT).get();
  const actors = new Map<string, ActorInput>();
  for (const doc of snap.docs) {
    const d = doc.data();
    actors.set(doc.id, { platform: d.platform, lastActiveAtMs: d.lastActiveAt?.toMillis?.(), platformSeenMs: d.platformSeenMs });
  }
  return { actors, capped: snap.size === LIMIT };
});

const loadPresence = cached(15_000, async (): Promise<Presence> => {
  const url = process.env.FIREBASE_DATABASE_URL;
  return url ? (await getDatabaseWithUrl(url, getAdminApp()).ref("presence").get()).val() : null;
});

export async function GET(req: NextRequest) {
  const gate = await verifyAdminRequest(req, "users.view");
  if (gate instanceof NextResponse || !canPerform(gate.role, "analytics.view")) return jsonError("غير مصرّح — للأدمن فقط", 403);

  const query = req.nextUrl.searchParams;
  const place = (query.get("place") ?? "all") as Place;
  const activity = (query.get("activity") ?? "any") as Activity;
  if (!PLACES.includes(place) || !ACTIVITIES.includes(activity)) return jsonError("فلتر غير صحيح", 400);

  try {
    const [{ users, capped }, { actors, capped: actorsCapped }, presence] = await Promise.all([loadUsers(), loadActors(), loadPresence()]);
    const now = Date.now();
    const list = userList(buildRows({ users, actors, presence, nowMs: now }), {
      place, activity, q: (query.get("q") ?? "").slice(0, 60), page: Math.floor(Number(query.get("page"))) || 1,
    }, now);
    return NextResponse.json({ ok: true, at: now, capped: capped || actorsCapped, ...list }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("bratsho-analytics user-list", err);
    return jsonError("تعذّر تحميل البيانات", 500);
  }
}
