import { NextRequest, NextResponse } from "next/server";
import {
  getAdminApp,
  getAdminFirestore,
  FieldValue,
} from "@/lib/admin/api-helpers";
import { Timestamp } from "firebase-admin/firestore";
import { createHash } from "crypto";
import { parseLogBody, DEDUPE_TTL_MS, LOG_RETENTION_DAYS } from "@/lib/search-insights/core";

/**
 * POST /api/search-log  (عام — الموقع والتطبيق)
 *
 * يسجّل عمليات البحث بلا نتائج لتحليلها في لوحة الأدمن (ماذا يبحث عنه
 * الناس ولا يجدونه). الكتابة عبر Admin SDK فلا حاجة لقواعد على searchLogs.
 * يتجاهل المدخلات القصيرة/غير الصالحة بصمت.
 *
 * F03 (2026-12-21): التطبيق يسجّل أيضاً (source: "app")؛ تُحفظ الدولة والقسم وملخص فلاتر قصير؛
 * التهجئات العربية المختلفة تُجمع (lib/search-insights/core.ts). مجهول تماماً: لا uid ولا عنوان IP —
 * مفتاح منع التكرار بصمة أحادية الاتجاه تنتهي بعد ساعتين. السجلات تحمل expiresAt (180 يوماً)
 * لسياسة TTL في Firestore. حد أقصى 30 سجلاً لكل عنوان في الساعة.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PER_ADDRESS_PER_HOUR = 30;

export async function POST(req: NextRequest) {
  try {
    const entry = parseLogBody(await req.json().catch(() => ({})));
    if (!entry) return NextResponse.json({ ok: true, skipped: true });

    const fs = getAdminFirestore(getAdminApp());
    const now = Date.now();
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
    const hour = Math.floor(now / 3_600_000);
    const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);
    const dedupeAt = Timestamp.fromMillis(now + DEDUPE_TTL_MS);

    // W0: one log per address, query, country and hour (no flooding the admin insights).
    try {
      await fs.collection("searchLogDedup").doc(hash(`${ip}|${entry.query}|${entry.countryCode}|${hour}`))
        .create({ at: FieldValue.serverTimestamp(), expiresAt: dedupeAt });
    } catch {
      return NextResponse.json({ ok: true, skipped: true });
    }
    // F03: at most 30 different logs per address per hour.
    const rateRef = fs.collection("searchLogDedup").doc(`rate_${hash(`${ip}|${hour}`)}`);
    const allowed = await fs.runTransaction(async (tx) => {
      const s = await tx.get(rateRef);
      const n = Number(s.get("count") ?? 0);
      if (n >= PER_ADDRESS_PER_HOUR) return false;
      tx.set(rateRef, { count: n + 1, expiresAt: dedupeAt }, { merge: true });
      return true;
    });
    if (!allowed) return NextResponse.json({ ok: true, skipped: true });

    await fs.collection("searchLogs").add({
      ...entry,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(now + LOG_RETENTION_DAYS * 86_400_000),
    });
    return NextResponse.json({ ok: true });
  } catch {
    // التسجيل اختياري — لا نُفشل تجربة المستخدم أبداً.
    return NextResponse.json({ ok: true, error: true });
  }
}
