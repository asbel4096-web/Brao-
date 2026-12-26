import { beforeEach, describe, expect, it } from "vitest";
import * as posts from "@/app/api/t/[tenantId]/posts/route";
import * as postOne from "@/app/api/t/[tenantId]/posts/[id]/route";
import * as image from "@/app/api/t/[tenantId]/posts/[id]/image/route";
import * as sync from "@/app/api/t/[tenantId]/posts/sync/route";
import * as copy from "@/app/api/t/[tenantId]/posts/copy/route";
import * as logRoute from "@/app/api/t/[tenantId]/posts/log/route";
import * as preview from "@/app/api/t/[tenantId]/preview/route";
import * as accountOne from "@/app/api/t/[tenantId]/accounts/[id]/route";
import * as commentOne from "@/app/api/t/[tenantId]/comments/[id]/route";
import { account, call, col, comment, deliver, fakeInternet, fbEvent, igEvent, member, reset, runBackground, signIn, tenant } from "../helpers/kit";

const P = { tenantId: "ten1" }, key = (n: number | string) => `facebook_P1__P1_${n}`;
const platforms = (url: string) => {
  const u = new URL(url), after = u.searchParams.get("after");
  if (u.pathname.endsWith("/P1/published_posts")) return after
    ? Response.json({ data: [{ id: "P1_9", message: "قديم", created_time: "2026-01-01T10:00:00+0000" }], paging: { cursors: { after: "z" } } })
    : Response.json({ data: [1, 2, 3].map((n) => ({ id: `P1_${n}`, message: `سيارة رقم ${n}`, created_time: `2026-12-0${n}T10:00:00+0000`, permalink_url: `https://www.facebook.com/${n}`, full_picture: n === 1 ? "https://scontent.xx.fbcdn.net/a.jpg" : "https://evil.example.com/a.jpg", attachments: { data: [{ media_type: "photo" }] }, comments: { data: [], summary: { total_count: n } } })), paging: { cursors: { after: "CUR" }, next: "https://graph.facebook.com/next" } });
  if (u.pathname.endsWith("/I1/media")) return Response.json({ data: [{ id: "I1media", caption: "ريلز", media_type: "VIDEO", media_product_type: "REELS", media_url: "https://x.cdninstagram.com/v.mp4", timestamp: "2026-12-05T10:00:00+0000", comments_count: 7 }] });
  if (u.hostname === "scontent.xx.fbcdn.net") return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
  if (u.searchParams.get("fields") === "from") return Response.json({ from: { name: "علي سالم", id: "x" } });
  if (u.searchParams.get("fields") === "username") return Response.json({ username: "salem.ly" });
  return null;
};
const on = (n: number, id: string, text = "بكم", o: object = {}) => fbEvent("P1", id, text, { post_id: `P1_${n}`, parent_id: `P1_${n}`, from: { id: `u_${id}`, name: "علي سالم" }, ...o });
const save = (ids: string[], settings: object, extra: object = {}) => call(posts.PATCH, "PATCH", P, { ids, settings, ...extra });
const one = async (id: string) => (await call(postOne.GET, "GET", { ...P, id })).data;
const settingsOf = async (id: string) => (await col("postSettings").doc(id).get()).data();

let net: ReturnType<typeof fakeInternet>;
beforeEach(async () => {
  await reset(); process.env.PUBLISHING_ENABLED = "true"; await tenant("ten1"); await account("ten1", "P1", { mode: "manual" }); await account("ten1", "I1", { platform: "instagram", mode: "manual", username: "shop" });
  await member("ten1", "adm", "tenant_admin"); await signIn("adm"); net = fakeInternet({ other: platforms });
  expect((await call(sync.POST, "POST", P, {})).status).toBe(200);
});

