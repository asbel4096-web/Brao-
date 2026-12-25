import { after } from "next/server";
import { z } from "zod";
import { col, plain, getDoc } from "@/lib/firebase/admin";
import { HttpError, route } from "@/lib/security/http";
import { atLeast } from "@/lib/security/session";
import { act } from "@/lib/services/actions";
import { ownAccount } from "@/lib/services/accounts";
import { ownComment } from "@/lib/services/comments";
import { audit, log } from "@/lib/services/log";
import { runJob } from "@/lib/services/pipeline";
import { linkPost, postDocId } from "@/lib/services/posts";
import { getListing, listingIdIn } from "@/lib/listings";
import { getSettings } from "@/lib/services/tenants";

export const maxDuration = 60;

export const GET = route({ access: "viewer" }, async ({ tenantId, params, role }) => {
  const c = await ownComment(tenantId, params.id!);
  if (!c) throw new HttpError(404, "not_found");
  const [post, history, settings] = await Promise.all([
    c.postId ? getDoc<{ tenantId: string; text?: string; permalink?: string | null; listingId?: string | null }>("posts", postDocId(c.accountId, c.postId)) : null,
    atLeast(role, "moderator") ? col("logs").where("tenantId", "==", tenantId).where("target", "==", c.id).limit(20).get() : null,
    getSettings(tenantId),
  ]);
  const own = post?.tenantId === tenantId ? post : null;
  const { searchTokens: _s, authorKey: _a, ...safe } = c;
  return {
    comment: safe, post: own && { text: own.text ?? "", permalink: own.permalink ?? null, listingId: own.listingId ?? null },
    listing: settings.listingSource === "bratsho_car" && own?.listingId ? await getListing(own.listingId) : null, canLinkListing: settings.listingSource === "bratsho_car" && !!c.postId,
    history: (history?.docs ?? []).map((d) => plain<{ action: string; createdAt: Date }>(d.data())).map((d) => ({ action: d.action, at: d.createdAt })).sort((a, b) => +a.at - +b.at),
  };
});

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), reply: z.string().max(2000).optional() }),
  z.object({ action: z.literal("reject") }),
  z.object({ action: z.literal("retry"), confirmed: z.boolean().optional() }),
  z.object({ action: z.literal("link_listing"), listing: z.string().trim().max(300) }),
]);
export const POST = route({ access: "moderator", body, perMinute: 120 }, async ({ tenantId, params, body, actor }) => {
  const id = params.id!;
  const c = await ownComment(tenantId, id);
  if (!c) throw new HttpError(404, "not_found");
  if (body.action === "link_listing") {
    const a = await ownAccount(tenantId, c.accountId);
    if (!a || !c.postId || (await getSettings(tenantId)).listingSource !== "bratsho_car") throw new HttpError(400, "invalid_input");
    const listing = listingIdIn(body.listing) ?? body.listing;
    if (listing && !(await getListing(listing))) throw new HttpError(404, "listing_not_found");
    await linkPost(a, c.postId, listing || null);
    await audit(tenantId, actor.uid, "post.linked", id, { listing });
    return { ok: true };
  }
  const { queued } = await act(tenantId, id, actor.uid, body);
  if (queued) after(() => runJob(id).catch((error) => log.error("job_crashed", { id, error })));
  return { ok: true };
});
