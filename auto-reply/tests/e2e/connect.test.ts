import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import * as start from "@/app/api/meta/oauth/start/route";
import * as callback from "@/app/api/meta/oauth/callback/route";
import * as deletion from "@/app/api/meta/data-deletion/route";
import * as deauthorize from "@/app/api/meta/deauthorize/route";
import * as accounts from "@/app/api/t/[tenantId]/accounts/route";
import * as accountOne from "@/app/api/t/[tenantId]/accounts/[id]/route";
import * as commentOne from "@/app/api/t/[tenantId]/comments/[id]/route";
import * as rules from "@/app/api/t/[tenantId]/rules/route";
import * as logs from "@/app/api/t/[tenantId]/logs/route";
import * as data from "@/app/api/t/[tenantId]/data/route";
import { aiSays, BASE, call, col, comment, deliver, fakeInternet, fbEvent, igEvent, member, reset, runBackground, signIn, tenant } from "../helpers/kit";

const P = { tenantId: "ten1" };
const meta = (url: string) => {
  const u = new URL(url);
  if (u.pathname.endsWith("/oauth/access_token") && u.host === "graph.facebook.com") return Response.json({ access_token: u.searchParams.has("code") ? "short" : "long", token_type: "bearer" });
  if (u.pathname.endsWith("/me/accounts")) return Response.json({ data: [{ id: "P1", name: "براتشو كار", access_token: "PAGE1", tasks: ["MODERATE"], instagram_business_account: { id: "I1", username: "bratsho" } }, { id: "P2", name: "No role", access_token: "PAGE2", tasks: ["ANALYZE"] }] });
  if (u.host === "api.instagram.com") return Response.json({ data: [{ access_token: "igshort", user_id: "77" }] });
  if (u.host === "graph.instagram.com" && u.pathname === "/access_token") return Response.json({ access_token: "iglong", expires_in: 5183944 });
  if (u.host === "graph.instagram.com" && u.pathname.endsWith("/me")) return Response.json({ id: "77", user_id: "I9", username: "shop", account_type: "Business" });
  if (u.pathname.endsWith("/me")) return Response.json({ id: "metaU" });
  return null;
};
async function connect(provider: string, tamper: { state?: string; cookie?: string } = {}) {
  const s = await start.GET(new NextRequest(`${BASE}/api/meta/oauth/start?tenant=ten1&provider=${provider}`));
  const go = new URL(s.headers.get("location")!), cookie = s.cookies.get("ar_oauth")!.value;
  const r = await callback.GET(new NextRequest(`${BASE}/api/meta/oauth/callback?code=CODE&state=${tamper.state ?? go.searchParams.get("state")}`, { headers: { cookie: `ar_oauth=${tamper.cookie ?? cookie}` } }));
  return { go, result: new URL(r.headers.get("location")!).searchParams.get("connect") };
}

beforeEach(async () => { await reset(); process.env.PUBLISHING_ENABLED = "true"; await tenant("ten1"); await member("ten1", "own", "tenant_owner"); await signIn("own"); });

