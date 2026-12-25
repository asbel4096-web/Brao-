import "server-only";
import { MAX_AUTO_REPLIES_PER_AUTHOR } from "@/config/defaults";
import { askAi } from "@/lib/ai";
import { decide } from "@/lib/automation/decide";
import { addUsage, countComment, getPlan } from "@/lib/billing/usage";
import { env } from "@/lib/env";
import { col, db, getDoc, plain } from "@/lib/firebase/admin";
import { GraphError } from "@/lib/meta/graph";
import { publishReply } from "@/lib/meta/replies";
import { claim, complete, fail } from "@/lib/queue";
import type { Account, CommentDoc } from "@/types";
import { getToken, type StoredAccount } from "./accounts";
import type { StoredComment } from "./comments";
import { log } from "./log";
import { postContext } from "./posts";
import { getPrompt, getRules, getSettings, platformStopped, type Tenant } from "./tenants";

const comments = () => col("comments");
const loadComment = (id: string) => getDoc<CommentDoc>("comments", id);

/** Runs one job. Safe to call twice at the same time: only one caller gets the lease. */
export async function runJob(jobId: string): Promise<"done" | "retry" | "dead" | "not_due"> {
  const job = await claim(jobId);
  if (!job) return "not_due";
  if (job === "exhausted") {
    // The server died during every attempt. If one of them was publishing, the reply may be public.
    await markFailed(jobId, (await loadComment(jobId))?.processingStatus === "publishing" ? "unknown" : "internal");
    return "dead";
  }
  try {
    if (job.kind === "process") await processComment(jobId);
    else await publishComment(jobId);
    await complete(jobId, job.leaseId);
    return "done";
  } catch (e) {
    const retryable = !(e instanceof GraphError) || e.cls === "transient";
    log.warn("job_failed", { job: jobId, kind: job.kind, attempt: job.attempts, error: e });
    const r = await fail(job, e instanceof Error ? e.message : "error", retryable);
    if (r === "dead") await markFailed(jobId, e instanceof GraphError ? e.cls : "internal");
    return r;
  }
}

async function markFailed(id: string, errorClass: string) {
  const c = await loadComment(id);
  if (!c || ["published", "removed", "skipped", "simulated"].includes(c.processingStatus)) return;
  await comments().doc(id).update({ processingStatus: "failed", errorClass, updatedAt: new Date() });
  await addUsage(c.tenantId, { failed: 1 });
}

export async function processComment(id: string) {
  const c = await loadComment(id);
  if (!c) return;
  if (c.processingStatus === "ready" && c.approvalStatus === "auto_approved") return publishComment(id); // retry after a temporary Meta error
  if (c.processingStatus === "publishing") return publishComment(id);
  if (c.processingStatus !== "received") return;

  const [account, tenant, plan] = await Promise.all([getDoc<Account>("accounts", c.accountId), getDoc<Tenant>("tenants", c.tenantId), getPlan(c.tenantId)]);
  if (!account || account.tenantId !== c.tenantId || account.status === "disconnected") return close(c, "account_disconnected");
  if (tenant?.status !== "active" || !plan.usable) return close(c, "subscription_inactive");
  if (!(await countComment(c.tenantId, id, plan.plan.maxCommentsPerMonth, { platform: c.platform, account: c.accountId }))) return close(c, "plan_limit");

  const [settings, prompt, rules, token] = await Promise.all([getSettings(c.tenantId), getPrompt(c.tenantId), getRules(c.tenantId), getToken(account)]);
  const post = await postContext(account, c.postId, token, settings);
  const d = await decide({
    text: c.commentText, nested: c.nested, authorKnown: !!c.authorKey, accountId: c.accountId, postId: c.postId, account, rules, prompt, settings,
    listing: post.listing, postText: post.text, aiAllowed: plan.plan.aiEnabled && settings.ai.enabled && !settings.emergencyStop,
  }, (facts) => askAi({
    tenantId: c.tenantId, text: c.commentText, postText: post.text, listing: post.listing, prompt, facts,
    dailyLimitUsd: settings.ai.dailyLimitUsd, monthlyLimitUsd: Math.min(settings.ai.monthlyLimitUsd, plan.plan.aiMonthlyLimitUsd),
  }));

  let { action } = d;
  const reasons = [...d.reasons];
  if (action === "publish" && (await tooManyReplies(c))) { action = "review"; reasons.push("repeated_author"); }
  if (action === "publish" && (settings.emergencyStop || (await platformStopped()))) { action = "review"; reasons.push("emergency_stop"); }

  const now = new Date();
  const saved = await db().runTransaction(async (tx) => {
    // The comment may have been edited or removed while we were deciding.
    const cur = (await tx.get(comments().doc(id))).data();
    if (cur?.processingStatus !== "received" || cur.commentText !== c.commentText) return false;
    tx.update(comments().doc(id), {
      intent: d.intent, confidence: d.confidence, language: d.language, decisionSource: d.source, matchedRuleId: d.ruleId, listingId: post.listingId, suggestedReply: d.reply, reasons,
      approvalStatus: action === "publish" ? "auto_approved" : action === "review" ? "pending" : "none",
      processingStatus: action === "publish" ? "ready" : action === "review" ? "awaiting_review" : "skipped",
      processedAt: now, updatedAt: now,
    });
    return true;
  });
  if (!saved) return;
  await addUsage(c.tenantId, { processed: 1, ...(action === "skip" ? { skipped: 1 } : action === "review" ? { reviewed: 1 } : {}), ...(d.aiCached ? { aiCacheHits: 1 } : {}) }, { intents: d.intent });
  if (action === "publish") await publishComment(id);
}

