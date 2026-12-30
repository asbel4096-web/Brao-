import "server-only";
import { REPLY_MAX_CHARS } from "@/config/defaults";
import { col, db, plain } from "@/lib/firebase/admin";
import { newJob } from "@/lib/queue";
import { HttpError } from "@/lib/security/http";
import type { CommentDoc } from "@/types";
import { audit } from "./log";

export type CommentAction = { action: "approve"; reply?: string } | { action: "reject" } | { action: "retry"; confirmed?: boolean };

/** Approve, edit and approve, reject or retry. Runs in a transaction so that two moderators cannot both send. */
export async function act(tenantId: string, id: string, by: string, a: CommentAction): Promise<{ queued: boolean }> {
  const ref = col("comments").doc(id);
  const queued = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const c = s.exists ? plain<CommentDoc>(s.data()) : null;
    if (!c || c.tenantId !== tenantId) throw new HttpError(404, "not_found");
    const now = new Date();
    if (a.action === "reject") {
      if (c.processingStatus !== "awaiting_review" && c.processingStatus !== "failed") throw new HttpError(409, "already_handled");
      tx.update(ref, { approvalStatus: "rejected", processingStatus: "skipped", decidedBy: by, updatedAt: now });
      return false;
    }
    if (a.action === "approve") {
      if (c.processingStatus !== "awaiting_review") throw new HttpError(409, "already_handled");
      const reply = (a.reply ?? c.suggestedReply ?? "").trim();
      if (!reply || reply.length > REPLY_MAX_CHARS) throw new HttpError(400, "bad_reply");
      tx.update(ref, { suggestedReply: reply, approvalStatus: "approved", processingStatus: "ready", decidedBy: by, updatedAt: now });
      tx.set(col("queue").doc(id), newJob(tenantId, id, "publish"));
      return true;
    }
    // A comment that arrived after the plan's limit was never read. It can be, once there is room again.
    const missed = c.processingStatus === "skipped" && c.reasons.length === 1 && c.reasons[0] === "plan_limit";
    if (c.processingStatus !== "failed" && !missed) throw new HttpError(409, "already_handled");
    // The reply may already be public; the moderator must say they have checked.
    if (c.errorClass === "unknown" && !a.confirmed) throw new HttpError(409, "check_first");
    if (c.suggestedReply && ["approved", "auto_approved"].includes(c.approvalStatus)) {
      tx.update(ref, { approvalStatus: "approved", processingStatus: "ready", errorClass: null, decidedBy: by, updatedAt: now });
      tx.set(col("queue").doc(id), newJob(tenantId, id, "publish"));
    } else {
      tx.update(ref, { approvalStatus: "none", processingStatus: "received", reasons: [], errorClass: null, updatedAt: now });
      tx.set(col("queue").doc(id), newJob(tenantId, id, "process"));
    }
    return true;
  });
  await audit(tenantId, by, `comment.${a.action}`, id, a.action === "approve" ? { edited: a.reply !== undefined } : {});
  return { queued };
}
