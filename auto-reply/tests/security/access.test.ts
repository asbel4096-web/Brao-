import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { account, call, col, COL, comment, db, deliver, fakeInternet, fbEvent, jar, member, realFetch, req, reset, signIn, tenant, BASE } from "../helpers/kit";
import { adminAuth } from "@/lib/firebase/admin";
import * as overview from "@/app/api/t/[tenantId]/overview/route";
import * as analytics from "@/app/api/t/[tenantId]/analytics/route";
import * as usage from "@/app/api/t/[tenantId]/usage/route";
import * as accounts from "@/app/api/t/[tenantId]/accounts/route";
import * as accountOne from "@/app/api/t/[tenantId]/accounts/[id]/route";
import * as comments from "@/app/api/t/[tenantId]/comments/route";
import * as commentOne from "@/app/api/t/[tenantId]/comments/[id]/route";
import * as rules from "@/app/api/t/[tenantId]/rules/route";
import * as ruleOne from "@/app/api/t/[tenantId]/rules/[id]/route";
import * as settings from "@/app/api/t/[tenantId]/settings/route";
import * as members from "@/app/api/t/[tenantId]/members/route";
import * as memberOne from "@/app/api/t/[tenantId]/members/[id]/route";
import * as logs from "@/app/api/t/[tenantId]/logs/route";
import * as data from "@/app/api/t/[tenantId]/data/route";
import * as preview from "@/app/api/t/[tenantId]/preview/route";
import * as posts from "@/app/api/t/[tenantId]/posts/route";
import * as postOne from "@/app/api/t/[tenantId]/posts/[id]/route";
import * as postImage from "@/app/api/t/[tenantId]/posts/[id]/image/route";
import * as postSync from "@/app/api/t/[tenantId]/posts/sync/route";
import * as postCopy from "@/app/api/t/[tenantId]/posts/copy/route";
import * as postLog from "@/app/api/t/[tenantId]/posts/log/route";
import * as tenants from "@/app/api/admin/tenants/route";
import * as tenantOne from "@/app/api/admin/tenants/[id]/route";
import * as plans from "@/app/api/admin/plans/route";
import * as stop from "@/app/api/admin/stop/route";
import * as webhooks from "@/app/api/admin/webhooks/route";
import * as adminOverview from "@/app/api/admin/overview/route";
import * as adminLogs from "@/app/api/admin/logs/route";
import * as adminRun from "@/app/api/admin/run/route";
import * as session from "@/app/api/auth/session/route";
import * as me from "@/app/api/me/route";
import * as start from "@/app/api/meta/oauth/start/route";

const RULE = { name: "x", enabled: true, priority: 5, match: "partial", keywords: ["بكم"], intent: "price_inquiry", action: "reply", reply: "رد", accountIds: [] as string[], postIds: [] };
const every: [string, unknown, string, Record<string, string>?, unknown?][] = [
  ["overview", overview.GET, "GET"], ["analytics", analytics.GET, "GET"], ["usage", usage.GET, "GET"], ["accounts", accounts.GET, "GET"], ["account PATCH", accountOne.PATCH, "PATCH", { id: "facebook_PA" }, { mode: "automatic" }], ["account DELETE", accountOne.DELETE, "DELETE", { id: "facebook_PA" }],
  ["comments", comments.GET, "GET"], ["comment", commentOne.GET, "GET", { id: "facebook_PA_1" }], ["comment POST", commentOne.POST, "POST", { id: "facebook_PA_1" }, { action: "approve" }], ["rules", rules.GET, "GET"], ["rules POST", rules.POST, "POST", {}, RULE], ["rule PUT", ruleOne.PUT, "PUT", { id: "ruleA" }, RULE], ["rule DELETE", ruleOne.DELETE, "DELETE", { id: "ruleA" }],
  ["settings", settings.GET, "GET"], ["settings PATCH", settings.PATCH, "PATCH", {}, { emergencyStop: true }], ["members", members.GET, "GET"], ["members POST", members.POST, "POST", {}, { email: "x@example.com", role: "viewer" }], ["member DELETE", memberOne.DELETE, "DELETE", { id: "tena_ownera" }], ["member PATCH", memberOne.PATCH, "PATCH", { id: "tena_ownera" }, { role: "viewer" }],
  ["logs", logs.GET, "GET"], ["data DELETE", data.DELETE, "DELETE", {}, { confirm: "Tenant tena" }], ["preview", preview.POST, "POST", {}, { text: "بكم" }],
  ["posts", posts.GET, "GET"], ["posts PATCH", posts.PATCH, "PATCH", {}, { ids: ["facebook_PA__PA_post"], settings: { enabled: true } }], ["post", postOne.GET, "GET", { id: "facebook_PA__PA_post" }], ["post image", postImage.GET, "GET", { id: "facebook_PA__PA_post" }], ["posts sync", postSync.POST, "POST", {}, {}], ["posts copy", postCopy.POST, "POST", {}, { from: "facebook_PA__PA_post", to: ["facebook_PA__PA_2"] }], ["posts log", postLog.GET, "GET"],
];

