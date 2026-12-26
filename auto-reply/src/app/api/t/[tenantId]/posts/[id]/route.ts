import { DEFAULT_POST } from "@/config/defaults";
import { ownTemplate } from "@/lib/automation/decide";
import { col } from "@/lib/firebase/admin";
import { getListing } from "@/lib/listings";
import { HttpError, route } from "@/lib/security/http";
import { getPostSettings, ownPost } from "@/lib/services/post-settings";
import { getPrompt, getSettings } from "@/lib/services/tenants";

export const GET = route({ access: "viewer" }, async ({ tenantId, params }) => {
  const at = await ownPost(tenantId, params.id!);
  if (!at) throw new HttpError(404, "not_found");
  const { post, account } = at;
  const [s, settings, prompt, published] = await Promise.all([
    getPostSettings(tenantId, at.id), getSettings(tenantId), getPrompt(tenantId),
    col("comments").where("tenantId", "==", tenantId).where("accountId", "==", account.id).where("postId", "==", post.postId).where("processingStatus", "==", "published").count().get(),
  ]);
  const inherited = ownTemplate(null, account);
  return {
    post: { id: at.id, text: post.text ?? "", permalink: post.permalink ?? null, hasImage: !!post.image, kind: post.kind ?? null, publishedAt: post.publishedAt ?? null, commentsCount: post.commentsCount ?? null, platform: account.platform, accountName: account.name },
    account: { automationEnabled: account.automationEnabled, mode: account.mode },
    settings: Object.fromEntries((Object.keys(DEFAULT_POST) as (keyof typeof DEFAULT_POST)[]).map((k) => [k, (s ?? DEFAULT_POST)[k]])), own: !!s, replyCount: s?.replyCount ?? 0, published: published.data().count,
    inherited: inherited ? { level: "account", text: inherited.text } : { level: "general", text: prompt.generalReply },
    listing: settings.listingSource === "bratsho_car" && post.listingId ? await getListing(post.listingId) : null,
  };
});
