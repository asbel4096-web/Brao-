import "server-only";
import { HANDOFF_REPLY, MAX_AUTO_REPLIES_PER_AUTHOR, PRIVATE_REPLY_MS } from "@/config/defaults";
import { askAi } from "@/lib/ai";
import { decide } from "@/lib/automation/decide";
import { claimsSent } from "@/lib/automation/safety";
import { FieldValue } from "firebase-admin/firestore";
import { fillName, NAME_TOKEN } from "@/lib/automation/placeholders";
import { addUsage, countComment, getPlan } from "@/lib/billing/usage";
import { env } from "@/lib/env";
import { col, db, getDoc, plain } from "@/lib/firebase/admin";
import { GraphError } from "@/lib/meta/graph";
import { fetchCommenterName, publishReply, sendPrivateReply } from "@/lib/meta/replies";
import { claim, complete, fail } from "@/lib/queue";
import type { Account, CommentDoc } from "@/types";
import { getToken, type StoredAccount } from "./accounts";
import type { StoredComment } from "./comments";
import { log } from "./log";
import { getPostSettings } from "./post-settings";
import { notify } from "./push";
import { postContext, postDocId } from "./posts";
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
  await notify(c.tenantId, "failed", (await getDoc<Account>("accounts", c.accountId))?.name ?? "");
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

  const [settings, prompt, rules, token, own] = await Promise.all([getSettings(c.tenantId), getPrompt(c.tenantId), getRules(c.tenantId), getToken(account), c.postId ? getPostSettings(c.tenantId, postDocId(c.accountId, c.postId)) : null]);
  const post = await postContext(account, c.postId, token, settings);
  const d = await decide({
    text: c.commentText, nested: c.nested, authorKnown: !!c.authorKey, accountId: c.accountId, postId: c.postId, account, rules, prompt, settings, post: own,
    listing: post.listing, postText: post.text, postIsOurs: post.ours, canMessage: !!account.canMessage, aiAllowed: plan.plan.aiEnabled && settings.ai.enabled && !settings.emergencyStop,
  }, (facts, handsOff) => askAi({
    handsOff, page: account.name, tenantId: c.tenantId, text: c.commentText, postText: post.text, listing: post.listing, prompt, facts,
    dailyLimitUsd: settings.ai.dailyLimitUsd, monthlyLimitUsd: Math.min(settings.ai.monthlyLimitUsd, plan.plan.aiMonthlyLimitUsd),
  }));

  let { action } = d;
  const reasons = [...d.reasons];
  if (action === "publish" && (await tooManyReplies(c))) { action = account.mode === "automatic" && ((own?.enabled ?? null) === null || settings.replyAll) ? "skip" : "review"; reasons.push("repeated_author"); }
  if (action === "publish" && (settings.emergencyStop || (await platformStopped()))) { action = "review"; reasons.push("emergency_stop"); }

  const now = new Date();
  const saved = await db().runTransaction(async (tx) => {
    // The comment may have been edited or removed while we were deciding.
    const cur = (await tx.get(comments().doc(id))).data();
    if (cur?.processingStatus !== "received" || cur.commentText !== c.commentText) return false;
    // Counted in the same transaction, so comments that arrive together cannot pass the post's limit.
    let postCounted = false;
    if (action === "publish" && own) {
      const ref = col("postSettings").doc(own.id), live = (await tx.get(ref)).data();
      if (live) {
        if (live.maxReplies != null && (live.replyCount ?? 0) >= live.maxReplies) { action = "review"; reasons.push("post_limit"); }
        else { tx.update(ref, { replyCount: FieldValue.increment(1) }); postCounted = true; }
      }
    }
    tx.update(comments().doc(id), {
      intent: d.intent, confidence: d.confidence, language: d.language, decisionSource: d.source, matchedRuleId: d.ruleId, listingId: post.listingId, suggestedReply: d.reply, privateReply: action === "skip" ? null : d.privateReply, privateStatus: null, reasons,
      approvalStatus: action === "publish" ? "auto_approved" : action === "review" ? "pending" : "none",
      processingStatus: action === "publish" ? "ready" : action === "review" ? "awaiting_review" : "skipped",
      processedAt: now, updatedAt: now, postCounted,
    });
    return true;
  });
  if (!saved) return;
  await addUsage(c.tenantId, { processed: 1, ...(action === "skip" ? { skipped: 1 } : action === "review" ? { reviewed: 1 } : {}), ...(d.aiCached ? { aiCacheHits: 1 } : {}) }, { intents: d.intent });
  if (action === "publish") await publishComment(id);
  // A comment held back by the emergency stop is not news: the person stopped publishing themself.
  else if (action === "review" && !settings.emergencyStop) await notify(c.tenantId, "review", account.name);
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
  const backToReview = async (reason: string) => { await ref.update({ processingStatus: "awaiting_review", approvalStatus: "pending", reasons: [reason], updatedAt: new Date() }); await freePlace(c); };
  const [account, settings, stopped, own] = await Promise.all([getDoc<Account>("accounts", c.accountId), getSettings(c.tenantId), platformStopped(), auto && c.postId ? getPostSettings(c.tenantId, postDocId(c.accountId, c.postId)) : null]);
  if (stopped || settings.emergencyStop) return void (await backToReview("emergency_stop"));
  if (!account || account.tenantId !== c.tenantId || account.status !== "active") return void (await backToReview("account_disconnected"));
  if (auto && !account.automationEnabled) return void (await backToReview("automation_off"));
  // The post may have been switched off after the decision.
  if (own?.enabled === false) return void (await backToReview("post_off"));
  if (own?.requireApproval) return void (await backToReview("post_approval"));

  if (!env.publishingEnabled()) {
    await ref.update({ processingStatus: "simulated", publishedReply: null, updatedAt: new Date() });
    await addUsage(c.tenantId, { simulated: 1 });
    return;
  }
  const token = await getToken(account);
  if (!token) { await needsReconnect(account); return void (await backToReview("account_disconnected")); }

  const name = `${c.suggestedReply}${c.privateReply ?? ""}`.includes(NAME_TOKEN) ? await fetchCommenterName(account, c.externalCommentId, token) : null;
  const taken = await db().runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).data();
    if (cur?.processingStatus !== "ready" || cur.replyExternalId) return false;
    tx.update(ref, { processingStatus: "publishing", updatedAt: new Date() });
    return true;
  });
  if (!taken) return;

  let reply = c.suggestedReply;
  if (c.privateReply) {
    // The message goes first, so that the public reply never says something that did not happen.
    let sent = c.privateStatus ?? null;
    if (!sent) { sent = await sendPrivately(account, c, fillName(c.privateReply, name), token); await ref.update({ privateStatus: sent, updatedAt: new Date() }); }
    if (sent !== "sent" && claimsSent(reply)) reply = HANDOFF_REPLY[c.language ?? "ar"];
  }
  const text = fillName(reply, name);
  let replyId: string;
  try {
    replyId = await publishReply(account, c.externalCommentId, text, token);
  } catch (e) {
    const code = e instanceof GraphError ? e.code : null;
    let cls = e instanceof GraphError ? e.cls : "unknown";
    if (cls === "transient") {
      await ref.update({ processingStatus: "ready", updatedAt: new Date() });
      throw e;
    }
    if (cls === "auth") {
      if (await connectionLost(account, code, c.postId ?? id)) await needsReconnect(account);
      else cls = "permanent";
    }
    log.warn("publish_failed", { comment: id, cls, code });
    await ref.update({ processingStatus: "failed", errorClass: cls, errorCode: code, updatedAt: new Date() });
    if (cls !== "unknown") await freePlace(c);
    await addUsage(c.tenantId, { failed: 1 });
    if (cls !== "auth") await notify(c.tenantId, "failed", account.name);
    return;
  }
  const now = new Date();
  await ref.update({ processingStatus: "published", publishedReply: reply, replyExternalId: replyId, repliedAt: now, errorClass: null, updatedAt: now });
  if (account.refusedPosts?.length) await col("accounts").doc(account.id).update({ refusedPosts: [] });
  await addUsage(c.tenantId, auto ? { autoReplies: 1 } : { approvedReplies: 1 });
}

