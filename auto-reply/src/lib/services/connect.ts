import "server-only";
import { facebookPagesFromCode } from "@/lib/meta/facebook";
import { instagramAccountFromCode } from "@/lib/meta/instagram";
import type { Provider } from "@/lib/meta/oauth";
import { atLeast, roleIn, type Actor } from "@/lib/security/session";
import { saveFound, type FoundAccount } from "./accounts";
import { audit } from "./log";

export type ConnectResult = "found" | "taken" | "none_found" | "forbidden";

/** The last step of connecting, the same for the website and the phone app. The caller has already checked the state. */
export async function finishConnect(actor: Actor, s: { tenantId: string; provider: Provider }, code: string): Promise<ConnectResult> {
  // The role may have changed while the person was on Meta's page.
  const role = await roleIn(actor, s.tenantId);
  if (!role || !atLeast(role, "tenant_admin")) return "forbidden";
  const found: FoundAccount[] = [];
  if (s.provider === "instagram") {
    const a = await instagramAccountFromCode(code);
    found.push({ platform: "instagram", externalId: a.webhookId, name: a.username, username: a.username, connection: "instagram_login", linkedPageId: null, token: a.token, metaUserId: a.userId, expiresAt: a.expiresAt });
  } else {
    const { userId, pages, canMessage } = await facebookPagesFromCode(code, s.provider === "facebook_instagram");
    for (const p of pages) {
      const base = { connection: "facebook_login" as const, token: p.access_token, metaUserId: userId, expiresAt: null, canMessage: canMessage(p) };
      found.push({ ...base, platform: "facebook", externalId: p.id, name: p.name, username: null, linkedPageId: null });
      const ig = p.instagram_business_account;
      if (ig) found.push({ ...base, platform: "instagram", externalId: ig.id, name: ig.username ?? p.name, username: ig.username ?? null, linkedPageId: p.id });
    }
  }
  if (!found.length) return "none_found";
  const r = await saveFound(s.tenantId, found);
  await audit(s.tenantId, actor.uid, "account.found", s.provider, { ...r });
  return r.saved ? "found" : "taken";
}
