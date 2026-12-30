import { beforeEach, describe, expect, it } from "vitest";
import * as commentRoute from "@/app/api/t/[tenantId]/comments/[id]/route";
import * as worker from "@/app/api/auto-reply/process/route";
import * as webhook from "@/app/api/meta/webhooks/route";
import { dayKey, monthKey } from "@/lib/billing/usage";
import { runJob } from "@/lib/services/pipeline";
import { NextRequest } from "next/server";
import { account, aiSays, BASE, call, col, comment, deliver, fakeInternet, fbEvent, igEvent, member, reset, signIn, tenant, runBackground } from "../helpers/kit";

const LISTING_POST = "للبيع https://www.bratshocar.com/listings/listing001";
const usage = async (t: string, key: string) => (await col("usage").doc(`${t}_${key}`).get()).data() ?? {};
const due = (id: string) => col("queue").doc(id).update({ runAt: new Date(0) });
const sweep = (secret = "test-worker") => worker.POST(new NextRequest(`${BASE}/api/auto-reply/process`, { method: "POST", headers: { authorization: `Bearer ${secret}` } }));

beforeEach(async () => { await reset(); process.env.PUBLISHING_ENABLED = "true"; await tenant("ten1"); });

describe("webhook verification", () => {
  const get = (q: string) => webhook.GET(new NextRequest(`${BASE}/api/meta/webhooks?${q}`));
  it("returns the challenge only for the right token", async () => {
    const ok = await get("hub.mode=subscribe&hub.verify_token=test-verify&hub.challenge=12345"); expect(ok.status).toBe(200); expect(await ok.text()).toBe("12345");
    expect((await get("hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1")).status).toBe(403); expect((await get("hub.mode=x&hub.verify_token=test-verify&hub.challenge=1")).status).toBe(403); expect((await get("")).status).toBe(403);
  });
});

describe("Facebook comment to published reply", () => {
  it("answers a price question with the listing's price, and records it", async () => {
    await account("ten1", "P1"); const net = fakeInternet({ post: LISTING_POST });
    expect((await deliver(fbEvent("P1", "P1_1", "شن سعرها؟"))).status).toBe(200);
    const c = await comment("facebook_P1_1");
    expect(c).toMatchObject({ processingStatus: "published", approvalStatus: "auto_approved", intent: "price_inquiry", listingId: "listing001", replyExternalId: "reply_1" });
    expect(c?.publishedReply).toContain("33,000"); expect(net.replies()).toHaveLength(1); expect(net.replies()[0]!.url).toBe("https://graph.facebook.com/v27.0/P1_1/comments"); expect(net.ai()).toHaveLength(0);
    for (const k of [dayKey(), monthKey()]) expect(await usage("ten1", k)).toMatchObject({ comments: 1, processed: 1, autoReplies: 1, platform: { facebook: 1 }, intents: { price_inquiry: 1 } });
    expect(JSON.stringify(c)).not.toContain("customer1"); expect(JSON.stringify(c)).not.toContain("علي");
  });
  it("a sold listing is never offered", async () => {
    await account("ten1", "P1"); await col("comments").firestore.collection("listings").doc("listing001").update({ sold: true }); fakeInternet({ post: LISTING_POST });
    await deliver(fbEvent("P1", "P1_1", "مازالت موجودة؟")); expect((await comment("facebook_P1_1"))?.publishedReply).toContain("تم بيع");
  });
});

describe("Instagram", () => {
  it("replies through graph.instagram.com for Instagram Login, signed with the Instagram secret", async () => {
    await account("ten1", "I1", { platform: "instagram", connection: "instagram_login", username: "shop" }); const net = fakeInternet({ post: LISTING_POST });
    await deliver(igEvent("I1", "C1", "بكم"), { secret: "test-ig-secret" });
    expect((await comment("instagram_C1"))?.processingStatus).toBe("published"); expect(net.replies()[0]!.url).toBe("https://graph.instagram.com/v27.0/C1/replies");
  });
});

