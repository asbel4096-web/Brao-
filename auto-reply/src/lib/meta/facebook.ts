import "server-only";
import { env } from "@/lib/env";
import { graph } from "./graph";

/** Only what comment replies need. Dependencies: https://developers.facebook.com/docs/permissions */
export const FACEBOOK_SCOPES = ["pages_show_list", "pages_read_engagement", "pages_read_user_content", "pages_manage_engagement", "pages_manage_metadata"];
export const INSTAGRAM_VIA_FACEBOOK_SCOPES = ["instagram_basic", "instagram_manage_comments"];

export function facebookDialogUrl(state: string, withInstagram: boolean): string {
  const u = new URL(`https://www.facebook.com/${env.graphVersion()}/dialog/oauth`);
  u.search = new URLSearchParams({
    client_id: env.facebookApp().id, redirect_uri: env.oauthRedirect(), state, response_type: "code",
    scope: [...FACEBOOK_SCOPES, ...(withInstagram ? INSTAGRAM_VIA_FACEBOOK_SCOPES : []), ...env.messagingScopes()].join(","),
  }).toString();
  return u.toString();
}

export interface FacebookPage {
  id: string; name: string; access_token: string; tasks?: string[];
  instagram_business_account?: { id: string; username?: string };
}

export async function facebookPagesFromCode(code: string, withInstagram: boolean): Promise<{ userId: string; pages: FacebookPage[]; canMessage: (p: FacebookPage) => boolean }> {
  const { id, secret } = env.facebookApp();
  const host = "graph.facebook.com" as const;
  const short = await graph<{ access_token: string }>({
    host, path: "oauth/access_token",
    params: { client_id: id, client_secret: secret, redirect_uri: env.oauthRedirect(), code },
  });
  const long = await graph<{ access_token: string }>({
    host, path: "oauth/access_token",
    params: { grant_type: "fb_exchange_token", client_id: id, client_secret: secret, fb_exchange_token: short.access_token },
  });
  const me = await graph<{ id: string }>({ host, path: "me", token: long.access_token, params: { fields: "id" } });
  const fields = `id,name,access_token,tasks${withInstagram ? ",instagram_business_account{id,username}" : ""}`;
  const pages: FacebookPage[] = [];
  let after = "";
  for (let i = 0; i < 10; i++) {
    const r = await graph<{ data: FacebookPage[]; paging?: { cursors?: { after?: string }; next?: string } }>({
      host, path: "me/accounts", token: long.access_token, params: { fields, limit: "100", ...(after ? { after } : {}) },
    });
    pages.push(...r.data);
    after = r.paging?.next ? (r.paging.cursors?.after ?? "") : "";
    if (!after) break;
  }
  // The person may have refused one permission and granted the rest.
  const granted = env.messagingScopes().includes("pages_messaging")
    && (await graph<{ data: { permission: string; status: string }[] }>({ host, path: "me/permissions", token: long.access_token })).data.some((x) => x.permission === "pages_messaging" && x.status === "granted");
  const canMessage = (p: FacebookPage) => granted && (!p.tasks || p.tasks.includes("MESSAGING") || p.tasks.includes("MANAGE"));
  // Replying needs the MODERATE task on the Page.
  return { userId: me.id, canMessage, pages: pages.filter((p) => p.access_token && (!p.tasks || p.tasks.includes("MODERATE") || p.tasks.includes("MANAGE"))) };
}

export const subscribePage = (pageId: string, token: string) =>
  graph<{ success: boolean | string }>({ host: "graph.facebook.com", method: "POST", path: `${pageId}/subscribed_apps`, token, params: { subscribed_fields: "feed" } });
export const unsubscribePage = (pageId: string, token: string) =>
  graph<unknown>({ host: "graph.facebook.com", method: "DELETE", path: `${pageId}/subscribed_apps`, token });
