import "server-only";
import type { Account, PostKind } from "@/types";
import { graph } from "./graph";
import { hostOf } from "./replies";

export interface FoundPost { postId: string; text: string; permalink: string | null; image: string | null; kind: PostKind; publishedAt: Date | null; commentsCount: number | null }
type Paged<T> = { data?: T[]; paging?: { cursors?: { after?: string }; next?: string } };
type FbPost = { id: string; message?: string; created_time?: string; permalink_url?: string; full_picture?: string; status_type?: string; attachments?: { data?: { media_type?: string }[] }; comments?: { summary?: { total_count?: number } } };
type IgMedia = { id: string; caption?: string; media_type?: string; media_product_type?: string; media_url?: string; thumbnail_url?: string; permalink?: string; timestamp?: string; comments_count?: number };

const PAGE = "25";
const date = (s?: string) => { const d = s ? new Date(s) : null; return d && !Number.isNaN(+d) ? d : null; };

export function facebookKind(p: FbPost): PostKind {
  const m = p.attachments?.data?.[0]?.media_type;
  if (m === "album" || m === "photo" || m === "video" || m === "link") return m;
  if (p.permalink_url?.includes("/reel/")) return "reel";
  if (p.status_type === "added_video") return "video";
  return p.full_picture ? "photo" : "text";
}
export const instagramKind = (m: IgMedia): PostKind => (m.media_product_type === "REELS" ? "reel" : m.media_type === "CAROUSEL_ALBUM" ? "album" : m.media_type === "VIDEO" ? "video" : "photo");

/**
 * One page of the account's own published posts, newest first. `next` is for the following request only: cursors go stale.
 * https://developers.facebook.com/docs/graph-api/reference/page/published_posts/
 * https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
 */
export async function listPosts(a: Pick<Account, "platform" | "connection" | "externalId">, token: string, after?: string): Promise<{ posts: FoundPost[]; next: string | null }> {
  const page = { limit: PAGE, ...(after ? { after } : {}) };
  const nextOf = (r: Paged<unknown>) => (r.paging?.next && r.paging.cursors?.after) || null;
  if (a.platform === "facebook") {
    const r = await graph<Paged<FbPost>>({ host: hostOf(a), path: `${a.externalId}/published_posts`, token, timeoutMs: 20000,
      params: { ...page, fields: "id,message,created_time,permalink_url,full_picture,status_type,attachments{media_type},comments.limit(0).summary(true)" } });
    return { next: nextOf(r), posts: (r.data ?? []).map((p) => ({ postId: p.id, text: p.message ?? "", permalink: p.permalink_url ?? null, image: p.full_picture ?? null, kind: facebookKind(p), publishedAt: date(p.created_time), commentsCount: p.comments?.summary?.total_count ?? null })) };
  }
  const r = await graph<Paged<IgMedia>>({ host: hostOf(a), path: `${a.externalId}/media`, token, timeoutMs: 20000,
    params: { ...page, fields: "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,comments_count" } });
  // For a video, media_url is the film itself; only thumbnail_url is a picture.
  return { next: nextOf(r), posts: (r.data ?? []).map((m) => ({ postId: m.id, text: m.caption ?? "", permalink: m.permalink ?? null, image: m.thumbnail_url ?? (m.media_type === "VIDEO" ? null : m.media_url ?? null), kind: instagramKind(m), publishedAt: date(m.timestamp), commentsCount: m.comments_count ?? null })) };
}
