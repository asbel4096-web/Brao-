import { z } from "zod";
import { col, plain } from "@/lib/firebase/admin";
import { HttpError, route } from "@/lib/security/http";
import { normalizeText, stemText } from "@/lib/automation/text";
import { listAccounts } from "@/lib/services/accounts";
import { APPROVAL_STATUSES, INTENTS, PLATFORMS, PROCESSING_STATUSES, type CommentDoc } from "@/types";

const query = z.object({
  platform: z.enum(PLATFORMS).optional(), accountId: z.string().max(200).optional(), intent: z.enum(INTENTS).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(), processingStatus: z.enum(PROCESSING_STATUSES).optional(),
  from: z.coerce.date().optional(), to: z.coerce.date().optional(), q: z.string().max(100).optional(), before: z.coerce.date().optional(),
});
const PAGE = 25;

export const GET = route({ access: "viewer" }, async ({ tenantId, req }) => {
  const r = query.safeParse(Object.fromEntries([...req.nextUrl.searchParams].filter(([, v]) => v)));
  if (!r.success) throw new HttpError(400, "invalid_input");
  const f = r.data;
  let s = col("comments").where("tenantId", "==", tenantId);
  for (const k of ["platform", "accountId", "intent", "approvalStatus", "processingStatus"] as const) if (f[k]) s = s.where(k, "==", f[k]);
  const words = f.q ? stemText(normalizeText(f.q)).split(" ").filter((w) => w.length > 1) : [];
  if (words[0]) s = s.where("searchTokens", "array-contains", words[0]);
  if (f.from) s = s.where("receivedAt", ">=", f.from);
  if (f.to) s = s.where("receivedAt", "<", new Date(+f.to + 864e5));
  if (f.before) s = s.where("receivedAt", "<", f.before);
  // Firestore checks one word; the remaining words are checked here.
  const take = words.length > 1 ? 200 : PAGE + 1;
  const docs = (await s.orderBy("receivedAt", "desc").limit(take).get()).docs.map((d) => ({ ...plain<CommentDoc>(d.data()), id: d.id }))
    .filter((c) => words.every((w) => c.searchTokens.includes(w)));
  const names = Object.fromEntries((await listAccounts(tenantId)).map((a) => [a.id, a.name]));
  const page = docs.slice(0, PAGE);
  return {
    comments: page.map(({ searchTokens: _s, authorKey: _a, ...c }) => ({ ...c, accountName: names[c.accountId] ?? c.accountId })),
    next: docs.length > PAGE ? page[PAGE - 1]!.receivedAt : null,
  };
});