describe("reading posts", () => {
  it("stores what the platforms send and lists it", async () => {
    const { data } = await call(posts.GET, "GET", P);
    expect(data.posts.map((p: { id: string }) => p.id)).toEqual(["instagram_I1__I1media", key(3), key(2), key(1)]);
    expect(data.posts[0]).toMatchObject({ platform: "instagram", kind: "reel", commentsCount: 7, hasImage: false, enabled: null, hasTemplate: false }); expect(data.posts[3]).toMatchObject({ text: "سيارة رقم 1", kind: "photo", commentsCount: 1, hasImage: true, accountName: "Page P1", publishedAt: "2026-12-01T10:00:00.000Z" });
    expect(JSON.stringify(data)).not.toMatch(/TOKEN|fbcdn/);
  });
  it("reads older posts, and reading again keeps settings and the linked car", async () => {
    await save([key(1)], { template: "خاص" }); await col("posts").doc(key(1)).update({ listingId: "listing001", linkedBy: "person" });
    const r = await call(sync.POST, "POST", P, {}), older = r.data.results.filter((x: { next: string }) => x.next).map((x: { accountId: string; next: string }) => ({ accountId: x.accountId, after: x.next })); expect(older).toEqual([{ accountId: "facebook_P1", after: "CUR" }]);
    expect((await call(sync.POST, "POST", P, { older })).data.results).toMatchObject([{ found: 1, next: null, error: null }]);
    expect((await call(posts.GET, "GET", P)).data.posts).toHaveLength(5); expect((await one(key(1))).settings.template).toBe("خاص"); expect((await col("posts").doc(key(1)).get()).data()).toMatchObject({ listingId: "listing001", linkedBy: "person" });
  });
  it("one failing account is reported and the other still works", async () => {
    fakeInternet({ other: (u) => (u.includes("/P1/published_posts") ? Response.json({ error: { code: 190 } }, { status: 400 }) : platforms(u)) });
    expect((await call(sync.POST, "POST", P, {})).data.results.map((x: { accountId: string; error: string | null }) => [x.accountId, x.error]).sort()).toEqual([["facebook_P1", "reconnect"], ["instagram_I1", null]]);
  });
  it("shows pictures only from Meta's servers", async () => {
    const get = (id: string) => (image.GET as unknown as (r: unknown, s: unknown) => Promise<Response>)(new (class extends Request {})("http://localhost:3100/x") as unknown, { params: Promise.resolve({ ...P, id }) });
    const ok = await get(key(1)); expect(ok.status).toBe(200); expect(ok.headers.get("content-type")).toBe("image/jpeg"); const before = net.calls.length; expect((await get(key(2))).status).toBe(404); expect(net.calls).toHaveLength(before);
  });
});

