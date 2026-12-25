import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { openSignedRequest } from "@/lib/meta/webhook";
import { failure, HttpError, json } from "@/lib/security/http";
import { deleteMetaUser } from "@/lib/services/deletion";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(req: NextRequest) {
  try {
    const signed = (await req.formData().catch(() => null))?.get("signed_request");
    const r = typeof signed === "string" ? openSignedRequest(signed, env.webhookSecrets()) : null;
    if (!r) throw new HttpError(400, "bad_signature");
    const code = await deleteMetaUser(r.user_id);
    return json({ url: `${env.baseUrl()}/data-deletion?code=${code}`, confirmation_code: code });
  } catch (e) { return failure(e, req); }
}
