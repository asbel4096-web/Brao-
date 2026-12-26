import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { adminAuth } from "@/lib/firebase/admin";
import { notify, type Sender } from "@/lib/services/push";
import * as config from "@/app/api/app/config/route";
import * as appSession from "@/app/api/app/session/route";
import * as devices from "@/app/api/app/devices/route";
import * as person from "@/app/api/app/account/route";
import * as start from "@/app/api/app/connect/route";
import * as finish from "@/app/api/app/connect/finish/route";
import * as callback from "@/app/api/meta/oauth/callback/route";
import * as session from "@/app/api/auth/session/route";
import * as me from "@/app/api/me/route";
import * as overview from "@/app/api/t/[tenantId]/overview/route";
import * as settings from "@/app/api/t/[tenantId]/settings/route";
import { account, BASE, call, col, db, fakeInternet, jar, member, realFetch, reset, signIn, tenant } from "../helpers/kit";

const A = { tenantId: "tena" }, TOKEN = "device-token-aaaaaaaaaaaaaaaaaaaa";
/** What the phone does: signs in with Firebase itself and keeps the token. No cookie exists. */
async function phone(uid: string, email = `${uid}@example.com`, verified = true) {
  try { await adminAuth().createUser({ uid, email, emailVerified: verified, password: "test-only-pass" }); } catch { /* exists */ }
  jar.clear();
  const r = await realFetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "test-only-pass", returnSecureToken: true }) });
  return { origin: "", authorization: `Bearer ${((await r.json()) as { idToken: string }).idToken}` };
}
const as = (h: Record<string, string>) => (route: unknown, method: string, params = {}, body?: unknown, path?: string) => call(route, method, params, body, path, h);

beforeEach(async () => {
  await reset(); await tenant("tena"); await tenant("tenb"); await account("tena", "PA");
  await member("tena", "ownera", "tenant_owner"); await member("tenb", "ownerb", "tenant_owner"); await member("tena", "looker", "viewer");
});

describe("signing in from the phone app", () => {
  it("the token opens the person's own business, and only that", async () => {
    const a = as(await phone("ownera")), b = as(await phone("ownerb"));
    expect((await a(me.GET, "GET")).data.tenants).toMatchObject([{ id: "tena", role: "tenant_owner" }]);
    expect((await a(overview.GET, "GET", A)).status).toBe(200); expect((await b(overview.GET, "GET", A)).status).toBe(404);
    expect((await a(settings.PATCH, "PATCH", A, { emergencyStop: true })).status).toBe(200); expect((await b(settings.PATCH, "PATCH", A, { emergencyStop: true })).status).toBe(404);
  });
  it("a role is limited in the app as on the website", async () => {
    expect((await as(await phone("looker"))(settings.PATCH, "PATCH", A, { emergencyStop: true })).status).toBe(403);
  });
  it("a wrong token is refused, even next to a valid cookie", async () => {
    await signIn("ownera"); expect((await call(me.GET, "GET")).status).toBe(200);
    for (const authorization of ["Bearer nonsense-nonsense-nonsense", "Basic abc", "", "Bearer "]) expect((await call(settings.PATCH, "PATCH", A, { emergencyStop: true }, "/api/x", { authorization })).status).toBe(401);
    expect((await col("settings").doc("tena").get()).data()?.emergencyStop).not.toBe(true);
  });
  it("a cookie still needs our own origin", async () => { await signIn("ownera"); expect((await call(settings.PATCH, "PATCH", A, { emergencyStop: true }, "/api/x", { origin: "https://evil.com" })).status).toBe(403); });
  it("banned people and closed sessions are refused", async () => {
    const h = await phone("ownera"); await db().collection("users").doc("ownera").set({ banned: true }); expect((await as(h)(me.GET, "GET")).status).toBe(401);
    await db().collection("users").doc("ownera").delete(); expect((await as(h)(me.GET, "GET")).status).toBe(200);
    await new Promise((r) => setTimeout(r, 1100)); expect((await as(h)(session.DELETE, "DELETE", {}, undefined, "/api/auth/session?everywhere=1")).status).toBe(200); expect((await as(h)(me.GET, "GET")).status).toBe(401);
  });
  it("an invitation opens after signing in with the confirmed email", async () => {
    const h = as(await phone("newbie", "tena@example.com")); expect((await h(me.GET, "GET")).data.tenants).toEqual([]);
    expect((await h(appSession.POST, "POST")).status).toBe(200); expect((await h(me.GET, "GET")).data.tenants).toMatchObject([{ id: "tena" }]);
  });
  it("the public settings hold no secret", async () => {
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "demo"; const d = await (await config.GET()).json(); expect(d).toEqual({ authKey: "demo", push: { android: null, ios: null } });
  });
});