describe("duplicates and loops", () => {
  it("the same event many times at once gives one reply and is counted once", async () => {
    await account("ten1", "P1"); const net = fakeInternet({ post: LISTING_POST }); const e = fbEvent("P1", "P1_1", "بكم");
    await Promise.all(Array.from({ length: 6 }, () => deliver(e, { wait: false }))); await runBackground();
    await Promise.all(Array.from({ length: 4 }, () => runJob("facebook_P1_1"))); await deliver(e);
    expect(net.replies()).toHaveLength(1); expect((await usage("ten1", monthKey())).comments).toBe(1);
  });
  it("ignores its own replies", async () => {
    await account("ten1", "P1"); const net = fakeInternet(); await deliver(fbEvent("P1", "P1_1", "بكم", { from: { id: "P1" } }));
    expect(await comment("facebook_P1_1")).toBeUndefined(); expect(net.calls).toHaveLength(0);
    await account("ten1", "I1", { platform: "instagram", username: "Shop" }); const own = igEvent("I1", "C1", "بكم"); own.entry[0]!.changes[0]!.value.from.username = "shop";
    await deliver(own); expect(await comment("instagram_C1")).toBeUndefined();
  });
  it("stops answering one person after three automatic replies on a post", async () => {
    await account("ten1", "P1"); const net = fakeInternet({ post: LISTING_POST });
    for (let i = 1; i <= 5; i++) await deliver(fbEvent("P1", `P1_${i}`, "بكم"));
    expect(net.replies()).toHaveLength(3); expect((await comment("facebook_P1_5"))?.reasons).toContain("repeated_author");
  });
  it("in automatic mode nothing waits: a missing price becomes an invitation, and the fourth reply to one person is dropped", async () => {
    await account("ten1", "P1", { mode: "automatic" }); const net = fakeInternet({ post: "سوناتا نظيفة" });
    for (let i = 1; i <= 4; i++) await deliver(fbEvent("P1", `P1_${i}`, "بكم"));
    expect(await comment("facebook_P1_1")).toMatchObject({ processingStatus: "published", reasons: ["handoff_reply"] }); expect((await comment("facebook_P1_1"))?.publishedReply).toContain("راسلنا على الخاص");
    expect(net.replies()).toHaveLength(3); expect(await comment("facebook_P1_4")).toMatchObject({ processingStatus: "skipped", approvalStatus: "none", reasons: expect.arrayContaining(["repeated_author"]) });
  });
  it("ignores Pages that nobody connected", async () => { fakeInternet(); expect((await deliver(fbEvent("P9", "P9_1", "بكم"))).status).toBe(200); expect(await comment("facebook_P9_1")).toBeUndefined(); });
  it("a removed comment is cleared and never answered; an edited one is read again", async () => {
    await account("ten1", "P1", { mode: "manual" }); fakeInternet({ post: LISTING_POST });
    await deliver(fbEvent("P1", "P1_1", "كلام")); await deliver(fbEvent("P1", "P1_1", "بكم", { verb: "edited" })); expect((await comment("facebook_P1_1"))?.intent).toBe("price_inquiry");
    await deliver(fbEvent("P1", "P1_1", "", { verb: "remove" })); expect(await comment("facebook_P1_1")).toMatchObject({ processingStatus: "removed", commentText: "" });
  });
});

