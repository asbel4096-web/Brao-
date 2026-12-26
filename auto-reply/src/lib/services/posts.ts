import "server-only";
import { col, getDoc } from "@/lib/firebase/admin";
import { getListing, listingIdIn } from "@/lib/listings";
import { fetchPost } from "@/lib/meta/replies";
import type { ListingFacts, PostKind, TenantSettings } from "@/types";
import type { StoredAccount } from "./accounts";
import { log } from "./log";

export interface PostDoc { tenantId: string; accountId: string; postId: string; text: string; permalink: string | null; listingId: string | null; linkedBy: "text" | "person" | null; fetchedAt?: Date; createdAt?: Date; expireAt?: Date;
  /** filled when the post list is read from the platform */
  image?: string | null; kind?: PostKind; publishedAt?: Date | null; commentsCount?: number | null;
  /** published by the account itself, not by a visitor on its page */
  ours?: boolean }
/** The post list is read from what the account published, so a post with a kind came from there. */
export const isOurs = (a: Pick<StoredAccount, "platform">, p: Pick<PostDoc, "ours" | "kind"> | null) => a.platform === "instagram" || !!p?.ours || !!p?.kind;
export const postDocId = (accountId: string, postId: string) => `${accountId}__${postId}`;

/** What the post says and which car it shows: a person's choice first, then a listing link in the post. */
export async function postContext(a: StoredAccount, postId: string | null, token: string | null, s: TenantSettings): Promise<{ text: string; listing: ListingFacts | null; listingId: string | null; ours: boolean }> {
  if (!postId) return { text: "", listing: null, listingId: null, ours: false };
  const id = postDocId(a.id, postId);
  let p = await getDoc<PostDoc>("posts", id);
  if (p && p.tenantId !== a.tenantId) p = null;
  if (token && (!p?.fetchedAt || +p.fetchedAt + 24 * 3600000 < Date.now())) {
    try {
      const f = await fetchPost(a, postId, token);
      const now = new Date();
      const byPerson = p?.linkedBy === "person";
      const listingId = byPerson ? p!.listingId : listingIdIn(f.text);
      const next = { tenantId: a.tenantId, accountId: a.id, postId, text: f.text.slice(0, 3000), permalink: f.permalink, listingId, linkedBy: byPerson ? ("person" as const) : listingId ? ("text" as const) : null, ours: f.ours, fetchedAt: now, updatedAt: now, status: "active", expireAt: new Date(+now + s.retentionDays * 864e5) };
      await col("posts").doc(id).set({ ...next, ...(p ? {} : { createdAt: now }) }, { merge: true });
      p = { ...(p ?? {}), ...next, id };
    } catch (e) { log.warn("post_fetch_failed", { account: a.id, error: e }); }
  }
  const listing = s.listingSource === "bratsho_car" && p?.listingId ? await getListing(p.listingId) : null;
  return { text: p?.text ?? "", listing, listingId: p?.listingId ?? null, ours: isOurs(a, p) };
}

export async function linkPost(a: StoredAccount, postId: string, listingId: string | null) {
  const now = new Date();
  await col("posts").doc(postDocId(a.id, postId)).set({ tenantId: a.tenantId, accountId: a.id, postId, listingId, linkedBy: "person", updatedAt: now, status: "active", expireAt: new Date(+now + 365 * 864e5) }, { merge: true });
}