beforeEach(async () => {
  await reset(); await tenant("tena"); await tenant("tenb"); await account("tena", "PA", { mode: "manual" }); await account("tenb", "PB", { mode: "manual" });
  await member("tena", "ownera", "tenant_owner"); await member("tenb", "ownerb", "tenant_owner"); await col("rules").doc("ruleA").set({ ...RULE, tenantId: "tena" });
  fakeInternet({ post: "https://www.bratshocar.com/listings/listing001" }); await deliver(fbEvent("PA", "PA_1", "بكم سر الشركة")); await deliver(fbEvent("PB", "PB_1", "بكم"));
});

describe("tenant isolation", () => {
  it("another tenant's owner gets 404 from every address, and nothing changes", async () => {
    await signIn("ownerb"); const before = JSON.stringify([await comment("facebook_PA_1"), (await col("accounts").doc("facebook_PA").get()).data(), (await col("rules").doc("ruleA").get()).data()]);
    for (const [name, h, m, p, b] of every) expect([name, (await call(h, m, { tenantId: "tena", ...p }, b)).status]).toEqual([name, 404]);
    expect(JSON.stringify([await comment("facebook_PA_1"), (await col("accounts").doc("facebook_PA").get()).data(), (await col("rules").doc("ruleA").get()).data()])).toBe(before);
  });
  it("own tenant in the address with another tenant's object id also gives 404", async () => {
    await signIn("ownerb"); for (const [name, h, m, p, b] of every.filter((e) => e[3]?.id)) expect([name, (await call(h, m, { tenantId: "tenb", ...p }, b)).status]).toEqual([name, 404]);
    expect((await call(rules.POST, "POST", { tenantId: "tenb" }, { ...RULE, accountIds: ["facebook_PA"] })).status).toBe(400);
    expect((await call(posts.PATCH, "PATCH", { tenantId: "tenb" }, { ids: ["facebook_PB__PB_post", "facebook_PA__PA_post"], settings: { enabled: true } })).status).toBe(404); expect((await call(postCopy.POST, "POST", { tenantId: "tenb" }, { from: "facebook_PA__PA_post", to: ["facebook_PB__PB_post"] })).status).toBe(404); expect((await call(preview.POST, "POST", { tenantId: "tenb" }, { text: "بكم", post: "facebook_PA__PA_post" })).status).toBe(404); expect((await col("postSettings").get()).size).toBe(0); expect((await call(preview.POST, "POST", { tenantId: "tenb" }, { text: "بكم", accountId: "facebook_PA" })).status).toBe(404);
  });
  it("lists contain only own data", async () => {
    await signIn("ownerb"); const r = await call(comments.GET, "GET", { tenantId: "tenb" }, undefined, "/api/x?accountId=facebook_PA"); expect(r.data.comments).toEqual([]);
    const all = await call(comments.GET, "GET", { tenantId: "tenb" }); expect(all.data.comments.map((c: { id: string }) => c.id)).toEqual(["facebook_PB_1"]);
    expect((await call(me.GET, "GET")).data.tenants.map((t: { id: string }) => t.id)).toEqual(["tenb"]);
  });
  it("a Page that one tenant uses cannot be taken by another", async () => {
    const { saveFound } = await import("@/lib/services/accounts");
    expect(await saveFound("tenb", [{ platform: "facebook", externalId: "PA", name: "x", username: null, connection: "facebook_login", linkedPageId: null, token: "T", metaUserId: "m", expiresAt: null }])).toEqual({ saved: 0, taken: 1 });
    expect((await col("accounts").doc("facebook_PA").get()).data()?.tenantId).toBe("tena");
  });
});