describe("retries", () => {
  it("a temporary Meta error is retried later and succeeds once", async () => {
    await account("ten1", "P1"); let n = 0; const net = fakeInternet({ post: LISTING_POST, reply: () => (++n === 1 ? Response.json({ error: { code: 4, message: "limit" } }, { status: 400 }) : Response.json({ id: "R" })) });
    await deliver(fbEvent("P1", "P1_1", "بكم")); expect((await comment("facebook_P1_1"))?.processingStatus).toBe("ready");
    const q = (await col("queue").doc("facebook_P1_1").get()).data()!; expect(q).toMatchObject({ state: "active", attempts: 1 }); expect(+q.runAt.toDate()).toBeGreaterThan(Date.now() + 20000);
    expect(await runJob("facebook_P1_1")).toBe("not_due"); await due("facebook_P1_1"); expect((await sweep()).status).toBe(200);
    expect((await comment("facebook_P1_1"))?.processingStatus).toBe("published"); expect(net.replies()).toHaveLength(2);
  });
  it("gives up after six attempts", async () => {
    await account("ten1", "P1"); fakeInternet({ post: LISTING_POST, reply: () => Response.json({ error: { code: 2 } }, { status: 500 }) }); await deliver(fbEvent("P1", "P1_1", "بكم"));
    for (let i = 0; i < 6; i++) { await due("facebook_P1_1"); await runJob("facebook_P1_1"); }
    expect((await col("queue").doc("facebook_P1_1").get()).data()?.state).toBe("dead"); expect(await comment("facebook_P1_1")).toMatchObject({ processingStatus: "failed", errorClass: "transient" });
  });
  it("no answer from Meta is never repeated automatically; a person must confirm", async () => {
    await account("ten1", "P1"); let fail = true; const net = fakeInternet({ post: LISTING_POST, reply: () => { if (fail) throw new Error("socket"); return Response.json({ id: "R" }); } });
    await deliver(fbEvent("P1", "P1_1", "بكم")); expect(await comment("facebook_P1_1")).toMatchObject({ processingStatus: "failed", errorClass: "unknown" });
    await due("facebook_P1_1"); await runJob("facebook_P1_1"); expect(net.replies()).toHaveLength(1);
    await member("ten1", "mod", "moderator"); await signIn("mod"); fail = false; const p = { tenantId: "ten1", id: "facebook_P1_1" };
    expect((await call(commentRoute.POST, "POST", p, { action: "retry" })).data.error).toBe("check_first");
    expect((await call(commentRoute.POST, "POST", p, { action: "retry", confirmed: true })).status).toBe(200); await runBackground(); expect((await comment("facebook_P1_1"))?.processingStatus).toBe("published");
  });
  it("an expired token marks the account for reconnection", async () => {
    await account("ten1", "P1"); fakeInternet({ post: LISTING_POST, reply: () => Response.json({ error: { code: 190 } }, { status: 400 }) }); await deliver(fbEvent("P1", "P1_1", "بكم"));
    expect((await col("accounts").doc("facebook_P1").get()).data()?.status).toBe("needs_reconnect"); expect((await comment("facebook_P1_1"))?.errorClass).toBe("auth");
  });
  it("one reply that Meta refuses does not stop the account, nor do more on the same post; three posts in a row do", async () => {
    await account("ten1", "P1"); let refuse = true; fakeInternet({ post: LISTING_POST, reply: () => refuse ? Response.json({ error: { code: 200 } }, { status: 403 }) : Response.json({ id: "R" }) });
    const acc = async () => (await col("accounts").doc("facebook_P1").get()).data()!;
    const send = (n: number, post = n) => deliver(fbEvent("P1", `P1_${n}`, "بكم", { from: { id: `c${n}`, name: "علي" }, post_id: `P1_post${post}`, parent_id: `P1_post${post}` }));
    await send(1); expect(await comment("facebook_P1_1")).toMatchObject({ processingStatus: "failed", errorClass: "permanent", errorCode: 200 }); expect((await acc()).status).toBe("active");
    refuse = false; await send(2); expect((await comment("facebook_P1_2"))?.processingStatus).toBe("published"); expect((await acc()).refusedPosts).toEqual([]);
    refuse = true; await send(3); await send(4); await send(6, 4); await send(7, 4); expect((await acc()).status).toBe("active");
    await send(5); expect((await acc()).status).toBe("needs_reconnect"); expect((await comment("facebook_P1_5"))?.errorClass).toBe("auth");
  });
  it("work lost by a crashed server is picked up by the sweep", async () => {
    await account("ten1", "P1"); fakeInternet({ post: LISTING_POST }); await deliver(fbEvent("P1", "P1_1", "بكم"), { wait: false }); (await import("../helpers/next-mock")).background.length = 0;
    await due("facebook_P1_1"); await sweep(); expect((await comment("facebook_P1_1"))?.processingStatus).toBe("published");
  });
  it("a comment whose every attempt crashed is shown as failed, not lost", async () => {
    await account("ten1", "P1"); fakeInternet(); await deliver(fbEvent("P1", "P1_1", "بكم"), { wait: false }); (await import("../helpers/next-mock")).background.length = 0;
    await col("queue").doc("facebook_P1_1").update({ attempts: 6, runAt: new Date(0) }); expect(await runJob("facebook_P1_1")).toBe("dead"); expect(await comment("facebook_P1_1")).toMatchObject({ processingStatus: "failed", errorClass: "internal" });
  });
  it("the worker needs its secret", async () => { expect((await sweep("wrong")).status).toBe(401); });
});

