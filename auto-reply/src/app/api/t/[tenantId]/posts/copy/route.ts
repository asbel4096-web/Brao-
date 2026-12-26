import { z } from "zod";
import { HttpError, route } from "@/lib/security/http";
import { audit } from "@/lib/services/log";
import { copyPost, postKey } from "@/lib/services/post-settings";

const body = z.object({ from: postKey, to: z.array(postKey).min(1).max(400) }).strict().refine((b) => b.to.some((x) => x !== b.from), { path: ["to"] });
export const POST = route({ access: "tenant_admin", body }, async ({ tenantId, body, actor }) => {
  if (!(await copyPost(tenantId, body.from, body.to, actor.uid))) throw new HttpError(404, "not_found");
  await audit(tenantId, actor.uid, "post.settings_copied", body.from, { posts: body.to.length });
});
