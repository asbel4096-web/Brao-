import { z } from "zod";
import { DEFAULT_PLANS } from "@/config/defaults";
import { col, plain } from "@/lib/firebase/admin";
import { route } from "@/lib/security/http";
import type { Plan } from "@/types";

export const GET = route({ access: "signed_in" }, async () => {
  const stored = Object.fromEntries((await col("plans").limit(50).get()).docs.map((d) => [d.id, plain<Plan>(d.data())]));
  return { plans: Object.entries({ ...DEFAULT_PLANS, ...stored }).map(([id, p]) => ({ ...p, id })).sort((a, b) => a.order - b.order) };
});

const body = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,30}$/), name: z.object({ ar: z.string().min(1).max(40), en: z.string().min(1).max(40) }),
  maxAccounts: z.number().int().min(1).max(500), maxCommentsPerMonth: z.number().int().min(1).max(5_000_000), maxMembers: z.number().int().min(1).max(500),
  aiEnabled: z.boolean(), aiMonthlyLimitUsd: z.number().min(0).max(10_000), advancedAnalytics: z.boolean(), order: z.number().int().min(0).max(100),
});
export const PUT = route({ access: "platform", body }, async ({ body: { id, ...p } }) => {
  const now = new Date();
  await col("plans").doc(id).set({ ...p, status: "active", updatedAt: now, createdAt: now });
});
