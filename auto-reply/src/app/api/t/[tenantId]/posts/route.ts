import { z } from "zod";
import { HttpError, route } from "@/lib/security/http";
import { ownTemplate } from "@/lib/automation/decide";
import { listAccounts } from "@/lib/services/accounts";
import { audit } from "@/lib/services/log";
import { allPostSettings, listStoredPosts, postInput, postKey, resetPosts, savePosts } from "@/lib/services/post-settings";
import { getPrompt } from "@/lib/services/tenants";

/** Everything the list needs, once. Search, filters and "select all" then work on the same complete list. */
export const GET = route({ access: "viewer" }, async ({ tenantId }) => {
  const [posts, settings, accounts, prompt] = await Promise.all([listStoredPosts(tenantId), allPostSettings(tenantId), listAccounts(tenantId), getPrompt(tenantId)]);
  const live = accounts.filter((a) => a.status === "active" || a.status === "needs_reconnect"), byId = new Map(live.map((a) => [a.id, a]));
  return {
    accounts: live.map((a) => ({ id: a.id, name: a.name, platform: a.platform, status: a.status, automationEnabled: a.automationEnabled, mode: a.mode, replyTemplate: a.replyTemplate ?? "", syncedAt: a.postsSyncedAt ?? null })),
    generalReply: prompt.generalReply,
    posts: posts.filter((p) => byId.has(p.accountId)).map((p) => {
      const a = byId.get(p.accountId)!, s = settings.get(p.id) ?? null, tpl = ownTemplate(s, a);
      return {
        id: p.id, accountId: p.accountId, accountName: a.name, platform: a.platform, text: (p.text ?? "").slice(0, 600), permalink: p.permalink ?? null, hasImage: !!p.image, kind: p.kind ?? null,
        publishedAt: p.publishedAt ?? null, commentsCount: p.commentsCount ?? null, enabled: s?.enabled ?? null, requireApproval: s?.requireApproval ?? false, hasTemplate: !!s?.template, templateLevel: tpl ? (tpl.source === "template_post" ? "post" : "account") : "general",
      };
    }).sort((x, y) => +(y.publishedAt ?? 0) - +(x.publishedAt ?? 0) || x.id.localeCompare(y.id)),
  };
});

const ids = z.array(postKey).min(1).max(400);
const body = z.union([
  z.object({ ids, settings: postInput.refine((s) => Object.keys(s).length > 0), resetCount: z.boolean().optional() }).strict(),
  z.object({ ids, reset: z.literal(true) }).strict(),
]);
/** One post or many: only the given posts change, and only in the given fields. */
export const PATCH = route({ access: "tenant_admin", body }, async ({ tenantId, body, actor }) => {
  const ok = "reset" in body ? await resetPosts(tenantId, body.ids) : await savePosts(tenantId, body.ids, body.settings, actor.uid, body.resetCount);
  if (!ok) throw new HttpError(404, "not_found");
  await audit(tenantId, actor.uid, "reset" in body ? "post.settings_reset" : "post.settings_changed", body.ids.length === 1 ? body.ids[0]! : "", { posts: body.ids.length, ...("settings" in body && { fields: Object.keys(body.settings) }) });
  return { ok: true, posts: new Set(body.ids).size };
});
