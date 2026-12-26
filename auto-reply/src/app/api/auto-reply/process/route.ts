import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/security/crypto";
import { failure, HttpError, json } from "@/lib/security/http";
import { refreshTokens } from "@/lib/services/accounts";
import { purgeExpired } from "@/lib/services/deletion";
import { log } from "@/lib/services/log";
import { runDue } from "@/lib/services/sweep";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Called every minute by the autoReplySweep Cloud Function: retries, lost work, token renewal, retention. */
export async function POST(req: NextRequest) {
  try {
    const given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
    if (!safeEqual(given, env.workerSecret())) throw new HttpError(401, "unauthorized");
    const stop = Date.now() + 45000;
    const counts = await runDue(stop);
    let purged = 0;
    if (new Date().getMinutes() === 0 && Date.now() < stop) {
      purged = await purgeExpired();
      await refreshTokens();
    }
    if (Object.keys(counts).length || purged) log.info("sweep", { ...counts, purged });
    return json({ ...counts, purged });
  } catch (e) { return failure(e, req); }
}
