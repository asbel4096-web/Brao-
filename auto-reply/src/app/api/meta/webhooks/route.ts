import { after, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/security/crypto";
import { json } from "@/lib/security/http";
import { normalize, validSignature } from "@/lib/meta/webhook";
import { commentId, ingest } from "@/lib/services/comments";
import { readInstagram } from "@/lib/services/instagram-reader";
import { log } from "@/lib/services/log";
import { runJob } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const maxDuration = 60;
const MAX_BYTES = 3 * 1024 * 1024;

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const challenge = q.get("hub.challenge") ?? "";
  let expected: string;
  try { expected = env.webhookVerifyToken(); } catch { return new Response("Not configured", { status: 503 }); }
  if (q.get("hub.mode") !== "subscribe" || !safeEqual(q.get("hub.verify_token") ?? "", expected) || !/^[A-Za-z0-9_-]{1,200}$/.test(challenge))
    return new Response("Forbidden", { status: 403 });
  return new Response(challenge, { headers: { "Content-Type": "text/plain" } });
}

export async function POST(req: NextRequest) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return json({ error: "too_large" }, 413);
  const raw = new Uint8Array(await req.arrayBuffer());
  if (raw.length > MAX_BYTES) return json({ error: "too_large" }, 413);
  if (!validSignature(raw, req.headers.get("x-hub-signature-256"), env.webhookSecrets())) {
    log.warn("webhook_bad_signature");
    return json({ error: "bad_signature" }, 401);
  }
  let payload: unknown;
  try { payload = JSON.parse(new TextDecoder().decode(raw)); } catch { return json({ error: "bad_json" }, 400); }

  const events = normalize(payload);
  const queued: string[] = [];
  let failed = 0;
  const counts: Record<string, number> = {};
  for (let i = 0; i < events.length; i += 20) {
    await Promise.all(events.slice(i, i + 20).map(async (e) => {
      try {
        const r = await ingest(e);
        counts[r] = (counts[r] ?? 0) + 1;
        if (r === "queued" || r === "updated") queued.push(commentId(e.platform, e.commentId));
      } catch (error) { failed++; log.error("ingest_failed", { error }); }
    }));
  }
  log.info("webhook", { events: events.length, ...counts, failed });
  // Work starts right after the answer. The scheduled sweep picks up anything that does not finish.
  if (queued.length) after(async () => { for (const id of queued.slice(0, 25)) await runJob(id).catch((error) => log.error("job_crashed", { id, error })); });
  // Any event is a good moment to look for Instagram comments, which may come without an event of their own.
  after(() => readInstagram());
  // An error makes Meta send the batch again; stored comments are recognised as duplicates.
  return failed ? json({ error: "try_again" }, 500) : json({ received: true });
}
