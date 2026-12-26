import "server-only";
import { dayKey, monthKey, type Usage } from "@/lib/billing/usage";
import { col, plain } from "@/lib/firebase/admin";
import type { Account, CommentDoc, Subscription } from "@/types";

const DAYS = 14, FAILED = 50;
const sum = (list: Usage[], k: "comments" | "autoReplies" | "approvedReplies" | "aiCalls" | "aiMicros") => list.reduce((a, u) => a + (u[k] ?? 0), 0);

/** Every customer in one look. Each query uses one field, so no new index is needed. No comment text is returned. */
export async function platformOverview() {
  const keys = Array.from({ length: DAYS }, (_, i) => dayKey(new Date(Date.now() - (DAYS - 1 - i) * 864e5))), month = monthKey();
  const count = async (q: FirebaseFirestore.Query) => (await q.count().get()).data().count;
  const [tenants, subs, accounts, usage, failedDocs, failed, pending, queued] = await Promise.all([
    col("tenants").limit(200).get(), col("subscriptions").limit(200).get(), col("accounts").limit(1000).get(), col("usage").where("key", "in", [...keys, month]).limit(4000).get(),
    col("comments").where("processingStatus", "==", "failed").limit(FAILED).get(), count(col("comments").where("processingStatus", "==", "failed")),
    count(col("comments").where("processingStatus", "==", "awaiting_review")), count(col("queue").where("state", "==", "active")),
  ]);
  const names = Object.fromEntries(tenants.docs.map((d) => [d.id, d.data().name as string])), u = usage.docs.map((d) => plain<Usage>(d.data())), now = u.filter((x) => x.period === "month");
  const list = accounts.docs.map((d) => ({ ...plain<Account>(d.data()), id: d.id })), accountNames = Object.fromEntries(list.map((a) => [a.id, a.name]));
  return {
    month: { comments: sum(now, "comments"), autoReplies: sum(now, "autoReplies"), approvedReplies: sum(now, "approvedReplies"), aiCalls: sum(now, "aiCalls"), aiMicros: sum(now, "aiMicros") },
    days: keys.map((key) => { const d = u.filter((x) => x.period === "day" && x.key === key); return { key, autoReplies: sum(d, "autoReplies"), approvedReplies: sum(d, "approvedReplies") }; }),
    tenants: { total: tenants.size, active: tenants.docs.filter((d) => d.data().status === "active").length },
    failed, pending, queued,
    ending: subs.docs.map((d) => ({ ...plain<Subscription>(d.data()), id: d.id })).filter((s) => names[s.id] && s.renewsAt && +s.renewsAt < Date.now() + 7 * 864e5).map((s) => ({ id: s.id, name: names[s.id]!, renewsAt: s.renewsAt })),
    accounts: list.filter((a) => names[a.tenantId] && a.status !== "disconnected").map((a) => ({
      id: a.id, tenantId: a.tenantId, tenantName: names[a.tenantId]!, name: a.name, username: a.username ?? null, platform: a.platform, status: a.status, mode: a.mode, automationEnabled: a.automationEnabled,
      comments: now.reduce((n, x) => n + (x.account?.[a.id] ?? 0), 0),
    })).sort((a, b) => a.tenantName.localeCompare(b.tenantName) || b.comments - a.comments),
    failures: failedDocs.docs.map((d) => ({ ...plain<CommentDoc>(d.data()), id: d.id })).filter((c) => names[c.tenantId]).sort((a, b) => +b.receivedAt - +a.receivedAt)
      .map((c) => ({ id: c.id, tenantId: c.tenantId, tenantName: names[c.tenantId]!, accountName: accountNames[c.accountId] ?? c.accountId, platform: c.platform, errorClass: c.errorClass ?? null, at: c.receivedAt })),
  };
}

/** What people did, across all customers. */
export async function platformLog() {
  const [logs, tenants, members] = await Promise.all([col("logs").orderBy("createdAt", "desc").limit(150).get(), col("tenants").limit(200).get(), col("members").limit(1000).get()]);
  const names = Object.fromEntries(tenants.docs.map((d) => [d.id, d.data().name as string])), who = Object.fromEntries(members.docs.map((d) => [d.data().uid as string, d.data().email as string]));
  return logs.docs.map((d) => ({ ...plain<{ type: string; tenantId: string | null; action: string; actor: string; createdAt: Date }>(d.data()), id: d.id })).filter((l) => l.type === "audit").slice(0, 100)
    .map((l) => ({ id: l.id, action: l.action, at: l.createdAt, tenantName: (l.tenantId && names[l.tenantId]) || null, by: who[l.actor] ?? (l.actor === "meta" ? "meta" : "platform") }));
}
