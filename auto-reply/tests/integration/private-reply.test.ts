import { beforeEach, describe, expect, it } from "vitest";
import { HANDOFF_REPLY, PRIVATE_SENT_REPLY } from "@/config/defaults";
import { runJob } from "@/lib/services/pipeline";
import { account, col, comment, deliver, fakeInternet, fbEvent, igEvent, reset, tenant } from "../helpers/kit";

const POST = "للبيع https://www.bratshocar.com/listings/listing001";
const isMessage = (u: string) => u.endsWith("/messages") && u.includes("graph.");
const net = (answer: () => Response = () => Response.json({ recipient_id: "1", message_id: "m1" }), reply?: () => Response) => {
  const n = fakeInternet({ post: POST, reply, other: (u) => (isMessage(u) ? answer() : null) });
  return { ...n, messages: () => n.calls.filter((c) => isMessage(c.url)) };
};
beforeEach(async () => { await reset(); process.env.PUBLISHING_ENABLED = "true"; await tenant("ten1"); await col("settings").doc("ten1").update({ privatePrice: true }); });

describe("the price as a private message", () => {
  it("sends the message first, then says so in public", async () => {
    await account("ten1", "P1", { mode: "automatic", canMessage: true }); const n = net();
    await deliver(fbEvent("P1", "P1_1", "شن سعرها؟"));
    expect(n.messages()).toHaveLength(1); expect(n.messages()[0]!.url).toBe("https://graph.facebook.com/v27.0/P1/messages");
    const sent = new URLSearchParams(n.messages()[0]!.body); expect(JSON.parse(sent.get("recipient")!)).toEqual({ comment_id: "P1_1" }); expect(JSON.parse(sent.get("message")!).text).toContain("33,000");
    expect(n.calls.indexOf(n.messages()[0]!)).toBeLessThan(n.calls.indexOf(n.replies()[0]!));
    expect(await comment("facebook_P1_1")).toMatchObject({ processingStatus: "published", privateStatus: "sent", publishedReply: PRIVATE_SENT_REPLY.ar });
  });
  it("an Instagram account writes through its Page", async () => {
    await account("ten1", "I1", { platform: "instagram", username: "shop", linkedPageId: "P1", mode: "automatic", canMessage: true }); const n = net();
    await deliver(igEvent("I1", "C1", "بكم")); expect(n.messages()[0]!.url).toBe("https://graph.facebook.com/v27.0/P1/messages"); expect((await comment("instagram_C1"))?.privateStatus).toBe("sent");
  });
  it("a refused message changes the public reply, and does not disconnect the account", async () => {
    await account("ten1", "P1", { mode: "automatic", canMessage: true }); const n = net(() => Response.json({ error: { code: 10, message: "no" } }, { status: 403 }));
    await deliver(fbEvent("P1", "P1_1", "بكم"));
    expect(await comment("facebook_P1_1")).toMatchObject({ processingStatus: "published", privateStatus: "failed", publishedReply: HANDOFF_REPLY.ar }); expect(n.replies()).toHaveLength(1);
    expect((await col("accounts").doc("facebook_P1").get()).data()?.status).toBe("active");
  });
  it("a repeated public attempt does not send the message twice", async () => {
    await account("ten1", "P1", { mode: "automatic", canMessage: true }); let first = true;
    const n = net(undefined, () => { if (first) { first = false; return Response.json({ error: { code: 2, message: "later" } }, { status: 500 }); } return Response.json({ id: "reply_1" }); });
    await deliver(fbEvent("P1", "P1_1", "بكم")); await col("queue").doc("facebook_P1_1").update({ runAt: new Date(0) }); await runJob("facebook_P1_1");
    expect(n.messages()).toHaveLength(1); expect(n.replies()).toHaveLength(2); expect(await comment("facebook_P1_1")).toMatchObject({ processingStatus: "published", publishedReply: PRIVATE_SENT_REPLY.ar });
  });
  it("without Meta's permission, or with publishing switched off, nothing is sent", async () => {
    await account("ten1", "P1", { mode: "automatic" }); let n = net(); await deliver(fbEvent("P1", "P1_1", "بكم")); expect(n.messages()).toHaveLength(0);
    await account("ten1", "P2", { mode: "automatic", canMessage: true }); process.env.PUBLISHING_ENABLED = "false"; n = net(); await deliver(fbEvent("P2", "P2_1", "بكم"));
    expect(n.messages()).toHaveLength(0); expect((await comment("facebook_P2_1"))?.processingStatus).toBe("simulated");
  });
});
