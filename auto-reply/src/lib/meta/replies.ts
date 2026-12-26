import "server-only";
import type { Account } from "@/types";
import { graph, type GraphHost } from "./graph";

export const hostOf = (a: Pick<Account, "connection">): GraphHost => (a.connection === "instagram_login" ? "graph.instagram.com" : "graph.facebook.com");

/** Publishes a public reply and returns its id. */
export async function publishReply(a: Pick<Account, "platform" | "connection">, commentId: string, message: string, token: string): Promise<string> {
  const edge = a.platform === "facebook" ? "comments" : "replies";
  const r = await graph<{ id: string }>({ host: hostOf(a), method: "POST", path: `${commentId}/${edge}`, token, params: { message } });
  return r.id;
}

/**
 * Sends one message to the commenter's inbox. Meta allows one for each comment, within seven days.
 * https://developers.facebook.com/docs/messenger-platform/discovery/private-replies (read 2026-12-26)
 */
export async function sendPrivateReply(a: Pick<Account, "connection" | "externalId" | "linkedPageId">, commentId: string, text: string, token: string): Promise<void> {
  // An Instagram account connected through Facebook writes through its Page.
  const sender = a.connection === "instagram_login" ? a.externalId : (a.linkedPageId ?? a.externalId);
  await graph<{ message_id?: string }>({ host: hostOf(a), method: "POST", path: `${sender}/messages`, token, params: { recipient: JSON.stringify({ comment_id: commentId }), message: JSON.stringify({ text }) } });
}

/** The commenter's public name, read at the moment of replying and not kept. Null when the platform does not give it. */
export async function fetchCommenterName(a: Pick<Account, "platform" | "connection">, commentId: string, token: string): Promise<string | null> {
  try {
    if (a.platform === "facebook") {
      const r = await graph<{ from?: { name?: string } }>({ host: hostOf(a), path: commentId, token, params: { fields: "from" }, timeoutMs: 5000 });
      const name = r.from?.name?.trim() ?? "";
      // A name is a stranger's text inside our reply: letters only, so it cannot carry a link or a number.
      return /^[\p{L}\p{M}][\p{L}\p{M} '’-]{0,59}$/u.test(name) ? name : null;
    }
    const r = await graph<{ username?: string }>({ host: hostOf(a), path: commentId, token, params: { fields: "username" }, timeoutMs: 5000 });
    return r.username && /^[A-Za-z0-9._]{1,30}$/.test(r.username) ? `@${r.username}` : null;
  } catch { return null; }
}

/** Text and link of the post a comment is on. */
export async function fetchPost(a: Pick<Account, "platform" | "connection" | "externalId">, postId: string, token: string): Promise<{ text: string; permalink: string | null; ours: boolean }> {
  if (a.platform === "facebook") {
    const r = await graph<{ message?: string; permalink_url?: string; from?: { id?: string } }>({ host: hostOf(a), path: postId, token, params: { fields: "message,permalink_url,from" } });
    return { text: r.message ?? "", permalink: r.permalink_url ?? null, ours: r.from?.id === a.externalId };
  }
  const r = await graph<{ caption?: string; permalink?: string }>({ host: hostOf(a), path: postId, token, params: { fields: "caption,permalink" } });
  return { text: r.caption ?? "", permalink: r.permalink ?? null, ours: true };
}
