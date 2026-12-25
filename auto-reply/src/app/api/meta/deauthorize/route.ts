import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { col, plain } from "@/lib/firebase/admin";
import { openSignedRequest } from "@/lib/meta/webhook";
import { failure, HttpError, json } from "@/lib/security/http";
import { disconnect } from "@/lib/services/accounts";
import type { Account } from "@/types";

export const runtime = "nodejs";
/** The person removed the app in their Meta settings: the stored tokens go at once. */
export async function POST(req: NextRequest) {
  try {
    const signed = (await req.formData().catch(() => null))?.get("signed_request");
    const r = typeof signed === "string" ? openSignedRequest(signed, env.webhookSecrets()) : null;
    if (!r) throw new HttpError(400, "bad_signature");
    for (const d of (await col("tokens").where("metaUserId", "==", r.user_id).get()).docs) {
      const a = await col("accounts").doc(d.id).get();
      if (a.exists) await disconnect({ ...plain<Account>(a.data()), id: a.id }, "meta");
      else await d.ref.delete();
    }
    return json({ ok: true });
  } catch (e) { return failure(e, req); }
}