describe("limits and stops", () => {
  it("tenant stop and platform stop hold every automatic reply", async () => {
    await account("ten1", "P1"); const net = fakeInternet({ post: LISTING_POST }); await col("settings").doc("ten1").update({ emergencyStop: true }); await deliver(fbEvent("P1", "P1_1", "بكم"));
    await col("settings").doc("ten1").update({ emergencyStop: false }); await col("settings").doc("platform").set({ emergencyStop: true }); await deliver(fbEvent("P1", "P1_2", "بكم"));
    for (const i of [1, 2]) expect(await comment(`facebook_P1_${i}`)).toMatchObject({ processingStatus: "awaiting_review", reasons: ["emergency_stop"] }); expect(net.replies()).toHaveLength(0);
  });
  it("nothing is published unless PUBLISHING_ENABLED is true", async () => {
    process.env.PUBLISHING_ENABLED = "false"; await account("ten1", "P1"); const net = fakeInternet({ post: LISTING_POST }); await deliver(fbEvent("P1", "P1_1", "بكم")); expect((await comment("facebook_P1_1"))?.processingStatus).toBe("simulated"); expect(net.replies()).toHaveLength(0);
  });
  it("stops at the plan's comment limit, also when comments arrive together", async () => {
    await col("plans").doc("tiny").set({ name: { ar: "x", en: "x" }, maxAccounts: 1, maxCommentsPerMonth: 2, maxMembers: 1, aiEnabled: false, aiMonthlyLimitUsd: 0, advancedAnalytics: false, order: 9 }); await col("subscriptions").doc("ten1").update({ planId: "tiny" }); await account("ten1", "P1"); fakeInternet({ post: LISTING_POST });
    await Promise.all([1, 2, 3, 4].map((i) => deliver(fbEvent("P1", `P1_${i}`, "بكم", { from: { id: `u${i}` } }), { wait: false }))); await runBackground();
    for (let i = 1; i <= 4; i++) { await due(`facebook_P1_${i}`).catch(() => {}); await runJob(`facebook_P1_${i}`); }
    const s = (await Promise.all([1, 2, 3, 4].map((i) => comment(`facebook_P1_${i}`)))).map((c) => c?.processingStatus).sort(); expect(s).toEqual(["published", "published", "skipped", "skipped"]);
  });
  it("a comment missed at the limit is answered once after the limit is raised; other skipped comments stay skipped", async () => {
    await member("ten1", "mod", "moderator"); await signIn("mod"); await account("ten1", "P1"); const net = fakeInternet({ post: LISTING_POST });
    await col("plans").doc("tiny").set({ name: { ar: "x", en: "x" }, maxAccounts: 1, maxCommentsPerMonth: 1, maxMembers: 1, aiEnabled: false, aiMonthlyLimitUsd: 0, advancedAnalytics: false, order: 9 }); await col("subscriptions").doc("ten1").update({ planId: "tiny" });
    for (const i of [1, 2]) await deliver(fbEvent("P1", `P1_${i}`, "بكم", { from: { id: `u${i}` } }));
    expect(await comment("facebook_P1_2")).toMatchObject({ processingStatus: "skipped", reasons: ["plan_limit"] });
    const retry = (id: string) => call(commentRoute.POST, "POST", { tenantId: "ten1", id }, { action: "retry" });
    await col("plans").doc("tiny").update({ maxCommentsPerMonth: 100 });
    const both = await Promise.all([retry("facebook_P1_2"), retry("facebook_P1_2")]); await runBackground();
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]); expect(await comment("facebook_P1_2")).toMatchObject({ processingStatus: "published" }); expect(net.replies()).toHaveLength(2);
    await col("comments").doc("facebook_P1_2").update({ processingStatus: "skipped", reasons: ["category_ignored"] }); expect((await retry("facebook_P1_2")).status).toBe(409);
  });
  it("an ended subscription stops processing", async () => { await col("subscriptions").doc("ten1").update({ renewsAt: new Date(Date.now() - 5 * 864e5) }); await account("ten1", "P1"); fakeInternet(); await deliver(fbEvent("P1", "P1_1", "بكم")); expect((await comment("facebook_P1_1"))?.reasons).toEqual(["subscription_inactive"]); });
});