describe("connecting accounts from the phone app", () => {
  const meta = (url: string) => {
    const u = new URL(url);
    if (u.pathname.endsWith("/oauth/access_token")) return Response.json({ access_token: "tok", token_type: "bearer" });
    if (u.pathname.endsWith("/me/accounts")) return Response.json({ data: [{ id: "NEW", name: "صفحة", access_token: "PAGE", tasks: ["MODERATE"] }] });
    return u.pathname.endsWith("/me") ? Response.json({ id: "metaU" }) : null;
  };
  async function begin(h: Record<string, string>) {
    const s = (await as(h)(start.POST, "POST", {}, { tenant: "tena", provider: "facebook" })).data, state = new URL(s.url).searchParams.get("state")!;
    const r = await callback.GET(new NextRequest(`${BASE}/api/meta/oauth/callback?code=CODE&state=${state}`)), to = new URL(r.headers.get("location")!);
    return { nonce: s.nonce as string, state, to, body: { state: to.searchParams.get("state"), code: to.searchParams.get("code"), nonce: s.nonce } };
  }
  it("Meta's answer returns to the app, and only the person who started can finish", async () => {
    const net = fakeInternet({ other: meta }), mine = await phone("ownera"), theirs = await phone("ownerb"), c = await begin(mine);
    expect(c.to.protocol).toBe("com.bratsho.autoreply:"); expect(net.calls).toHaveLength(0); expect((await col("accounts").doc("facebook_NEW").get()).exists).toBe(false);
    // The attack this stops: a victim opens somebody else's link, and the victim's Page lands in the stranger's business.
    expect((await as(theirs)(finish.POST, "POST", {}, c.body)).data.result).toBe("expired"); expect((await as(mine)(finish.POST, "POST", {}, { ...c.body, nonce: "x" })).data.result).toBe("expired"); expect(net.calls).toHaveLength(0);
    expect((await as(mine)(finish.POST, "POST", {}, c.body)).data.result).toBe("found"); expect((await col("accounts").doc("facebook_NEW").get()).data()).toMatchObject({ tenantId: "tena", status: "pending_selection", mode: "manual" });
  });
  it("needs an administrator, and a made-up state never leads out of the website", async () => {
    expect((await as(await phone("looker"))(start.POST, "POST", {}, { tenant: "tena", provider: "facebook" })).status).toBe(403); expect((await as(await phone("ownerb"))(start.POST, "POST", {}, { tenant: "tena", provider: "facebook" })).status).toBe(403);
    jar.clear(); const r = await callback.GET(new NextRequest(`${BASE}/api/meta/oauth/callback?code=C&state=${Buffer.from('{"a":1}').toString("base64url")}.x`)); expect(r.headers.get("location")).toContain(`${BASE}/dashboard/accounts`);
  });
});

describe("notifications", () => {
  const seen: Parameters<Sender>[0] = [], ok: Sender = async (l) => { seen.push(...l); return l.map(() => null); };
  const register = async (uid: string, token: string, t = "tena") => as(await phone(uid))(devices.PUT, "PUT", {}, { token, tenant: t, platform: "ios", lang: "ar" });
  const newMinute = async () => { for (const d of (await col("rateLimits").get()).docs) await d.ref.delete(); };
  beforeEach(() => { seen.length = 0; });
  it("reach only people who can act, without the customer's words", async () => {
    expect((await register("ownera", TOKEN)).status).toBe(200); expect((await register("looker", "viewer-token-bbbbbbbbbbbbbbbbbb")).status).toBe(200); expect((await register("ownerb", "other-token-cccccccccccccccccc")).status).toBe(404);
    expect(await notify("tena", "review", "براتشو", ok)).toBe(1); expect(seen).toMatchObject([{ token: TOKEN, tenant: "tena", route: "/comments?show=pending" }]);
    expect(await notify("tena", "review", "براتشو", ok)).toBe(0); // one a minute
    await newMinute(); await col("members").doc("tena_ownera").delete(); expect(await notify("tena", "review", "براتشو", ok)).toBe(0); // removed from the team
  });
  it("a phone that is gone is forgotten, and a failure is quiet", async () => {
    await register("ownera", TOKEN); expect(await notify("tena", "failed", "x", async () => { throw new Error("down"); })).toBe(0); await newMinute();
    expect(await notify("tena", "failed", "x", async (l) => l.map(() => "messaging/registration-token-not-registered"))).toBe(0); expect((await col("devices").get()).size).toBe(0);
  });
  it("signing out removes only one's own phone", async () => {
    await register("ownera", TOKEN); await as(await phone("ownerb"))(devices.DELETE, "DELETE", {}, { token: TOKEN }); expect((await col("devices").get()).size).toBe(1);
    await as(await phone("ownera"))(devices.DELETE, "DELETE", {}, { token: TOKEN }); expect((await col("devices").get()).size).toBe(0);
  });
});

describe("deleting one's own account", () => {
  const gone = async (uid: string) => adminAuth().getUser(uid).then(() => false, () => true);
  it("a member loses access and the sign-in is deleted", async () => {
    const h = as(await phone("looker")); expect((await h(person.DELETE, "DELETE", {}, {})).status).toBe(400);
    expect((await h(person.DELETE, "DELETE", {}, { confirm: "DELETE" })).data).toMatchObject({ signInDeleted: true }); expect(await gone("looker")).toBe(true); expect((await col("members").doc("tena_looker").get()).exists).toBe(false);
  });
  it("the last owner of a business with live accounts is stopped", async () => {
    expect((await as(await phone("ownera"))(person.DELETE, "DELETE", {}, { confirm: "DELETE" })).data.error).toBe("last_owner"); expect(await gone("ownera")).toBe(false);
  });
  it("a Bratsho Car customer's sign-in is never deleted", async () => {
    await db().collection("users").doc("looker").set({ name: "x" }); expect((await as(await phone("looker"))(person.DELETE, "DELETE", {}, { confirm: "DELETE" })).data).toMatchObject({ signInDeleted: false });
    expect(await gone("looker")).toBe(false); expect((await db().collection("users").doc("looker").get()).data()).toEqual({ name: "x" });
  });
});