describe("saving", () => {
  it("one, several and all posts, and each keeps its own", async () => {
    expect((await save([key(1)], { template: "الأول", enabled: true, maxReplies: 5 })).data.posts).toBe(1); expect(await settingsOf(key(2))).toBeUndefined();
    expect((await save([key(2), key(3)], { template: "موحد" })).data.posts).toBe(2);
    expect((await one(key(1))).settings).toMatchObject({ template: "الأول", enabled: true, maxReplies: 5 }); expect((await one(key(2))).settings).toMatchObject({ template: "موحد", enabled: null });
    await save([key(3)], { template: "مخصص لاحقاً" }); expect((await one(key(2))).settings.template).toBe("موحد");
    const all = (await call(posts.GET, "GET", P)).data.posts.map((p: { id: string }) => p.id); await save(all, { requireApproval: true });
    for (const id of all) expect((await one(id)).settings.requireApproval).toBe(true); expect((await one(key(1))).settings).toMatchObject({ template: "الأول", enabled: true, maxReplies: 5 }); expect((await one(key(3))).settings.template).toBe("مخصص لاحقاً");
  });
  it("rejects wrong values and changes nothing when one post is not ours", async () => {
    for (const s of [{ template: "{password}" }, { maxReplies: 0 }, { intents: ["complaint"] }, { listingUrl: "http://x.com" }, { tenantId: "x" }, {}]) expect((await save([key(1)], s)).status).toBe(400);
    expect((await save([key(1), key("nope")], { template: "x" })).status).toBe(404); expect(await settingsOf(key(1))).toBeUndefined();
  });
  it("copies reply settings but not the car or the count", async () => {
    await save([key(1)], { template: "أصل", enabled: true, vehicleName: "كيا", price: 5 }); await col("postSettings").doc(key(1)).update({ replyCount: 4 }); await save([key(2)], { vehicleName: "هوندا" });
    expect((await call(copy.POST, "POST", P, { from: key(1), to: [key(2), "instagram_I1__I1media"] })).status).toBe(200);
    const d = await one(key(2)); expect(d.settings).toMatchObject({ template: "أصل", enabled: true, vehicleName: "هوندا", price: null }); expect(d.replyCount).toBe(0); expect((await one(key(3))).own).toBe(false);
  });
  it("reset returns a post to its account", async () => { await save([key(1)], { enabled: true }); await call(posts.PATCH, "PATCH", P, { ids: [key(1)], reset: true }); expect(await one(key(1))).toMatchObject({ own: false, settings: { enabled: null } }); });
  it("needs an administrator; others can only look", async () => {
    await member("ten1", "mod", "moderator"); await signIn("mod"); expect((await save([key(1)], { enabled: true })).status).toBe(403); expect((await call(copy.POST, "POST", P, { from: key(1), to: [key(2)] })).status).toBe(403); expect((await call(posts.GET, "GET", P)).status).toBe(200);
    await member("ten1", "eye", "viewer"); await signIn("eye"); expect((await call(sync.POST, "POST", P, {})).status).toBe(403); expect((await call(logRoute.GET, "GET", P)).status).toBe(200);
  });
});

