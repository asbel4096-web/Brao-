import "server-only";
import { z } from "zod";
import { DEFAULT_POST } from "@/config/defaults";
import { col, db, getDoc, plain } from "@/lib/firebase/admin";
import { listingIdIn } from "@/lib/listings";
import { GraphError } from "@/lib/meta/graph";
import { listPosts } from "@/lib/meta/posts";
import { POST_INTENTS, type PostSettings } from "@/types";
import { getToken, listAccounts, ownAccount, type StoredAccount } from "./accounts";
import { log } from "./log";
import { postDocId, type PostDoc } from "./posts";
import { knownPlaceholders } from "./rule-input";
import { getSettings } from "./tenants";

export type StoredPostSettings = PostSettings & { id: string; replyCount: number };
type SettingsDoc = Partial<PostSettings> & { tenantId: string; accountId: string; postId: string; replyCount?: number };

const KEYS = Object.keys(DEFAULT_POST) as (keyof PostSettings)[];
function complete(id: string, d: SettingsDoc): StoredPostSettings {
  const s = Object.fromEntries(KEYS.map((k) => [k, d[k] ?? DEFAULT_POST[k]])) as unknown as PostSettings;
  return { ...s, id, replyCount: d.replyCount ?? 0 };
}

export async function getPostSettings(tenantId: string, id: string): Promise<StoredPostSettings | null> {
  const d = await getDoc<SettingsDoc>("postSettings", id);
  return d?.tenantId === tenantId ? complete(id, d) : null;
}
export async function allPostSettings(tenantId: string): Promise<Map<string, StoredPostSettings>> {
  const s = await col("postSettings").where("tenantId", "==", tenantId).limit(MAX_POSTS * 2).get();
  return new Map(s.docs.map((d) => [d.id, complete(d.id, plain<SettingsDoc>(d.data()))]));
}

export const MAX_POSTS = 1000;
export const postKey = z.string().max(400).regex(/^[a-z]+_[A-Za-z0-9-]+__[A-Za-z0-9_-]+$/);
export async function ownPost(tenantId: string, id: string): Promise<{ id: string; post: PostDoc; account: StoredAccount } | null> {
  const p = postKey.safeParse(id).success ? await getDoc<PostDoc>("posts", id) : null;
  if (p?.tenantId !== tenantId) return null;
  const account = await ownAccount(tenantId, p.accountId);
  return account ? { id, post: p, account } : null;
}
export async function listStoredPosts(tenantId: string): Promise<(PostDoc & { id: string })[]> {
  const s = await col("posts").where("tenantId", "==", tenantId).limit(MAX_POSTS).get();
  return s.docs.map((d) => ({ ...plain<PostDoc>(d.data()), id: d.id }));
}

export const postInput = z.object({
  enabled: z.boolean().nullable(), template: z.string().trim().max(500).refine(knownPlaceholders), useKeywords: z.boolean(), useAi: z.boolean(), requireApproval: z.boolean(),
  maxReplies: z.number().int().min(1).max(100000).nullable(), intents: z.array(z.enum(POST_INTENTS)).max(POST_INTENTS.length).transform((x) => [...new Set(x)]),
  vehicleName: z.string().trim().max(160), price: z.number().positive().max(1e10).nullable(), listingUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(300)]),
}).partial().strict();
export type PostPatch = z.infer<typeof postInput>;

async function ownIds(tenantId: string, ids: string[]): Promise<{ id: string; post: PostDoc }[] | null> {
  const unique = [...new Set(ids)];
  const [docs, accounts] = await Promise.all([db().getAll(...unique.map((id) => col("posts").doc(id))), listAccounts(tenantId)]);
  const live = new Set(accounts.map((a) => a.id));
  const own = docs.filter((d) => d.exists && d.data()!.tenantId === tenantId && live.has(d.data()!.accountId as string));
  return own.length === unique.length ? own.map((d) => ({ id: d.id, post: plain<PostDoc>(d.data()) })) : null;
}

/** Changes only the given fields, on exactly the given posts. False, with nothing changed, if one of them is not this tenant's. */
export async function savePosts(tenantId: string, ids: string[], patch: PostPatch, by: string, resetCount = false): Promise<boolean> {
  const own = await ownIds(tenantId, ids);
  if (!own) return false;
  const now = new Date(), b = db().batch();
  for (const { id, post } of own) b.set(col("postSettings").doc(id), { tenantId, accountId: post.accountId, postId: post.postId, ...patch, ...(resetCount && { replyCount: 0 }), updatedBy: by, updatedAt: now }, { merge: true });
  await b.commit();
  return true;
}
/** Back to following the account. */
export async function resetPosts(tenantId: string, ids: string[]): Promise<boolean> {
  const own = await ownIds(tenantId, ids);
  if (!own) return false;
  const b = db().batch();
  own.forEach((x) => b.delete(col("postSettings").doc(x.id)));
  await b.commit();
  return true;
}
/** The car's name, price and link belong to one post, so they are never copied. The reply count is not copied either. */
export async function copyPost(tenantId: string, from: string, to: string[], by: string): Promise<boolean> {
  if (!(await ownPost(tenantId, from))) return false;
  const { id: _i, replyCount: _c, vehicleName: _v, price: _p, listingUrl: _l, ...settings } = (await getPostSettings(tenantId, from)) ?? { ...DEFAULT_POST, id: from, replyCount: 0 };
  return savePosts(tenantId, to.filter((x) => x !== from), settings, by);
}

export interface SyncResult { accountId: string; name: string; found: number; next: string | null; error: "reconnect" | "platform" | null }
/** Reads posts from the platform's official API and stores them. Reply settings live elsewhere and are not touched. */
export async function syncAccount(a: StoredAccount, after?: string): Promise<SyncResult> {
  const base = { accountId: a.id, name: a.name, found: 0, next: null };
  const token = await getToken(a);
  if (!token) return { ...base, error: "reconnect" };
  let page;
  try { page = await listPosts(a, token, after); } catch (e) {
    log.warn("posts_sync_failed", { account: a.id, cls: e instanceof GraphError ? e.cls : "unknown", code: e instanceof GraphError ? e.code : null });
    return { ...base, error: e instanceof GraphError && e.cls === "auth" ? "reconnect" : "platform" };
  }
  const posts = page.posts.filter((p) => /^[A-Za-z0-9_-]{1,200}$/.test(p.postId));
  const now = new Date(), { retentionDays } = await getSettings(a.tenantId), b = db().batch();
  if (posts.length) {
    const cur = await db().getAll(...posts.map((p) => col("posts").doc(postDocId(a.id, p.postId))));
    posts.forEach((p, i) => {
      const old = cur[i]!.exists ? plain<PostDoc>(cur[i]!.data()) : null, mine = old?.tenantId === a.tenantId ? old : null;
      const byPerson = mine?.linkedBy === "person", listingId = byPerson ? mine.listingId : listingIdIn(p.text);
      const keep = new Date(Math.max(+now + retentionDays * 864e5, mine?.expireAt ? +mine.expireAt : 0));
      b.set(cur[i]!.ref, { tenantId: a.tenantId, accountId: a.id, ...p, text: p.text.slice(0, 3000), listingId, linkedBy: byPerson ? "person" : listingId ? "text" : null, fetchedAt: now, updatedAt: now, createdAt: mine?.createdAt ?? now, status: "active", expireAt: keep });
    });
  }
  if (!after) b.update(col("accounts").doc(a.id), { postsSyncedAt: now });
  await b.commit();
  return { ...base, found: posts.length, next: page.next, error: null };
}
