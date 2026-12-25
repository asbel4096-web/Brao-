import { getPlan } from "@/lib/billing/usage";
import { route } from "@/lib/security/http";
import { listAccounts } from "@/lib/services/accounts";
import { usageDays } from "@/lib/services/analytics";

export const GET = route({ access: "viewer" }, async ({ tenantId, req }) => {
  const { plan } = await getPlan(tenantId);
  // The longer ranges are part of "advanced analytics".
  const max = plan.advancedAnalytics ? 90 : 30;
  const days = Math.min(Math.max(Number(req.nextUrl.searchParams.get("days")) || 30, 7), max);
  return { days: await usageDays(tenantId, days), maxDays: max, accounts: Object.fromEntries((await listAccounts(tenantId)).map((a) => [a.id, a.name])) };
});