describe("roles", () => {
  it("nobody gets in without signing in", async () => { jar.clear(); for (const [name, h, m, p, b] of every) expect([name, (await call(h, m, { tenantId: "tena", ...p }, b)).status]).toEqual([name, 401]); });
  it("a viewer reads and changes nothing; a moderator handles comments and can stop but not resume", async () => {
    await member("tena", "view", "viewer"); await signIn("view"); const p = { tenantId: "tena" };
    expect((await call(overview.GET, "GET", p)).status).toBe(200); for (const [name, h, m, x, b] of every.filter((e) => e[2] !== "GET")) expect([name, (await call(h, m, { ...p, ...x }, b)).status]).toEqual([name, 403]);
    await member("tena", "mod", "moderator"); await signIn("mod"); expect((await call(settings.PATCH, "PATCH", p, { emergencyStop: true })).status).toBe(200); expect((await call(settings.PATCH, "PATCH", p, { emergencyStop: false })).status).toBe(403); expect((await call(settings.PATCH, "PATCH", p, { emergencyStop: true, retentionDays: 7 })).status).toBe(403); expect((await call(members.GET, "GET", p)).status).toBe(403);
  });
  it("an administrator cannot make or remove owners, and the last owner stays", async () => {
    await member("tena", "adm", "tenant_admin"); await signIn("adm"); const p = { tenantId: "tena" };
    expect((await call(members.POST, "POST", p, { email: "n@example.com", role: "tenant_owner" })).status).toBe(403); expect((await call(memberOne.PATCH, "PATCH", { ...p, id: "tena_adm" }, { role: "tenant_owner" })).status).toBe(403); expect((await call(memberOne.DELETE, "DELETE", { ...p, id: "tena_ownera" })).status).toBe(403);
    await signIn("ownera"); expect((await call(memberOne.DELETE, "DELETE", { ...p, id: "tena_ownera" })).data.error).toBe("last_owner");
  });
  it("platform pages are for platform administrators, and a role stored in the database cannot grant that", async () => {
    await member("tena", "sneaky", "super_admin"); await signIn("sneaky"); expect((await call(overview.GET, "GET", { tenantId: "tena" })).status).toBe(404);
    const admin: [unknown, string, Record<string, string>, unknown?][] = [[adminOverview.GET, "GET", {}], [adminLogs.GET, "GET", {}], [adminRun.POST, "POST", {}], [tenants.GET, "GET", {}], [tenants.POST, "POST", {}, {}], [tenantOne.PATCH, "PATCH", { id: "tena" }, { planId: "enterprise" }], [plans.PUT, "PUT", {}, {}], [webhooks.GET, "GET", {}], [webhooks.POST, "POST", {}], [stop.POST, "POST", {}, { stopped: true }]];
    await signIn("ownera"); for (const [h, m, p, b] of admin) expect((await call(h, m, p, b)).status).toBe(403);
    await signIn("root"); expect((await call(tenants.GET, "GET")).data.tenants).toHaveLength(2); expect((await call(overview.GET, "GET", { tenantId: "tena" })).status).toBe(200); expect((await call(overview.GET, "GET", { tenantId: "nope" })).status).toBe(404);
  });
  it("listing access cannot be switched on by the tenant", async () => { await signIn("ownera"); expect((await call(settings.PATCH, "PATCH", { tenantId: "tena" }, { listingSource: "bratsho_car" })).status).toBe(400); });
});

describe("sessions and invitations", () => {
  it("banned people and removed members lose access at once", async () => {
    await signIn("ownera"); await db().collection("users").doc("ownera").set({ banned: true }); expect((await call(overview.GET, "GET", { tenantId: "tena" })).status).toBe(401); expect((await signIn("ownera")).status).toBe(403);
    await signIn("ownerb"); await col("members").doc("tenb_ownerb").delete(); expect((await call(overview.GET, "GET", { tenantId: "tenb" })).status).toBe(404);
  });
  it("sign out everywhere ends every session, and needs a session", async () => {
    await signIn("ownera"); const other = new Map(jar); await signIn("ownera"); await new Promise((r) => setTimeout(r, 1100));
    expect((await call(session.DELETE, "DELETE", {}, undefined, "/api/auth/session?everywhere=1")).status).toBe(200);
    expect((await call(session.DELETE, "DELETE", {}, undefined, "/api/auth/session?everywhere=1")).status).toBe(401);
    for (const [k, v] of other) jar.set(k, v); expect((await call(overview.GET, "GET", { tenantId: "tena" })).status).toBe(401);
  });
  it("no customer can take the name of the platform-wide stop", async () => {
    await signIn("root"); const make = (id: string) => call(tenants.POST, "POST", {}, { id, name: "Test", planId: "starter", ownerEmail: "x@example.com", listingSource: "none" });
    expect((await make("platform")).status).toBe(400); expect((await make("new-shop")).status).toBe(200);
  });
  it("a signed-out-everywhere session stops working", async () => { await signIn("ownera"); await new Promise((r) => setTimeout(r, 1100)); await adminAuth().revokeRefreshTokens("ownera"); expect((await call(overview.GET, "GET", { tenantId: "tena" })).status).toBe(401); });
  it("an invitation opens only with a verified email", async () => {
    await signIn("fake", "tena@example.com", false); expect((await call(me.GET, "GET")).data.tenants).toEqual([]); await adminAuth().deleteUser("fake");
    await signIn("real", "tena@example.com", true); expect((await call(me.GET, "GET")).data.tenants).toMatchObject([{ id: "tena", role: "tenant_owner" }]);
  });
});

