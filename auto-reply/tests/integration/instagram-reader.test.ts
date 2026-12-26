import { beforeEach, describe, expect, it } from "vitest";
import * as overview from "@/app/api/t/[tenantId]/overview/route";
import { forgetReadings, readInstagram } from "@/lib/services/instagram-reader";
import { account, call, col, comment, deliver, fakeInternet, fbEvent, igEvent, member, reset, runBackground, signIn, tenant } from "../helpers/kit";

const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString().replace(/\.\d+Z$/, "+0000");
const c = (id: string, text = "بكم السعر", min = 1, o: object = {}) => ({ id, text, timestamp: ago(min), username: "salem", from: { id: "customer2", username: "salem" }, ...o });
let list: object[], fail: boolean, net: ReturnType<typeof fakeInternet>;
const reads = () => net.calls.filter((x) => x.url.includes("/I1/media"));
/** as if the pause between two readings had passed */
const later = () => { forgetReadings(); return col("accounts").doc("instagram_I1").update({ commentsReadAt: new Date(0) }); };

beforeEach(async () => {
  await reset(); forgetReadings(); process.env.PUBLISHING_ENABLED = "true"; list = []; fail = false;
  await tenant("ten1"); await account("ten1", "I1", { platform: "instagram", username: "shop", mode: "automatic", linkedPageId: "P1" });
  net = fakeInternet({ other: (url) => (new URL(url).pathname.endsWith("/I1/media") ? (fail ? Response.json({ error: { code: 2 } }, { status: 500 }) : Response.json({ data: [{ id: "m1", comments_count: list.length, comments: { data: list } }] })) : null) });
});

describe("reading Instagram comments without an event", () => {
  it("answers a new comment once, however often it is read", async () => {
    list = [c("i1")]; await readInstagram();
    expect(await comment("instagram_i1")).toMatchObject({ processingStatus: "published", postId: "m1", platform: "instagram", accountId: "instagram_I1" });
    await later(); await readInstagram(); await later(); await readInstagram();
    expect(reads()).toHaveLength(3); expect(net.replies()).toHaveLength(1); expect(net.replies()[0]!.url).toMatch(/\/i1\/replies$/);
  });
  it("a comment that also comes as an event is answered once", async () => {
    list = [c("i1")]; await Promise.all([readInstagram(), deliver(igEvent("I1", "i1", "بكم السعر"), { secret: "test-ig-secret" })]); await later(); await readInstagram();
    expect(net.replies()).toHaveLength(1);
  });
  it("leaves out old comments, the account's own and those already answered by hand", async () => {
    list = [c("old", "بكم", 180), c("own", "شكراً", 1, { username: "Shop", from: { id: "x", username: "Shop" } }), c("hand", "بكم", 1, { replies: { data: [{ username: "shop" }] } }), c("bad", "بكم", 1, { timestamp: "?" })];
    await readInstagram(); expect(net.replies()).toHaveLength(0); for (const id of ["old", "own", "hand", "bad"]) expect(await comment(`instagram_${id}`)).toBeUndefined();
  });
  it("answers when Instagram gives a name but no id, and stores no name", async () => {
    list = [c("i1", "بكم السعر", 1, { from: undefined })]; await readInstagram();
    const d = await comment("instagram_i1"); expect(d?.processingStatus).toBe("published"); expect(JSON.stringify(d)).not.toContain("salem");
  });
  it("asks at most once in 45 seconds, also when many ask together", async () => { await Promise.all([1, 2, 3, 4].map(() => readInstagram())); await readInstagram(); expect(reads()).toHaveLength(1); });
  it("after an error the same period is read again", async () => {
    fail = true; await expect(readInstagram()).resolves.toBeUndefined(); expect((await col("accounts").doc("instagram_I1").get()).data()?.commentsReadUntil).toBeUndefined();
    fail = false; list = [c("i1")]; await later(); await readInstagram(); expect((await comment("instagram_i1"))?.processingStatus).toBe("published");
  });
  it("does not read accounts that are not connected, or publish when publishing is stopped", async () => {
    list = [c("i1")]; await col("accounts").doc("instagram_I1").update({ status: "pending_selection" }); await readInstagram(); expect(reads()).toHaveLength(0); forgetReadings();
    await col("accounts").doc("instagram_I1").update({ status: "active" }); await col("settings").doc("ten1").update({ emergencyStop: true }); await readInstagram();
    expect((await comment("instagram_i1"))?.processingStatus).toBe("awaiting_review"); expect(net.replies()).toHaveLength(0);
  });
  it("a Facebook event and opening the overview both start a reading", async () => {
    await account("ten1", "P1", { mode: "manual" }); await deliver(fbEvent("P1", "f1", "مرحبا")); expect(reads()).toHaveLength(1);
    await member("ten1", "eye", "viewer"); await signIn("eye"); await later(); expect((await call(overview.GET, "GET", { tenantId: "ten1" })).status).toBe(200); await runBackground(); expect(reads()).toHaveLength(2);
  });
});
