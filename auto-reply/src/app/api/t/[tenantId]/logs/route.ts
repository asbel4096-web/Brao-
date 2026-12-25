import { col, plain } from "@/lib/firebase/admin";
import { route } from "@/lib/security/http";
import { listMembers } from "@/lib/services/members";

export const GET = route({ access: "tenant_admin" }, async ({ tenantId }) => {
  const [s, members] = await Promise.all([col("logs").where("tenantId", "==", tenantId).orderBy("createdAt", "desc").limit(100).get(), listMembers(tenantId)]);
  const who = Object.fromEntries(members.map((m) => [m.uid, m.email]));
  return { logs: s.docs.map((d) => ({ ...plain<{ action: string; actor: string; createdAt: Date }>(d.data()), id: d.id })).map((l) => ({ id: l.id, action: l.action, at: l.createdAt, by: who[l.actor] ?? (l.actor === "meta" ? "meta" : "platform") })) };
});