describe("replying per post", () => {
  it("only the post that is on answers, with its own text", async () => {
    await save([key(1)], { enabled: true, template: "رد الأول" }); await save([key(2)], { template: "رد الثاني" }); await deliver(on(1, "c1")); await deliver(on(2, "c2")); await deliver(on(3, "c3"));
    expect(await comment("facebook_c1")).toMatchObject({ processingStatus: "published", publishedReply: "رد الأول", decisionSource: "template_post", approvalStatus: "auto_approved" });
    expect(await comment("facebook_c2")).toMatchObject({ processingStatus: "awaiting_review", suggestedReply: "رد الثاني" }); expect((await comment("facebook_c3"))?.processingStatus).toBe("awaiting_review"); expect(net.replies()).toHaveLength(1);
  });
  it("falls back to the account's template", async () => {
    expect((await call(accountOne.PATCH, "PATCH", { ...P, id: "facebook_P1" }, { replyTemplate: "قالب الحساب" })).status).toBe(200); await save([key(1)], { enabled: true }); await deliver(on(1, "c1")); expect((await comment("facebook_c1"))?.publishedReply).toBe("قالب الحساب"); expect((await one(key(1))).inherited).toEqual({ level: "account", text: "قالب الحساب" });
  });
  it("works for Instagram, and the name is sent but not stored", async () => {
    await save(["instagram_I1__I1media"], { enabled: true, template: "أهلاً {customer_name}، راسلنا" }); await save([key(1)], { enabled: true, template: "أهلاً {customer_name}، راسلنا" });
    await deliver(igEvent("I1", "i1", "بكم"), { secret: "test-ig-secret" }); await deliver(on(1, "c1"));
    expect(net.replies().map((r) => new URLSearchParams(r.body).get("message"))).toEqual(["أهلاً @salem.ly، راسلنا", "أهلاً علي سالم، راسلنا"]);
    for (const id of ["instagram_i1", "facebook_c1"]) { const c = await comment(id); expect(c?.processingStatus).toBe("published"); expect(JSON.stringify(c)).not.toMatch(/علي|salem/); }
  });
  it("the limit holds when comments arrive together, and starts again on request", async () => {
    await save([key(1)], { enabled: true, template: "رد", maxReplies: 2 }); await Promise.all([1, 2, 3, 4].map((i) => deliver(on(1, `c${i}`), { wait: false }))); await runBackground();
    const c = await Promise.all([1, 2, 3, 4].map((i) => comment(`facebook_c${i}`))); expect(c.filter((x) => x?.processingStatus === "published")).toHaveLength(2); expect(c.filter((x) => x?.reasons.includes("post_limit"))).toHaveLength(2); expect(net.replies()).toHaveLength(2); expect((await one(key(1))).replyCount).toBe(2);
    await save([key(1)], { maxReplies: 2 }, { resetCount: true }); await deliver(on(1, "c5")); expect((await comment("facebook_c5"))?.processingStatus).toBe("published");
  });
  it("a refused reply gives its place back", async () => {
    fakeInternet({ other: platforms, reply: () => Response.json({ error: { code: 100 } }, { status: 400 }) }); await save([key(1)], { enabled: true, template: "رد", maxReplies: 1 }); await deliver(on(1, "c1")); expect((await comment("facebook_c1"))?.processingStatus).toBe("failed"); expect((await one(key(1))).replyCount).toBe(0);
  });
  it("switching a post off also stops a reply that was waiting to be retried", async () => {
    let fail = true; net = fakeInternet({ other: platforms, reply: () => (fail ? Response.json({ error: { code: 4 } }, { status: 400 }) : Response.json({ id: "R" })) }); await save([key(1)], { enabled: true, template: "رد" }); await deliver(on(1, "c1")); expect((await comment("facebook_c1"))?.processingStatus).toBe("ready");
    fail = false; await save([key(1)], { enabled: false }); await col("queue").doc("facebook_c1").update({ runAt: new Date(0) }); const { runJob } = await import("@/lib/services/pipeline"); await runJob("facebook_c1"); expect(await comment("facebook_c1")).toMatchObject({ processingStatus: "awaiting_review", reasons: ["post_off"] }); expect(net.replies()).toHaveLength(1);
  });
  it("answers a comment once however often it is delivered, and logs how it was approved", async () => {
    await save([key(1)], { enabled: true, template: "رد تلقائي" }); await save([key(2)], { enabled: true, requireApproval: true, template: "رد بموافقة" }); const e = on(1, "c1");
    await Promise.all([1, 2, 3].map(() => deliver(e, { wait: false }))); await runBackground(); await deliver(e); await deliver(on(2, "c2"));
    expect(net.replies()).toHaveLength(1); expect((await one(key(1))).published).toBe(1); await call(commentOne.POST, "POST", { ...P, id: "facebook_c2" }, { action: "approve" }); await runBackground();
    const rows = Object.fromEntries((await call(logRoute.GET, "GET", P)).data.rows.map((r: { id: string }) => [r.id, r])); expect(rows.facebook_c1).toMatchObject({ post: key(1), postText: "سيارة رقم 1", reply: "رد تلقائي", published: true, approvalStatus: "auto_approved" }); expect(rows.facebook_c2).toMatchObject({ post: key(2), reply: "رد بموافقة", published: true, approvalStatus: "approved" });
  });
  it("the preview uses the post's saved settings and publishes nothing", async () => { await save([key(1)], { enabled: true, template: "رد الأول" }); const r = await call(preview.POST, "POST", P, { text: "بكم", post: key(1) }); expect(r.data.decision).toMatchObject({ action: "publish", reply: "رد الأول" }); expect(net.replies()).toHaveLength(0); expect((await one(key(1))).replyCount).toBe(0); });
  it("nothing is sent while publishing is off on the server", async () => { process.env.PUBLISHING_ENABLED = "false"; await save([key(1)], { enabled: true, template: "رد" }); await deliver(on(1, "c1")); expect((await comment("facebook_c1"))?.processingStatus).toBe("simulated"); expect(net.replies()).toHaveLength(0); });
});
