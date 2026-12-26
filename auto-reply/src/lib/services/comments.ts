import "server-only";
import { col, db, getDoc, plain } from "@/lib/firebase/admin";
import type { CommentEvent } from "@/lib/meta/webhook";
import { authorKey } from "@/lib/security/crypto";
import { searchTokens } from "@/lib/automation/text";
import { newJob } from "@/lib/queue";
import type { Account, CommentDoc } from "@/types";
import { accountId } from "./accounts";
import { getSettings } from "./tenants";

export type StoredComment = CommentDoc & { id: string };
export const commentId = (platform: string, externalId: string) => `${platform}_${externalId}`;
export const COMMENT_MAX = 2000;

export type IngestResult = "queued" | "duplicate" | "own_comment" | "unknown_account" | "updated" | "removed" | "ignored";

/** Stores the event and its job in one write, so a comment is never accepted and then forgotten. */
export async function ingest(e: CommentEvent): Promise<IngestResult> {
  const id = commentId(e.platform, e.commentId), ref = col("comments").doc(id);
  const account = await getDoc<Account>("accounts", accountId(e.platform, e.accountExternalId));
  if (!account || (account.status !== "active" && account.status !== "needs_reconnect")) return "unknown_account";
  // Our own replies come back as events. Answering them would never end.
  if (e.authorId === account.externalId || (e.authorId && e.authorId === account.linkedPageId) ||
      (e.authorUsername && account.username && e.authorUsername.toLowerCase() === account.username.toLowerCase())) return "own_comment";

  if (e.kind === "remove") {
    return db().runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists || s.data()!.tenantId !== account.tenantId) return "ignored";
      tx.update(ref, { commentText: "", searchTokens: [], suggestedReply: null, privateReply: null, processingStatus: s.data()!.processingStatus === "published" ? "published" : "removed", updatedAt: new Date() });
      return "removed";
    });
  }

  const text = e.text.slice(0, COMMENT_MAX);
  const { retentionDays } = await getSettings(account.tenantId);
  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (s.exists) {
      const c = plain<CommentDoc>(s.data());
      const open = ["received", "awaiting_review"].includes(c.processingStatus);
      if (e.kind !== "edit" || c.tenantId !== account.tenantId || !open || c.commentText === text) return "duplicate";
      tx.update(ref, { commentText: text, searchTokens: searchTokens(text), processingStatus: "received", approvalStatus: "none", suggestedReply: null, privateReply: null, reasons: [], updatedAt: new Date() });
      tx.set(col("queue").doc(id), newJob(account.tenantId, id, "process"));
      return "updated";
    }
    const now = new Date();
    tx.create(ref, {
      tenantId: account.tenantId, accountId: account.id, platform: e.platform, externalCommentId: e.commentId, postId: e.postId, mediaId: e.mediaId, parentId: e.parentId, nested: e.nested,
      authorKey: e.authorId ? authorKey(account.tenantId, e.authorId) : null, commentText: text, searchTokens: searchTokens(text),
      intent: "unknown", language: null, confidence: 0, decisionSource: "none", matchedRuleId: null, listingId: null, suggestedReply: null, publishedReply: null, replyExternalId: null,
      approvalStatus: "none", processingStatus: "received", reasons: [], errorClass: null, counted: false, decidedBy: null,
      receivedAt: e.receivedAt, processedAt: null, repliedAt: null, createdAt: now, updatedAt: now, expireAt: new Date(+now + retentionDays * 864e5),
    } satisfies CommentDoc);
    tx.set(col("queue").doc(id), newJob(account.tenantId, id, "process"));
    return "queued";
  });
}

export async function ownComment(tenantId: string, id: string): Promise<StoredComment | null> {
  const c = /^[a-z]+_[A-Za-z0-9_-]+$/.test(id) ? await getDoc<CommentDoc>("comments", id) : null;
  return c?.tenantId === tenantId ? c : null;
}
