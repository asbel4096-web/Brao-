import "server-only";
import { col, db, plain } from "@/lib/firebase/admin";
import { randomId } from "@/lib/security/crypto";

export type JobKind = "process" | "publish";
/** state "active" covers waiting and running jobs: runAt is the next try, or the end of the current lease. */
export interface Job { tenantId: string; commentId: string; kind: JobKind; state: "active" | "done" | "dead"; attempts: number; runAt: Date; leaseId: string | null; lastError: string | null }

export const MAX_ATTEMPTS = 6;
const LEASE_MS = 2 * 60000;

/** 30 s, 2 min, 8 min, 32 min, ~2 h, with jitter so that retries do not arrive together. */
export const backoffMs = (attempt: number, random = Math.random()) =>
  Math.round(Math.min(30000 * 4 ** (attempt - 1), 6 * 3600000) * (0.8 + random * 0.4));

export const newJob = (tenantId: string, commentId: string, kind: JobKind) => {
  const now = new Date();
  return { tenantId, commentId, kind, state: "active", status: "active", attempts: 0, runAt: now, leaseId: null, lastError: null, createdAt: now, updatedAt: now };
};
export const enqueue = (tenantId: string, commentId: string, kind: JobKind) => col("queue").doc(commentId).set(newJob(tenantId, commentId, kind));

/** Takes the job for two minutes. Returns null when someone else has it or it is not due, "exhausted" when every attempt crashed. */
export async function claim(jobId: string): Promise<(Job & { leaseId: string }) | "exhausted" | null> {
  const ref = col("queue").doc(jobId);
  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) return null;
    const job = plain<Job>(s.data());
    const now = Date.now();
    if (job.state !== "active" || +job.runAt > now) return null;
    if (job.attempts >= MAX_ATTEMPTS) {
      tx.update(ref, { state: "dead", status: "dead", leaseId: null, updatedAt: new Date() });
      return "exhausted";
    }
    const lease = { leaseId: randomId(), runAt: new Date(now + LEASE_MS), attempts: job.attempts + 1, updatedAt: new Date() };
    tx.update(ref, lease);
    return { ...job, ...lease };
  });
}

/** Only the current lease holder may finish a job. */
async function settle(jobId: string, leaseId: string, patch: Record<string, unknown>) {
  const ref = col("queue").doc(jobId);
  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (s.data()?.leaseId !== leaseId) return false;
    tx.update(ref, { ...patch, leaseId: null, updatedAt: new Date() });
    return true;
  });
}
export const complete = (jobId: string, leaseId: string) => settle(jobId, leaseId, { state: "done", status: "done", lastError: null });
export async function fail(job: Job & { leaseId: string }, error: string, retryable: boolean): Promise<"retry" | "dead"> {
  const dead = !retryable || job.attempts >= MAX_ATTEMPTS;
  await settle(job.commentId, job.leaseId, dead
    ? { state: "dead", status: "dead", lastError: error.slice(0, 200) }
    : { runAt: new Date(Date.now() + backoffMs(job.attempts)), lastError: error.slice(0, 200) });
  return dead ? "dead" : "retry";
}

export async function dueJobs(limit: number): Promise<string[]> {
  const s = await col("queue").where("state", "==", "active").where("runAt", "<=", new Date()).orderBy("runAt").limit(limit).get();
  return s.docs.map((d) => d.id);
}
