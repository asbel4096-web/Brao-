import "server-only";
import { env } from "@/lib/env";
import { graph, request } from "./graph";

export const INSTAGRAM_SCOPES = ["instagram_business_basic", "instagram_business_manage_comments"];

export function instagramAuthorizeUrl(state: string): string {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.search = new URLSearchParams({
    client_id: env.instagramApp().id, redirect_uri: env.oauthRedirect(), response_type: "code",
    scope: INSTAGRAM_SCOPES.join(","), state,
  }).toString();
  return u.toString();
}

export interface InstagramProfile { userId: string; webhookId: string; username: string; accountType: string; token: string; expiresAt: Date }

export async function instagramAccountFromCode(code: string): Promise<InstagramProfile> {
  const { id, secret } = env.instagramApp();
  type Short = { access_token: string; user_id: string | number };
  const r = await request<Short | { data: Short[] }>("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: "authorization_code", redirect_uri: env.oauthRedirect(), code }),
  });
  const short = "data" in r ? r.data[0] : r;
  if (!short?.access_token) throw new Error("Instagram returned no token");
  const long = await graph<{ access_token: string; expires_in: number }>({
    host: "graph.instagram.com", path: "/access_token", params: { grant_type: "ig_exchange_token", client_secret: secret, access_token: short.access_token },
  });
  // `user_id` is the id that webhooks carry; `id` is app-scoped and arrives in deletion requests.
  const me = await graph<{ id: string; user_id: string | number; username: string; account_type?: string }>({
    host: "graph.instagram.com", path: "me", token: long.access_token, params: { fields: "id,user_id,username,account_type" },
  });
  return {
    userId: String(me.id), webhookId: String(me.user_id), username: me.username, accountType: me.account_type ?? "",
    token: long.access_token, expiresAt: new Date(Date.now() + long.expires_in * 1000),
  };
}

export async function refreshInstagramToken(token: string): Promise<{ token: string; expiresAt: Date }> {
  const r = await graph<{ access_token: string; expires_in: number }>({
    host: "graph.instagram.com", path: "/refresh_access_token", params: { grant_type: "ig_refresh_token", access_token: token },
  });
  return { token: r.access_token, expiresAt: new Date(Date.now() + r.expires_in * 1000) };
}

export const subscribeInstagram = (accountId: string, token: string) =>
  graph<{ success: boolean }>({ host: "graph.instagram.com", method: "POST", path: `${accountId}/subscribed_apps`, token, params: { subscribed_fields: "comments" } });
export const unsubscribeInstagram = (accountId: string, token: string) =>
  graph<unknown>({ host: "graph.instagram.com", method: "DELETE", path: `${accountId}/subscribed_apps`, token });
