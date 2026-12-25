import "server-only";
import { col, db, plain } from "@/lib/firebase/admin";
import { dayKey, usageId, type Usage } from "@/lib/billing/usage";

/** One row per day, oldest first, with empty days filled in. */
export async function usageDays(tenantId: string, days: number): Promise<Usage[]> {
  const keys = Array.from({ length: days }, (_, i) => dayKey(new Date(Date.now() - (days - 1 - i) * 864e5)));
  const docs = await db().getAll(...keys.map((k) => col("usage").doc(usageId(tenantId, k))));
  return docs.map((d, i) => (d.exists ? plain<Usage>(d.data()) : { tenantId, period: "day", key: keys[i]! }));
}
