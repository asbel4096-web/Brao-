import { col } from "@/lib/firebase/admin";
import { json } from "@/lib/security/http";

export const dynamic = "force-dynamic";
export async function GET() {
  try { await col("settings").doc("platform").get(); return json({ ok: true }); } catch { return json({ ok: false }, 503); }
}