describe("the whole journey", () => {
  it("connect Page and Instagram → event → rule → AI → approval → publish → log", async () => {
    const net = fakeInternet({ other: meta, ai: aiSays({}), post: "" });
    const c = await connect("facebook_instagram"); expect(c.result).toBe("found"); expect(c.go.host).toBe("www.facebook.com"); expect(c.go.searchParams.get("scope")).toContain("pages_manage_engagement"); expect(c.go.searchParams.get("scope")).toContain("instagram_manage_comments");
    const found = (await call(accounts.GET, "GET", P)).data.accounts; expect(found.map((a: { id: string }) => a.id).sort()).toEqual(["facebook_P1", "instagram_I1"]); expect(found.every((a: { status: string; mode: string }) => a.status === "pending_selection" && a.mode === "manual")).toBe(true);
    await deliver(fbEvent("P1", "early", "بكم")); expect(await comment("facebook_early")).toBeUndefined(); // not selected yet
    for (const id of ["facebook_P1", "instagram_I1"]) { expect((await call(accountOne.PATCH, "PATCH", { ...P, id }, { activate: true })).data.subscribed).toBe(true); await call(accountOne.PATCH, "PATCH", { ...P, id }, { mode: "hybrid" }); }
    expect(net.calls.some((x) => x.url.includes("/P1/subscribed_apps") && x.body.includes("feed"))).toBe(true);

    await call(rules.POST, "POST", P, { name: "ضمان", enabled: true, priority: 50, match: "partial", keywords: ["ضمان"], intent: "vehicle_details", action: "reply", reply: "نعم، اتصل على {phone}", accountIds: [], postIds: [] });
    await deliver(fbEvent("P1", "c1", "فيها ضمان؟")); expect(await comment("facebook_c1")).toMatchObject({ processingStatus: "published", decisionSource: "rule", publishedReply: "نعم، اتصل على 0912345678" });
    await deliver(igEvent("I1", "c2", "هل تنفع للعائلة")); expect(await comment("instagram_c2")).toMatchObject({ processingStatus: "published", decisionSource: "ai" });
    await deliver(fbEvent("P1", "c3", "انا نبيها")); expect((await comment("facebook_c3"))?.processingStatus).toBe("awaiting_review");
    expect((await call(commentOne.POST, "POST", { ...P, id: "facebook_c3" }, { action: "approve", reply: "أهلاً بك، اتصل بنا" })).status).toBe(200); await runBackground(); expect((await comment("facebook_c3"))?.processingStatus).toBe("published");
    expect(net.replies().map((x) => new URL(x.url).pathname)).toEqual(["/v27.0/c1/comments", "/v27.0/c2/replies", "/v27.0/c3/comments"]);
    expect((await call(logs.GET, "GET", P)).data.logs.map((l: { action: string }) => l.action)).toEqual(expect.arrayContaining(["account.found", "account.activated", "rule.created", "comment.approve"]));

    await call(accountOne.DELETE, "DELETE", { ...P, id: "facebook_P1" }); expect((await col("tokens").doc("facebook_P1").get()).exists).toBe(false); await deliver(fbEvent("P1", "c4", "بكم")); expect(await comment("facebook_c4")).toBeUndefined();
  });

  it("Instagram Login stores the id that webhooks use", async () => {
    fakeInternet({ other: meta }); const c = await connect("instagram"); expect(c.result).toBe("found"); expect(c.go.host).toBe("www.instagram.com"); expect(c.go.searchParams.get("scope")).toBe("instagram_business_basic,instagram_business_manage_comments");
    const t = (await col("tokens").doc("instagram_I9").get()).data()!; expect(t.metaUserId).toBe("77"); expect(+t.expiresAt.toDate()).toBeGreaterThan(Date.now() + 50 * 864e5);
  });

  it("OAuth is refused with another browser's cookie or a changed state", async () => {
    const net = fakeInternet({ other: meta }); expect((await connect("facebook", { cookie: "x" })).result).toBe("expired"); expect((await connect("facebook", { state: "a.b" })).result).toBe("expired"); expect(net.calls).toHaveLength(0);
  });

  it("the plan's account limit is enforced", async () => {
    await col("subscriptions").doc("ten1").update({ planId: "starter" }); fakeInternet({ other: meta }); await connect("facebook_instagram");
    expect((await call(accountOne.PATCH, "PATCH", { ...P, id: "facebook_P1" }, { activate: true })).status).toBe(200); expect((await call(accountOne.PATCH, "PATCH", { ...P, id: "instagram_I1" }, { activate: true })).data.error).toBe("account_limit");
  });
});

describe("deletion", () => {
  const signed = (user: string, secret = "test-fb-secret") => { const b = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: user })).toString("base64url"); const f = new FormData(); f.set("signed_request", `${createHmac("sha256", secret).update(b).digest("base64url")}.${b}`); return new NextRequest(`${BASE}/x`, { method: "POST", body: f }); };
  beforeEach(async () => { fakeInternet({ other: meta }); await connect("facebook"); await call(accountOne.PATCH, "PATCH", { ...P, id: "facebook_P1" }, { activate: true }); await deliver(fbEvent("P1", "c1", "كلام")); });
  it("Meta's deletion request removes the account, its token and its comments", async () => {
    expect((await deletion.POST(signed("metaU", "wrong"))).status).toBe(400); expect(await comment("facebook_c1")).toBeDefined();
    const r = (await (await deletion.POST(signed("metaU"))).json()) as { url: string; confirmation_code: string }; expect(r.confirmation_code).toMatch(/^[A-Za-z0-9]+$/); expect(r.url).toContain(r.confirmation_code);
    expect(await comment("facebook_c1")).toBeUndefined(); for (const c of ["accounts", "tokens"] as const) expect((await col(c).doc("facebook_P1").get()).exists).toBe(false); expect((await col("queue").doc("facebook_c1").get()).exists).toBe(false);
  });
  it("a deletion request still finds the data after the encryption key changes", async () => {
    await call(accountOne.DELETE, "DELETE", { ...P, id: "facebook_P1" }); const old = process.env.TOKEN_ENCRYPTION_KEY!;
    try {
      process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS = old; process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
      expect((await deletion.POST(signed("metaU"))).status).toBe(200); expect(await comment("facebook_c1")).toBeUndefined();
    } finally { process.env.TOKEN_ENCRYPTION_KEY = old; delete process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS; }
  });
  it("Meta's deletion request also finds data of an account disconnected earlier", async () => {
    await call(accountOne.DELETE, "DELETE", { ...P, id: "facebook_P1" }); expect(await comment("facebook_c1")).toBeDefined();
    expect((await deletion.POST(signed("metaU"))).status).toBe(200); expect(await comment("facebook_c1")).toBeUndefined();
  });
  it("removing the app at Meta removes the token", async () => { expect((await deauthorize.POST(signed("metaU"))).status).toBe(200); expect((await col("tokens").doc("facebook_P1").get()).exists).toBe(false); });
  it("the owner can delete everything", async () => { await col("postSettings").doc("facebook_P1__P1_post").set({ tenantId: "ten1", accountId: "facebook_P1", postId: "P1_post", enabled: true }); expect((await call(data.DELETE, "DELETE", P, { confirm: "Tenant ten1" })).status).toBe(200); for (const c of ["comments", "accounts", "tokens", "queue", "posts", "postSettings", "rules"] as const) expect((await col(c).where("tenantId", "==", "ten1").get()).size).toBe(0); });
});