/** Never stops the public reply: without the permission, or for someone who takes no messages, that one is still due. */
async function sendPrivately(a: StoredAccount, c: StoredComment, text: string, token: string): Promise<"sent" | "failed" | "unsure"> {
  if (!a.canMessage || +c.receivedAt + PRIVATE_REPLY_MS < Date.now()) return "failed";
  try { await sendPrivateReply(a, c.externalCommentId, text, token); return "sent"; } catch (e) {
    log.warn("private_reply_failed", { comment: c.id, cls: e instanceof GraphError ? e.cls : "unknown", code: e instanceof GraphError ? e.code : null });
    return e instanceof GraphError && e.cls !== "unknown" ? "failed" : "unsure";
  }
}

/** An automatic reply that never went out does not use up the post's limit. */
async function freePlace(c: StoredComment) {
  if (!c.postCounted || !c.postId) return;
  const ref = comments().doc(c.id), s = col("postSettings").doc(postDocId(c.accountId, c.postId));
  await db().runTransaction(async (tx) => {
    const [cur, own] = [await tx.get(ref), await tx.get(s)];
    if (!cur.data()?.postCounted) return;
    tx.update(ref, { postCounted: false });
    if (own.exists && (own.data()!.replyCount ?? 0) > 0) tx.update(s, { replyCount: FieldValue.increment(-1) });
  });
}

/** Meta answers "no permission" both for a lost connection and for a post it does not let the Page answer on. Only a dead token, or refusals on several posts with nothing published in between, stops the account. */
const MAX_REFUSED_POSTS = 3;
async function connectionLost(a: StoredAccount, code: number | null, post: string): Promise<boolean> {
  if (code === 190 || code === 102) return true;
  const ref = col("accounts").doc(a.id);
  return db().runTransaction(async (tx) => {
    const posts = new Set<string>((await tx.get(ref)).data()?.refusedPosts ?? []).add(post);
    tx.update(ref, { refusedPosts: [...posts] });
    return posts.size >= MAX_REFUSED_POSTS;
  });
}

async function needsReconnect(a: StoredAccount) {
  await col("accounts").doc(a.id).update({ status: "needs_reconnect", updatedAt: new Date() });
  await notify(a.tenantId, "reconnect", a.name);
}
