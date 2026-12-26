import "server-only";
import type { Account } from "@/types";
import { graph } from "./graph";
import { hostOf } from "./replies";
import type { CommentEvent } from "./webhook";

type IgComment = { id?: string; text?: string; timestamp?: string; username?: string; from?: { id?: string; username?: string }; replies?: { data?: { username?: string }[] } };
type Media = { id: string; comments_count?: number; comments?: { data?: IgComment[] } };

/**
 * The newest top-level comments on the newest 25 posts, in one request. Those the account already answered are left out.
 * https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-media/comments
 */
export async function listRecentComments(a: Pick<Account, "connection" | "externalId" | "username">, token: string): Promise<{ comments: CommentEvent[]; posts: number; counted: number }> {
  const r = await graph<{ data?: Media[] }>({
    host: hostOf(a), path: `${a.externalId}/media`, token, timeoutMs: 20000,
    params: { limit: "25", fields: "id,comments_count,comments.limit(30){id,text,timestamp,username,from,replies.limit(10){username}}" },
  });
  const media = r.data ?? [];
  const comments = media.flatMap((m) => (m.comments?.data ?? []).flatMap((c): CommentEvent[] => {
    const at = new Date(c.timestamp ?? "");
    if (!c.id || !/^[A-Za-z0-9_-]{1,120}$/.test(c.id) || Number.isNaN(+at)) return [];
    if (a.username && c.replies?.data?.some((r) => r.username?.toLowerCase() === a.username!.toLowerCase())) return [];
    const username = c.from?.username ?? c.username ?? null;
    return [{
      platform: "instagram", accountExternalId: a.externalId, kind: "add", commentId: c.id, postId: m.id, mediaId: m.id, parentId: null, nested: false,
      // The id is sometimes left out. The name then tells people apart; only a keyed hash of it is stored.
      text: (c.text ?? "").slice(0, 8000), authorId: c.from?.id ?? (username ? `@${username.toLowerCase()}` : null), authorUsername: username, receivedAt: at,
    }];
  }));
  return { comments, posts: media.length, counted: media.reduce((n, m) => n + (m.comments_count ?? 0), 0) };
}
