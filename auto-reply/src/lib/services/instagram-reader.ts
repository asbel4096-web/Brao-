import "server-only";
import { col, db, plain } from "@/lib/firebase/admin";
import { listRecentComments } from "@/lib/meta/instagram-comments";
import type { Account } from "@/types";
import { getToken, type StoredAccount } from "./accounts";
import { commentId, ingest } from "./comments";
import { log } from "./log";
import { runJob } from "./pipeline";

/**
 * Meta sends Instagram comment events only to apps with Advanced Access. Until then the comments are read from the
 * official API. An event and a reading of the same comment share one id, so a comment is never answered twice.
 */
const EVERY_MS = 45_000;
const FIRST_LOOK_MS = 2 * 3600_000;
/** After a long silence only the last day is read: an answer to an old comment helps nobody. */
const MAX_BACK_MS = 24 * 3600_000;
/** A comment can become visible a little after its own time. */
const OVERLAP_MS = 5 * 60_000;
/** The mark moves at most this often when nothing new came. The next reading then looks a little further back. */
const MARK_EVERY_MS = 3 * 60_000;

/** The start of the period to read, or null when somebody read a moment ago. */
async function claimRead(id: string, now: number): Promise<{ since: Date; mark: boolean } | null> {
  const ref = col("accounts").doc(id);
  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const a = s.exists ? plain<Account>(s.data()) : null;
    if (a?.status !== "active" || (a.commentsReadAt && +a.commentsReadAt + EVERY_MS > now)) return null;
    tx.update(ref, { commentsReadAt: new Date(now) });
    const until = a.commentsReadUntil;
    return { mark: !until || +until + MARK_EVERY_MS <= now, since: new Date(until ? Math.max(+until - OVERLAP_MS, now - MAX_BACK_MS) : now - FIRST_LOOK_MS) };
  });
}

async function readAccount(a: StoredAccount): Promise<string[]> {
  const now = Date.now();
  const claimed = await claimRead(a.id, now);
  if (!claimed) return [];
  const token = await getToken(a);
  if (!token) return [];
  const { comments, posts, counted } = await listRecentComments(a, token);
  const queued: string[] = [], counts: Record<string, number> = {};
  for (const c of comments.filter((c) => c.receivedAt >= claimed.since)) {
    const r = await ingest(c);
    counts[r] = (counts[r] ?? 0) + 1;
    if (r === "queued") queued.push(commentId(c.platform, c.commentId));
  }
  // Moved only after everything was stored: a failure reads the same period again.
  if (claimed.mark || queued.length) await col("accounts").doc(a.id).update({ commentsReadUntil: new Date(now) });
  // `counted` is what Instagram says exists; `readable` is what it let us read.
  log.info("instagram_read", { account: a.id, posts, counted, readable: comments.length, ...counts });
  return queued;
}

/** Meta sends thousands of events a day. This server looks the accounts up once per pause, not once per event. */
const quietUntil = new Map<string, number>();
/** For tests, where the pause passes at once. */
export const forgetReadings = () => quietUntil.clear();

/** Reads new comments of active Instagram accounts and answers them. Never throws. */
export async function readInstagram(tenantId?: string): Promise<void> {
  const who = tenantId ?? "", now = Date.now();
  if (Math.max(quietUntil.get(who) ?? 0, quietUntil.get("") ?? 0) > now) return;
  // Set before asking: a database that refuses is not asked again at once either.
  quietUntil.set(who, now + EVERY_MS);
  try {
    const s = await col("accounts").where("platform", "==", "instagram").limit(200).get();
    const due = s.docs.map((d) => ({ ...plain<Account>(d.data()), id: d.id }))
      .filter((a) => a.status === "active" && (!tenantId || a.tenantId === tenantId) && !(a.commentsReadAt && +a.commentsReadAt + EVERY_MS > Date.now()))
      .sort((a, b) => +(a.commentsReadAt ?? 0) - +(b.commentsReadAt ?? 0)).slice(0, 5);
    const ids = (await Promise.all(due.map((a) => readAccount(a).catch((error) => { log.warn("instagram_read_failed", { account: a.id, error }); return []; })))).flat();
    for (const id of ids.slice(0, 25)) await runJob(id).catch((error) => log.error("job_crashed", { id, error }));
  } catch (error) { log.error("instagram_reader_failed", { error }); }
}
