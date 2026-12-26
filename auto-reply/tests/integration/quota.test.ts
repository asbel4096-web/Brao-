import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as me from "@/app/api/me/route";
import * as appSession from "@/app/api/app/session/route";
import { adminAuth } from "@/lib/firebase/admin";
import { forgetReadings, readInstagram } from "@/lib/services/instagram-reader";
import { account, call, db, fakeInternet, reset, signIn, tenant } from "../helpers/kit";

/** What Firestore answers after the day's free operations are used up. */
const quota = () => Promise.reject(Object.assign(new Error("8 RESOURCE_EXHAUSTED: Quota exceeded."), { code: 8 }));
const real = () => db().collection.bind(db());
function full(name: string) {
  const open = real();
  return vi.spyOn(db(), "collection").mockImplementation((n: string) => {
    const c = open(n);
    if (n === name) { vi.spyOn(c, "doc").mockReturnValue({ get: quota } as never); vi.spyOn(c, "where").mockReturnValue({ limit: () => ({ get: quota }) } as never); }
    return c;
  });
}
const token = async (uid: string) => {
  const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: `${uid}@example.com`, password: "test-only-pass", returnSecureToken: true }) });
  return ((await r.json()) as { idToken: string }).idToken;
};
beforeEach(async () => { await reset(); forgetReadings(); });
afterEach(() => vi.restoreAllMocks());

describe("when the database refuses", () => {
  it("a signed-in person is told the service is busy, not that they are signed out", async () => {
    await signIn("owner1");
    full("users");
    expect(await call(me.GET, "GET")).toMatchObject({ status: 503, data: { error: "busy" } });
  });
  it("the same for the phone app, right after a correct password", async () => {
    await signIn("owner1"); const authorization = `Bearer ${await token("owner1")}`;
    full("users");
    expect(await call(appSession.POST, "POST", {}, undefined, "/api/app/session", { authorization })).toMatchObject({ status: 503, data: { error: "busy" } });
  });
  it("a wrong, ended or disabled sign-in is still refused", async () => {
    expect((await call(me.GET, "GET", {}, undefined, "/api/me", { authorization: `Bearer ${"x".repeat(40)}` })).status).toBe(401);
    await signIn("owner1"); const authorization = `Bearer ${await token("owner1")}`;
    await adminAuth().updateUser("owner1", { disabled: true });
    expect((await call(me.GET, "GET", {}, undefined, "/api/me", { authorization })).status).toBe(401);
    expect((await call(me.GET, "GET")).status).toBe(401);
  });
});

describe("reads that are not needed", () => {
  it("many events in a row look the Instagram accounts up once", async () => {
    await tenant("ten1"); await account("ten1", "I1", { platform: "instagram", username: "shop" });
    fakeInternet({ other: (u) => (u.includes("/I1/media") ? Response.json({ data: [] }) : null) });
    const spy = vi.spyOn(db(), "collection"), looks = () => spy.mock.calls.length;
    await readInstagram(); const first = looks(); expect(first).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) await readInstagram();
    expect(looks()).toBe(first);
  });
  it("a database that refuses is not asked again at once", async () => {
    const spy = full("autoReplyAccounts");
    await readInstagram(); const first = spy.mock.calls.length;
    await readInstagram(); expect(spy.mock.calls.length).toBe(first);
  });
});
