import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { DEFAULT_PLANS } from "@/config/defaults";
import { col, db, getDoc } from "@/lib/firebase/admin";
import type { Plan, Subscription } from "@/types";

/** Libya is UTC+2 all year; usage days and months follow it. */
const local = (d = new Date()) => new Date(+d + 2 * 3600000).toISOString();
export const dayKey = (d?: Date) => local(d).slice(0, 10);
export const monthKey = (d?: Date) => local(d).slice(0, 7);
export const usageId = (tenantId: string, key: string) => `${tenantId}_${key}`;

export interface Usage {
  tenantId: string; period: "day" | "month"; key: string;
  comments?: number; processed?: number; autoReplies?: number; approvedReplies?: number; simulated?: number; failed?: number; skipped?: number; reviewed?: number;
  aiCalls?: number; aiCacheHits?: number; aiInputTokens?: number; aiOutputTokens?: number; aiMicros?: number;
  platform?: Record<string, number>; intents?: Record<string, number>; account?: Record<string, number>;
}
type Counters = Partial<Record<"comments" | "processed" | "autoReplies" | "approvedReplies" | "simulated" | "failed" | "skipped" | "reviewed" | "aiCalls" | "aiCacheHits" | "aiInputTokens" | "aiOutputTokens" | "aiMicros", number>>;
type Groups = { platform?: string; intents?: string; account?: string };

function patch(tenantId: string, period: "day" | "month", key: string, c: Counters, g: Groups) {
  return {
    tenantId, period, key, status: "open", updatedAt: new Date(),
    ...Object.fromEntries(Object.entries(c).map(([k, n]) => [k, FieldValue.increment(n!)])),
    ...Object.fromEntries(Object.entries(g).filter(([, v]) => v).map(([k, v]) => [k, { [v as string]: FieldValue.increment(1) }])),
  };
}
export async function addUsage(tenantId: string, c: Counters, g: Groups = {}) {
  const b = db().batch();
  b.set(col("usage").doc(usageId(tenantId, dayKey())), patch(tenantId, "day", dayKey(), c, g), { merge: true });
  b.set(col("usage").doc(usageId(tenantId, monthKey())), patch(tenantId, "month", monthKey(), c, g), { merge: true });
  await b.commit();
}

export async function getPlan(tenantId: string): Promise<{ plan: Plan; subscription: Subscription | null; usable: boolean }> {
  const subscription = await getDoc<Subscription>("subscriptions", tenantId);
  const stored = subscription ? await getDoc<Plan>("plans", subscription.planId) : null;
  const plan = stored ?? DEFAULT_PLANS[subscription?.planId ?? "starter"] ?? DEFAULT_PLANS.starter!;
  // Three days of grace after the renewal date.
  const usable = !!subscription && ["trialing", "active", "past_due"].includes(subscription.status) && +subscription.renewsAt + 3 * 864e5 > Date.now();
  return { plan, subscription, usable };
}

/** Counts one comment against the month. False when the plan's limit is reached. Counting twice is prevented by comment.counted. */
export async function countComment(tenantId: string, commentId: string, max: number, g: Groups): Promise<boolean> {
  const c = col("comments").doc(commentId), m = col("usage").doc(usageId(tenantId, monthKey()));
  return db().runTransaction(async (tx) => {
    const [cs, ms] = [await tx.get(c), await tx.get(m)];
    if (cs.data()?.counted) return true;
    if (((ms.data()?.comments as number | undefined) ?? 0) >= max) return false;
    tx.update(c, { counted: true });
    tx.set(m, patch(tenantId, "month", monthKey(), { comments: 1 }, g), { merge: true });
    tx.set(col("usage").doc(usageId(tenantId, dayKey())), patch(tenantId, "day", dayKey(), { comments: 1 }, g), { merge: true });
    return true;
  });
}

/** Sets the worst-case price aside before an AI call, so parallel calls cannot pass the limit together. */
export async function reserveAi(tenantId: string, micros: number, dailyUsd: number, monthlyUsd: number): Promise<{ settle(actual: Counters): Promise<void> } | null> {
  const dk = dayKey(), mk = monthKey();
  const d = col("usage").doc(usageId(tenantId, dk)), m = col("usage").doc(usageId(tenantId, mk));
  const ok = await db().runTransaction(async (tx) => {
    const [ds, ms] = [await tx.get(d), await tx.get(m)];
    const spent = (s: FirebaseFirestore.DocumentSnapshot) => (s.data()?.aiMicros as number | undefined) ?? 0;
    if (spent(ds) + micros > dailyUsd * 1e6 || spent(ms) + micros > monthlyUsd * 1e6) return false;
    tx.set(d, patch(tenantId, "day", dk, { aiMicros: micros }, {}), { merge: true });
    tx.set(m, patch(tenantId, "month", mk, { aiMicros: micros }, {}), { merge: true });
    return true;
  });
  if (!ok) return null;
  return {
    async settle(actual) {
      const c = { ...actual, aiMicros: (actual.aiMicros ?? 0) - micros };
      const b = db().batch();
      b.set(d, patch(tenantId, "day", dk, c, {}), { merge: true });
      b.set(m, patch(tenantId, "month", mk, c, {}), { merge: true });
      await b.commit();
    },
  };
}
