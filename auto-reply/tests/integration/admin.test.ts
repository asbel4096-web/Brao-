import { beforeEach, describe, expect, it } from "vitest";
import * as overview from "@/app/api/admin/overview/route";
import * as logs from "@/app/api/admin/logs/route";
import * as run from "@/app/api/admin/run/route";
import * as stop from "@/app/api/admin/stop/route";
import { addUsage } from "@/lib/billing/usage";
import { enqueue } from "@/lib/queue";
import { account, call, col, comment, deliver, fakeInternet, fbEvent, member, reset, signIn, tenant } from "../helpers/kit";

let net: ReturnType<typeof fakeInternet>;
beforeEach(async () => {
  await reset(); process.env.PUBLISHING_ENABLED = "true"; net = fakeInternet();
  await tenant("ten1"); await tenant("ten2"); await account("ten1", "P1", { mode: "automatic" }); await account("ten2", "P2", { status: "needs_reconnect" });
  await member("ten1", "boss", "tenant_owner"); await signIn("root");
});
const failed = (id: string, tenantId: string, accountId: string) => col("comments").doc(id).set({ tenantId, accountId, platform: "facebook", commentText: "سر العميل", authorKey: "who", processingStatus: "failed", errorClass: "permanent", receivedAt: new Date() });

describe("the admin panel", () => {
  it("adds up all customers and shows what needs attention, without comment text or keys", async () => {
    await addUsage("ten1", { comments: 3, autoReplies: 2, aiMicros: 100 }, { account: "facebook_P1" }); await addUsage("ten2", { comments: 4, autoReplies: 1 });
    await failed("f1", "ten1", "facebook_P1"); await col("subscriptions").doc("ten2").update({ renewsAt: new Date(Date.now() - 864e5) });
    const { status, data } = await call(overview.GET, "GET"); expect(status).toBe(200);
    expect(data).toMatchObject({ month: { comments: 7, autoReplies: 3, aiMicros: 100 }, tenants: { total: 2, active: 2 }, failed: 1, pending: 0, queued: 0 });
    expect(data.days).toHaveLength(14); expect(data.days[13]).toMatchObject({ autoReplies: 3 });
    expect(data.accounts.map((a: { id: string; status: string; comments: number }) => [a.id, a.status, a.comments])).toEqual([["facebook_P1", "active", 1], ["facebook_P2", "needs_reconnect", 0]]);
    expect(data.ending.map((s: { id: string }) => s.id)).toEqual(["ten2"]); expect(data.failures[0]).toMatchObject({ id: "f1", tenantId: "ten1", accountName: "Page P1", errorClass: "permanent" });
    expect(JSON.stringify(data)).not.toMatch(/سر العميل|authorKey|ciphertext|PAGE-TOKEN/);
  });
  it("runs waiting work by hand, once, and writes it down with the customer's own actions", async () => {
    await deliver(fbEvent("P1", "c1", "بكم السعر"), { wait: false }); await col("comments").doc("facebook_c1").update({ processingStatus: "received" }); await enqueue("ten1", "facebook_c1", "process");
    await signIn("root"); expect((await call(run.POST, "POST")).data.done).toBe(1); await call(run.POST, "POST");
    expect((await comment("facebook_c1"))?.processingStatus).toBe("published"); expect(net.replies()).toHaveLength(1);
    await col("logs").add({ tenantId: "ten1", type: "audit", actor: "boss", action: "rule.created", createdAt: new Date() });
    const d = (await call(logs.GET, "GET")).data.logs; expect(d[0]).toMatchObject({ action: "rule.created", tenantName: "Tenant ten1", by: "boss@example.com" }); expect(d[1]).toMatchObject({ action: "platform.run", tenantName: null, by: "platform" });
  });
  it("running by hand does not get around the platform-wide stop", async () => {
    await call(stop.POST, "POST", {}, { stopped: true }); await deliver(fbEvent("P1", "c2", "بكم السعر"), { wait: false }); await enqueue("ten1", "facebook_c2", "process");
    await call(run.POST, "POST"); expect(net.replies()).toHaveLength(0);
  });
});