async function close(c: StoredComment, reason: string) {
  await comments().doc(c.id).update({ processingStatus: "skipped", reasons: [reason], processedAt: new Date(), updatedAt: new Date() });
  await addUsage(c.tenantId, { skipped: 1 });
}

async function tooManyReplies(c: StoredComment) {
  if (!c.authorKey) return true;
  const s = await comments().where("tenantId", "==", c.tenantId).where("authorKey", "==", c.authorKey).orderBy("receivedAt", "desc").limit(30).get();
  const since = Date.now() - 864e5;
  return s.docs.map((x) => plain<CommentDoc>(x.data()))
    .filter((x) => x.postId === c.postId && x.approvalStatus === "auto_approved" && +x.receivedAt > since && ["published", "simulated", "publishing", "ready"].includes(x.processingStatus)).length >= MAX_AUTO_REPLIES_PER_AUTHOR;
}

/** Sends one approved reply, at most once. */
export async function publishComment(id: string) {
  const c = await loadComment(id);
  if (!c || !c.suggestedReply) return;
  const ref = comments().doc(id);

  if (c.processingStatus === "publishing") {
    // An earlier attempt stopped half-way. The reply may be public already, so a person has to look.
    await ref.update({ processingStatus: "failed", errorClass: "unknown", updatedAt: new Date() });
    await addUsage(c.tenantId, { failed: 1 });
    return;
  }
  if (c.processingStatus !== "ready" || !["approved", "auto_approved"].includes(c.approvalStatus)) return;

  const auto = c.approvalStatus === "auto_approved";
  const backToReview = (reason: string) => ref.update({ processingStatus: "awaiting_review", approvalStatus: "pending", reasons: [reason], updatedAt: new Date() });
  const [account, settings, stopped] = await Promise.all([getDoc<Account>("accounts", c.accountId), getSettings(c.tenantId), platformStopped()]);
  if (stopped || settings.emergencyStop) return void (await backToReview("emergency_stop"));
  if (!account || account.tenantId !== c.tenantId || account.status !== "active") return void (await backToReview("account_disconnected"));
  if (auto && !account.automationEnabled) return void (await backToReview("automation_off"));

  if (!env.publishingEnabled()) {
    await ref.update({ processingStatus: "simulated", publishedReply: null, updatedAt: new Date() });
    await addUsage(c.tenantId, { simulated: 1 });
    return;
  }
  const token = await getToken(account);
  if (!token) { await needsReconnect(account); return void (await backToReview("account_disconnected")); }

  const taken = await db().runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).data();
    if (cur?.processingStatus !== "ready" || cur.replyExternalId) return false;
    tx.update(ref, { processingStatus: "publishing", updatedAt: new Date() });
    return true;
  });
  if (!taken) return;

  let replyId: string;
  try {
    replyId = await publishReply(account, c.externalCommentId, c.suggestedReply, token);
  } catch (e) {
    const cls = e instanceof GraphError ? e.cls : "unknown";
    if (cls === "transient") {
      await ref.update({ processingStatus: "ready", updatedAt: new Date() });
      throw e;
    }
    if (cls === "auth") await needsReconnect(account);
    log.warn("publish_failed", { comment: id, cls, code: e instanceof GraphError ? e.code : null });
    await ref.update({ processingStatus: "failed", errorClass: cls, updatedAt: new Date() });
    await addUsage(c.tenantId, { failed: 1 });
    return;
  }
  const now = new Date();
  await ref.update({ processingStatus: "published", publishedReply: c.suggestedReply, replyExternalId: replyId, repliedAt: now, errorClass: null, updatedAt: now });
  await addUsage(c.tenantId, auto ? { autoReplies: 1 } : { approvedReplies: 1 });
}

const needsReconnect = (a: StoredAccount) => col("accounts").doc(a.id).update({ status: "needs_reconnect", updatedAt: new Date() });
