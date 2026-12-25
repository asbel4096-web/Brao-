import { getDoc } from "@/lib/firebase/admin";
import { getPlan, monthKey, usageId, dayKey, type Usage } from "@/lib/billing/usage";
import { route } from "@/lib/security/http";
import { listAccounts } from "@/lib/services/accounts";
import { listMembers } from "@/lib/services/members";
import { getSettings } from "@/lib/services/tenants";

export const GET = route({ access: "tenant_admin" }, async ({ tenantId }) => {
  const now = new Date(), previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15));
  const [p, month, last, day, accounts, members, settings] = await Promise.all([
    getPlan(tenantId), getDoc<Usage>("usage", usageId(tenantId, monthKey())), getDoc<Usage>("usage", usageId(tenantId, monthKey(previous))),
    getDoc<Usage>("usage", usageId(tenantId, dayKey())), listAccounts(tenantId), listMembers(tenantId), getSettings(tenantId),
  ]);
  return {
    ...p, month: month ?? {}, lastMonth: last ?? {}, day: day ?? {}, ai: settings.ai,
    accounts: accounts.filter((a) => a.status !== "pending_selection").length, members: members.length,
  };
});
