import "server-only";
import type { Account } from "@/types";
import { graph, type GraphHost } from "./graph";

const hostOf = (a: Pick<Account, "connection">): GraphHost => (a.connection === "instagram_login" ? "graph.instagram.com" : "graph.facebook.com");

/** Publishes a public reply and returns its id. */
export async function publishReply(a: Pick<Account, "platform" | "connection">, commentId: string, message: string, token: string): Promise<string> {
  const edge = a.platform === "facebook" ? "comments" : "replies";
  const r = await graph<{ id: string }>({ host: hostOf(a), method: "POST", path: `${commentId}/${edge}`, token, params: { message } });
  return r.id;
}

/** Text and link of the post a comment is on. */
export async function fetchPost(a: Pick<Account, "platform" | "connection">, postId: string, token: string): Promise<{ text: string; permalink: string | null }> {
  if (a.platform === "facebook") {
    const r = await graph<{ message?: string; permalink_url?: string }>({ host: hostOf(a), path: postId, token, params: { fields: "message,permalink_url" } });
    return { text: r.message ?? "", permalink: r.permalink_url ?? null };
  }
  const r = await graph<{ caption?: string; permalink?: string }>({ host: hostOf(a), path: postId, token, params: { fields: "caption,permalink" } });
  return { text: r.caption ?? "", permalink: r.permalink ?? null };
}
