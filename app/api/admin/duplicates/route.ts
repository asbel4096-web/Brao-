import { NextRequest, NextResponse } from "next/server";
import { getAuth } from "firebase-admin/auth";
import {
  getAdminApp,
  getAdminFirestore,
  jsonError,
} from "@/lib/admin/api-helpers";
import { verifyAdminRequest } from "@/lib/admin/api-helpers";
import { CONTACT_COLLECTIONS } from "@/lib/contact-core";

/**
 * GET /api/admin/duplicates  (أدمن فقط)
 *
 * يفحص أحدث الإعلانات ويكشف المتكرر منها: نفس رقم الهاتف + عنوان متطابق
 * (مؤشّر سبام/تكرار)، إضافةً لأرقام عالية النشاط (قد تكون معارض أو سبام).
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function isAdmin(req: NextRequest): Promise<boolean> {
  // W0: one authorization path — role + "listings.view" permission (not just isAdmin), banned/revoked rejected.
  const gate = await verifyAdminRequest(req, "listings.view");
  return !(gate instanceof NextResponse);
}

const normPhone = (p: any) => String(p || "").replace(/\D/g, "").slice(-9);
const normTitle = (t: any) =>
  String(t || "").toLowerCase().replace(/\s+/g, " ").trim();

export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return jsonError("غير مصرّح — للأدمن فقط", 403);

  try {
    const fs = getAdminFirestore(getAdminApp());
    const snap = await fs
      .collection("listings")
      .orderBy("createdAt", "desc")
      .limit(1000)
      .get();

    // الأرقام من مكانها الخاص، والحقل العام احتياط.
    const contacts = snap.empty
      ? []
      : await fs.getAll(...snap.docs.map((d) => fs.collection(CONTACT_COLLECTIONS.listing).doc(d.id)));
    const contactOf = new Map(contacts.filter((c) => c.exists).map((c) => [c.id, c.data()!]));

    const all = snap.docs.map((d) => {
      const t = d.data() as any;
      const c = contactOf.get(d.id) ?? t;
      return {
        id: d.id,
        title: t.title || "",
        phone: normPhone(c.phone || c.whatsapp),
        status: t.status || "",
        ownerId: t.ownerId || "",
        image: t.images?.[0] || null,
        at: t.createdAt?.toMillis?.() || 0,
      };
    });

    // مجموعات التكرار: نفس الهاتف + نفس العنوان.
    const groups = new Map<string, any[]>();
    const phoneCount = new Map<string, number>();
    for (const l of all) {
      if (l.phone) phoneCount.set(l.phone, (phoneCount.get(l.phone) || 0) + 1);
      if (!l.phone || !l.title) continue;
      const key = `${l.phone}|${normTitle(l.title)}`;
      const arr = groups.get(key) || [];
      arr.push(l);
      groups.set(key, arr);
    }

    const duplicateGroups = Array.from(groups.values())
      .filter((g) => g.length >= 2)
      .map((g) => ({
        title: g[0].title,
        phone: g[0].phone,
        count: g.length,
        listings: g.slice(0, 10),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 50);

    const highVolume = Array.from(phoneCount.entries())
      .filter(([, c]) => c >= 8)
      .map(([phone, count]) => ({ phone, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);

    return NextResponse.json({
      ok: true,
      scanned: all.length,
      duplicateGroups,
      highVolume,
    });
  } catch (err: any) {
    return jsonError(err?.message || "فشل الفحص", 500);
  }
}
