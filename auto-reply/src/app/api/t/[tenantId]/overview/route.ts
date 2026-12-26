import { after } from "next/server";
import { env } from "@/lib/env";
import { col, getDoc } from "@/lib/firebase/admin";
import { getPlan, monthKey, usageId, type Usage } from "@/lib/billing/usage";
import { route } from "@/lib/security/http";
import { listAccounts } from "@/lib/services/accounts";
import { readInstagram } from "@/lib/services/instagram-reader";
import { getSettings, platformStopped } from "@/lib/services/tenants";
import { usageDays } from "@/lib/services/analytics";

export const GET = route({ access: "viewer" }, async ({ tenantId }) => {
  after(() => readInstagram(tenantId));
  const count = async (status: string) => (await col("comments").where("tenantId", "==", tenantId).where("processingStatus", "==", status).count().get()).data().count;
  const [month, days, pending, failed, accounts, settings, plan, stopped] = await Promise.all([
    getDoc<Usage>("usage", usageId(tenantId, monthKey())), usageDays(tenantId, 14), count("awaiting_review"), count("failed"),
    listAccounts(tenantId), getSettings(tenantId), getPlan(tenantId), platformStopped(),
  ]);
  return {
    month: month ?? {}, days, pending, failed,
    accounts: accounts.map((a) => ({ id: a.id, name: a.name, platform: a.platform, status: a.status, mode: a.mode, automationEnabled: a.automationEnabled })),
    emergencyStop: settings.emergencyStop, platformStopped: stopped, publishing: env.publishingEnabled(),
    plan: { name: plan.plan.name, maxCommentsPerMonth: plan.plan.maxCommentsPerMonth, usable: plan.usable },
  };
});