describe("AI", () => {
  const Q = "هل تنفع للعائلة الكبيرة";
  it("is used once for the same question, with its cost recorded", async () => {
    await account("ten1", "P1"); const net = fakeInternet({ post: LISTING_POST, ai: aiSays({}) }); await deliver(fbEvent("P1", "P1_1", Q)); await deliver(fbEvent("P1", "P1_2", `${Q}؟؟`, { from: { id: "u2" } }));
    expect(await comment("facebook_P1_1")).toMatchObject({ decisionSource: "ai", processingStatus: "published" }); expect((await comment("facebook_P1_2"))?.decisionSource).toBe("ai_cache"); expect(net.ai()).toHaveLength(1);
    expect(await usage("ten1", monthKey())).toMatchObject({ aiCalls: 1, aiInputTokens: 1000, aiOutputTokens: 100, aiMicros: 150, aiCacheHits: 1 });
  });
  it("is not called past the spending limit, even in parallel", async () => {
    await account("ten1", "P1"); await col("settings").doc("ten1").update({ ai: { enabled: true, dailyLimitUsd: 0.0005, monthlyLimitUsd: 5 } }); const net = fakeInternet({ post: LISTING_POST, ai: aiSays({}) });
    await Promise.all([1, 2, 3, 4, 5].map((i) => deliver(fbEvent("P1", `P1_${i}`, `${Q} ${"ابجده".slice(0, i)}`, { from: { id: `u${i}` } }), { wait: false }))); await runBackground();
    expect(net.ai().length).toBeLessThan(5); expect(net.ai().length).toBeGreaterThan(0); expect((await usage("ten1", dayKey())).aiMicros).toBeLessThanOrEqual(500);
  });
  it("invented facts, invalid answers and outages wait for a person", async () => {
    await account("ten1", "P1");
    for (const [i, ai] of [aiSays({ reply: "نعم بسعر 9,999" }), () => Response.json({ content: [{ type: "text", text: "hi" }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }), () => new Response("down", { status: 529 })].entries()) {
      const net = fakeInternet({ post: LISTING_POST, ai }); await deliver(fbEvent("P1", `P1_${i}`, `${Q} ${"كتب".slice(0, i + 1)}`, { from: { id: `u${i}` } })); expect((await comment(`facebook_P1_${i}`))?.processingStatus).toBe("awaiting_review"); expect(net.replies()).toHaveLength(0);
    }
  });
});

describe("approval", () => {
  const p = { tenantId: "ten1", id: "facebook_P1_1" };
  beforeEach(async () => { await account("ten1", "P1", { mode: "manual" }); await member("ten1", "mod", "moderator"); });
  it("edit and approve publishes the edited text once, even when two moderators click", async () => {
    const net = fakeInternet({ post: LISTING_POST }); await deliver(fbEvent("P1", "P1_1", "بكم")); expect(net.replies()).toHaveLength(0); await signIn("mod");
    const r = await Promise.all([1, 2].map(() => call(commentRoute.POST, "POST", p, { action: "approve", reply: "تفضل راسلنا" }))); await runBackground();
    expect(r.map((x) => x.status).sort()).toEqual([200, 409]); expect(net.replies()).toHaveLength(1); expect(await comment(p.id)).toMatchObject({ processingStatus: "published", publishedReply: "تفضل راسلنا", decidedBy: "mod" });
  });
  it("reject publishes nothing and cannot be undone by approve", async () => {
    const net = fakeInternet({ post: LISTING_POST }); await deliver(fbEvent("P1", "P1_1", "بكم")); await signIn("mod"); expect((await call(commentRoute.POST, "POST", p, { action: "reject" })).status).toBe(200); expect((await call(commentRoute.POST, "POST", p, { action: "approve" })).status).toBe(409); expect(net.replies()).toHaveLength(0);
  });
  it("a car linked before the post was read does not stop the post from being read", async () => {
    const { linkPost, postDocId } = await import("@/lib/services/posts"); const { ownAccount } = await import("@/lib/services/accounts");
    await account("ten1", "P1"); await linkPost((await ownAccount("ten1", "facebook_P1"))!, "P1_post", "listing001");
    fakeInternet({ post: "سيارة للبيع" }); await deliver(fbEvent("P1", "P1_1", "بكم"));
    expect((await col("posts").doc(postDocId("facebook_P1", "P1_post")).get()).data()).toMatchObject({ text: "سيارة للبيع", listingId: "listing001", linkedBy: "person" });
  });
  it("a post can be linked to a listing by hand", async () => {
    fakeInternet({ post: "سيارة للبيع" }); await deliver(fbEvent("P1", "P1_1", "بكم")); await signIn("mod"); expect((await call(commentRoute.POST, "POST", p, { action: "link_listing", listing: "https://www.bratshocar.com/listings/listing001" })).status).toBe(200); expect((await call(commentRoute.POST, "POST", p, { action: "link_listing", listing: "nothing123" })).status).toBe(404);
    await deliver(fbEvent("P1", "P1_2", "بكم")); expect((await comment("facebook_P1_2"))?.suggestedReply).toContain("33,000");
  });
});