describe("request forgery and input", () => {
  it("changes from another site are refused", async () => { await signIn("ownera"); for (const origin of ["https://evil.com", "null", "http://localhost:3100.evil.com"]) expect((await call(settings.PATCH, "PATCH", { tenantId: "tena" }, { emergencyStop: true }, "/api/x", { origin })).status).toBe(403); });
  it("bad input is refused", async () => {
    await signIn("ownera"); const p = { tenantId: "tena" };
    for (const b of [{ ...RULE, reply: "{secret}" }, { ...RULE, keywords: [] }, { ...RULE, tenantId: "tenb" }, { ...RULE, priority: 1e9 }]) expect((await call(rules.POST, "POST", p, b)).status).toBe(400);
    expect((await call(settings.PATCH, "PATCH", p, { prompt: { website: "javascript:alert(1)" } })).status).toBe(400); expect((await call(overview.GET, "GET", { tenantId: "../users" })).status).toBe(404); expect((await call(data.DELETE, "DELETE", p, { confirm: "wrong" })).status).toBe(400);
  });
  it("too many changes are slowed down", async () => { await signIn("ownera"); const r = []; for (let i = 0; i < 12; i++) r.push((await call(members.POST, "POST", { tenantId: "tena" }, { email: "bad", role: "viewer" })).status); expect(r).toContain(429); expect((await call(settings.PATCH, "PATCH", { tenantId: "tena" }, { retentionDays: 60 })).status).toBe(200); });
  it("connecting an account needs an administrator of that tenant", async () => {
    await signIn("ownerb"); const r = await start.GET(new NextRequest(`${BASE}/api/meta/oauth/start?tenant=tena&provider=facebook`)); expect(r.headers.get("location")).toContain("connect=forbidden");
  });
  it("webhooks with a wrong or missing signature are refused and store nothing", async () => { expect((await deliver(fbEvent("PA", "PA_9", "بكم"), { secret: "wrong" })).status).toBe(401); expect(await comment("facebook_PA_9")).toBeUndefined(); });
});

describe("secrets", () => {
  it("no answer contains a token, a key or a commenter's identity, and tokens are encrypted", async () => {
    await signIn("ownera"); let all = ""; for (const [, h, m, p] of every.filter((e) => e[2] === "GET")) all += JSON.stringify((await call(h, m, { tenantId: "tena", ...p })).data);
    expect(all).toContain("بكم سر الشركة"); for (const s of ["PAGE-TOKEN", "ciphertext", "test-fb-secret", "test-ig-secret", "test-ai-key", process.env.TOKEN_ENCRYPTION_KEY!, "customer1", "authorKey"]) expect(all).not.toContain(s);
    expect(JSON.stringify((await col("tokens").doc("facebook_PA").get()).data())).not.toContain("PAGE-TOKEN");
  });
});

describe("Firestore rules (the project's real rules file)", () => {
  it("browsers can neither read nor write any auto-reply collection, even signed in as an administrator", async () => {
    await signIn("root"); await db().collection("users").doc("root").set({ isAdmin: true, role: "super_admin" });
    const token = ((await (await realFetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "root@example.com", password: "test-only-pass", returnSecureToken: true }) })).json()) as { idToken: string }).idToken;
    const base = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/demo-auto-reply/databases/(default)/documents`;
    for (const c of Object.values(COL)) for (const headers of [{}, { Authorization: `Bearer ${token}` }] as Record<string, string>[]) {
      expect([c, (await realFetch(`${base}/${c}`, { headers })).status]).toEqual([c, 403]); expect([c, (await realFetch(`${base}/${c}?documentId=x`, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: '{"fields":{}}' })).status]).toEqual([c, 403]);
    }
    expect((await realFetch(`${base}/users/root`, { headers: { Authorization: "Bearer owner" } })).status).toBe(200); // the check itself works: the emulator's owner passes the rules
  });
});
void req;
