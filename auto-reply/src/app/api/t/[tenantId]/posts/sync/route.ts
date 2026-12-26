import { z } from "zod";
import { HttpError, route } from "@/lib/security/http";
import { listAccounts } from "@/lib/services/accounts";
import { syncAccount } from "@/lib/services/post-settings";

export const maxDuration = 60;
const body = z.object({ older: z.array(z.object({ accountId: z.string().max(200), after: z.string().min(1).max(1000) })).max(20).optional() }).strict();

/** Without `older`: the newest posts of every active account. With it: the next page of the given accounts. */
export const POST = route({ access: "moderator", body, perMinute: 10 }, async ({ tenantId, body }) => {
  const active = (await listAccounts(tenantId)).filter((a) => a.status === "active");
  const jobs = body.older ? body.older.map((o) => ({ a: active.find((x) => x.id === o.accountId), after: o.after })) : active.map((a) => ({ a, after: undefined }));
  if (jobs.some((j) => !j.a)) throw new HttpError(404, "not_found");
  return { results: await Promise.all(jobs.map((j) => syncAccount(j.a!, j.after))) };
});
