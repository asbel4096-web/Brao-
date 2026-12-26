import { z } from "zod";
import { DEFAULT_POLICY } from "@/config/defaults";
import { decide } from "@/lib/automation/decide";
import { askAi } from "@/lib/ai";
import { getPlan } from "@/lib/billing/usage";
import { HttpError, route } from "@/lib/security/http";
import { getListing, listingIdIn } from "@/lib/listings";
import { ownAccount } from "@/lib/services/accounts";
import { getPostSettings, ownPost } from "@/lib/services/post-settings";
import { isOurs } from "@/lib/services/posts";
import { getPrompt, getRules, getSettings } from "@/lib/services/tenants";

const body = z.object({ text: z.string().trim().min(1).max(1000), accountId: z.string().max(200).optional(), listing: z.string().trim().max(300).optional(), post: z.string().max(400).optional(), useAi: z.boolean().default(false) });

/** Shows what the engine would do with a comment. Nothing is stored and nothing is published. */
export const POST = route({ access: "moderator", body, perMinute: 20 }, async ({ tenantId, body }) => {
  const [settings, prompt, rules, plan] = await Promise.all([getSettings(tenantId), getPrompt(tenantId), getRules(tenantId), getPlan(tenantId)]);
  const at = body.post ? await ownPost(tenantId, body.post) : null;
  if (body.post && !at) throw new HttpError(404, "not_found");
  const account = at?.account ?? (body.accountId ? await ownAccount(tenantId, body.accountId) : null);
  if (body.accountId && !account) throw new HttpError(404, "not_found");
  let listing = body.listing && settings.listingSource === "bratsho_car" ? await getListing(listingIdIn(body.listing) ?? body.listing) : null;
  if (body.listing && !listing) throw new HttpError(404, "listing_not_found");
  const own = at ? await getPostSettings(tenantId, at.id) : null;
  if (at?.post.listingId && !listing && settings.listingSource === "bratsho_car") listing = await getListing(at.post.listingId);
  const postText = at?.post.text ?? "";
  const d = await decide({
    text: body.text, nested: false, authorKnown: true, accountId: account?.id ?? "", postId: at?.post.postId ?? null, post: own, rules, prompt, settings, listing, postText, canMessage: account ? !!account.canMessage : true, postIsOurs: at ? isOurs(at.account, at.post) : false,
    account: account ?? { mode: "hybrid", categoryPolicy: DEFAULT_POLICY, minConfidence: 0.75, nestedComments: "review", automationEnabled: true },
    aiAllowed: body.useAi && plan.usable && plan.plan.aiEnabled && settings.ai.enabled && !settings.emergencyStop,
  }, (facts, handsOff) => askAi({ handsOff, page: account?.name, tenantId, text: body.text, postText, listing, prompt, facts, dailyLimitUsd: settings.ai.dailyLimitUsd, monthlyLimitUsd: Math.min(settings.ai.monthlyLimitUsd, plan.plan.aiMonthlyLimitUsd) }));
  return { decision: d };
});
