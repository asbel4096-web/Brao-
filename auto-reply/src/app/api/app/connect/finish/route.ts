import { z } from "zod";
import { isAppState, readState } from "@/lib/meta/oauth";
import { route } from "@/lib/security/http";
import { finishConnect } from "@/lib/services/connect";
import { log } from "@/lib/services/log";

export const maxDuration = 60;
const body = z.object({ state: z.string().max(2000), nonce: z.string().max(100), code: z.string().min(1).max(3000) }).strict();
export const POST = route({ access: "signed_in", body, perMinute: 10 }, async ({ actor, body }) => {
  const s = isAppState(body.state) ? readState(body.state, body.nonce, actor.uid) : null;
  if (!s) return { result: "expired" };
  try { return { result: await finishConnect(actor, s, body.code) }; } catch (error) { log.error("app_connect_failed", { error }); return { result: "failed" }; }
});
