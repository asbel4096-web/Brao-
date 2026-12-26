// eslint-disable-next-line @typescript-eslint/no-require-imports
const { sweep } = require("../../functions/sweep.js") as { sweep: (u: string, s: string, f: typeof fetch) => Promise<unknown> };
import { createHmac, randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { costMicros } from "@/lib/ai";
import { anthropic, vercelGateway } from "@/lib/ai/providers/anthropic";
import { classify, graph, GraphError } from "@/lib/meta/graph";
import { newState, readState } from "@/lib/meta/oauth";
import { publishReply } from "@/lib/meta/replies";
import { normalize, openSignedRequest, validSignature } from "@/lib/meta/webhook";
import { backoffMs } from "@/lib/queue";
import { authorKey, decrypt, encrypt } from "@/lib/security/crypto";
import { redact } from "@/lib/services/log";

afterEach(() => vi.unstubAllGlobals());
const reply = (status: number, body: unknown) => vi.fn(async (_u: URL | string, _i?: RequestInit) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));

describe("webhook signature", () => {
  const raw = Buffer.from('{"object":"page"}'), sign = (s: string) => `sha256=${createHmac("sha256", s).update(raw).digest("hex")}`;
  it("accepts either app secret and nothing else", () => {
    expect(validSignature(raw, sign("a"), ["a", "b"])).toBe(true); expect(validSignature(raw, sign("b"), ["a", "b"])).toBe(true);
    for (const h of [sign("c"), null, "", "sha256=", sign("a").replace("sha256", "sha1")]) expect(validSignature(raw, h, ["a", "b"])).toBe(false);
    expect(validSignature(Buffer.from('{"object":"page" }'), sign("a"), ["a"])).toBe(false); expect(validSignature(raw, sign("a"), [])).toBe(false);
  });
});

describe("event normalisation", () => {
  const fb = (v: object) => ({ object: "page", entry: [{ id: "P1", time: 1, changes: [{ field: "feed", value: { item: "comment", verb: "add", comment_id: "P1_9_7", post_id: "P1_9", parent_id: "P1_9", from: { id: "U1", name: "X" }, message: "بكم", ...v } }] }] });
  it("Facebook", () => {
    expect(normalize(fb({}))).toMatchObject([{ platform: "facebook", accountExternalId: "P1", kind: "add", commentId: "P1_9_7", nested: false, text: "بكم", authorId: "U1" }]);
    expect(normalize(fb({ parent_id: "P1_9_3" }))[0]?.nested).toBe(true); expect(normalize(fb({ verb: "remove" }))[0]?.kind).toBe("remove"); expect(normalize(fb({ verb: "edited" }))[0]?.kind).toBe("edit");
    expect(normalize(fb({ item: "reaction" }))).toEqual([]); expect(normalize(fb({ comment_id: "../me" }))).toEqual([]);
  });
  it("Instagram, in both documented shapes", () => {
    const value = { id: "C1", from: { id: "U1", username: "ali" }, text: "وين", media: { id: "M1" } };
    for (const e of [{ id: "I1", time: 1, changes: [{ field: "comments", value }] }, { id: "I1", time: 1, field: "comments", value }]) expect(normalize({ object: "instagram", entry: [e] })).toMatchObject([{ platform: "instagram", commentId: "C1", postId: "M1", authorUsername: "ali" }]);
    expect(normalize({ object: "instagram", entry: [{ id: "I1", changes: [{ field: "comments", value: { comment_id: "C2", text: "x" } }] }] })[0]?.commentId).toBe("C2");
  });
  it("survives rubbish", () => { for (const x of [null, 1, "x", [], {}, { entry: 5 }, { object: "page", entry: [null, { id: "a", changes: [null] }] }]) expect(normalize(x)).toEqual([]); });
});

describe("Graph client", () => {
  it("classifies errors", () => {
    expect(classify(190, 400)).toBe("auth"); expect(classify(200, 403)).toBe("auth"); expect(classify(10, 403)).toBe("auth"); expect(classify(4, 400)).toBe("transient"); expect(classify(null, 429)).toBe("transient");
    expect(classify(100, 400)).toBe("permanent"); expect(classify(null, 502)).toBe("unknown");
  });
  it("uses the documented reply endpoints and never puts the token in the address", async () => {
    for (const [platform, connection, url] of [["facebook", "facebook_login", "https://graph.facebook.com/v27.0/C1/comments"], ["instagram", "facebook_login", "https://graph.facebook.com/v27.0/C1/replies"], ["instagram", "instagram_login", "https://graph.instagram.com/v27.0/C1/replies"]] as const) {
      const f = reply(200, { id: "R1" }); vi.stubGlobal("fetch", f);
      expect(await publishReply({ platform, connection }, "C1", "أهلاً", "TOKEN")).toBe("R1");
      expect(String(f.mock.calls[0]![0])).toBe(url); expect(f.mock.calls[0]![1]!.method).toBe("POST"); expect(String(f.mock.calls[0]![1]!.body)).toContain("access_token=TOKEN");
    }
  });
  it("no answer is 'unknown', and the error carries no token", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("failed https://x?access_token=TOKEN"); }));
    const e = await graph({ host: "graph.facebook.com", path: "me", token: "TOKEN" }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(GraphError); expect((e as GraphError).cls).toBe("unknown"); expect((e as Error).message).not.toContain("TOKEN");
  });
  it("refuses a path that leaves the endpoint", async () => { await expect(graph({ host: "graph.facebook.com", path: "../x?y" })).rejects.toThrow("Invalid"); });
});

describe("secrets", () => {
  it("encryption is bound to the tenant and account, and detects changes", () => {
    const s = encrypt("EAAtoken", "t1:a1"); expect(s).not.toContain("EAAtoken"); expect(decrypt(s, "t1:a1")).toBe("EAAtoken");
    expect(() => decrypt(s, "t2:a1")).toThrow(); expect(() => decrypt(s.slice(0, -3) + "AAA", "t1:a1")).toThrow();
  });
  it("old tokens open after the key is rotated", () => {
    const old = process.env.TOKEN_ENCRYPTION_KEY!, s = encrypt("x", "c");
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(() => decrypt(s, "c")).toThrow(); process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS = old; expect(decrypt(s, "c")).toBe("x");
    process.env.TOKEN_ENCRYPTION_KEY = old; delete process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS;
  });
  it("commenter keys differ between tenants", () => expect(authorKey("a", "1")).not.toBe(authorKey("b", "1")));
  it("logs are cleaned", () => expect(redact("x access_token=abc&y EAAabcdefghijklmnop sk-ant-abcdefghijkl")).toBe("x [hidden]&y [hidden] [hidden]"));
});

describe("OAuth state", () => {
  it("must match the user and the browser, be untouched and be recent", () => {
    const { state, nonce } = newState("t1", "u1", "facebook");
    expect(readState(state, nonce, "u1")).toEqual({ tenantId: "t1", provider: "facebook" });
    for (const [s, n, u] of [[state, "other", "u1"], [state, undefined, "u1"], [state, nonce, "u2"], [state + "x", nonce, "u1"], [null, nonce, "u1"]] as const) expect(readState(s, n, u)).toBeNull();
    vi.useFakeTimers(); vi.setSystemTime(Date.now() + 11 * 60000); expect(readState(state, nonce, "u1")).toBeNull(); vi.useRealTimers();
  });
});

describe("signed_request", () => {
  const make = (secret: string, d: object) => { const b = Buffer.from(JSON.stringify(d)).toString("base64url"); return `${createHmac("sha256", secret).update(b).digest("base64url")}.${b}`; };
  it("verifies the signature and algorithm", () => {
    expect(openSignedRequest(make("s", { algorithm: "HMAC-SHA256", user_id: "9" }), ["s"])).toEqual({ user_id: "9" });
    expect(openSignedRequest(make("x", { algorithm: "HMAC-SHA256", user_id: "9" }), ["s"])).toBeNull(); expect(openSignedRequest(make("s", { algorithm: "none", user_id: "9" }), ["s"])).toBeNull(); expect(openSignedRequest("a", ["s"])).toBeNull();
  });
});

describe("queue and cost", () => {
  it("backs off exponentially", () => { expect([1, 2, 3, 4].map((n) => backoffMs(n, 0.5))).toEqual([30000, 120000, 480000, 1920000]); expect(backoffMs(20, 1)).toBeLessThanOrEqual(6 * 3600000 * 1.2); });
  it("prices a call in millionths of a dollar", () => expect(costMicros({ input: 0.1, output: 0.5 }, 1500, 200)).toBe(250));
  it("sends the documented request, and drops a cut-off answer", async () => {
    const f = reply(200, { content: [{ type: "text", text: "{}" }], stop_reason: "max_tokens", usage: { input_tokens: 5, output_tokens: 7 } }); vi.stubGlobal("fetch", f);
    const r = await anthropic({ apiKey: "k", model: "", price: null }).complete({ system: "s", user: "u", schema: { type: "object" }, maxOutputTokens: 50 });
    expect(r).toEqual({ text: "", inputTokens: 5, outputTokens: 7 });
    expect(JSON.parse(String(f.mock.calls[0]![1]!.body))).toMatchObject({ model: "claude-haiku-5-5", thinking: { type: "disabled" }, output_config: { effort: "low", format: { type: "json_schema" } } });
  });
});

describe("AI through Vercel", () => {
  it("uses the deployment's own token, no key, and keeps the known price", async () => {
    const f = reply(200, { content: [{ type: "text", text: "{}" }], stop_reason: "end_turn", usage: { input_tokens: 5, output_tokens: 7 } }); vi.stubGlobal("fetch", f);
    const p = vercelGateway({ model: "", price: null, token: async () => "tok" });
    expect(p).toMatchObject({ name: "vercel-gateway", model: "claude-haiku-5-5", price: { input: 0.1, output: 0.5 } });
    expect((await p.complete({ system: "s", user: "u", schema: { type: "object" }, maxOutputTokens: 50 })).text).toBe("{}");
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe("https://ai-gateway.vercel.sh/v1/messages");
    expect(init!.headers).toMatchObject({ authorization: "Bearer tok" }); expect(init!.headers).not.toHaveProperty("x-api-key");
    expect(JSON.parse(String(init!.body))).toMatchObject({ model: "anthropic/claude-haiku-5.5", thinking: { type: "disabled" }, output_config: { effort: "low" } });
  });
});

describe("a refusal by the AI provider", () => {
  const call = () => vercelGateway({ model: "", price: null, token: async () => "tok" }).complete({ system: "s", user: "u", schema: {}, maxOutputTokens: 5 });
  it("names the type of error, never its message", async () => {
    vi.stubGlobal("fetch", reply(403, { error: { type: "customer_verification_required", message: "secret text" } })); await expect(call()).rejects.toThrow(/^The AI provider answered 403 customer_verification_required$/);
    vi.stubGlobal("fetch", reply(500, "<html>secret text</html>")); await expect(call()).rejects.toThrow(/^The AI provider answered 500$/);
  });
});

describe("scheduled worker", () => {
  it("calls the app with the secret, and reports a refusal", async () => {
    const seen: [string, RequestInit][] = [];
    await sweep("https://reply.example.com/x", "s3", (async (u: URL, o: RequestInit) => { seen.push([String(u), o]); return Response.json({}); }) as unknown as typeof fetch);
    expect(seen[0]![0]).toBe("https://reply.example.com/api/auto-reply/process"); expect(seen[0]![1]).toMatchObject({ method: "POST", headers: { Authorization: "Bearer s3" } });
    await expect(sweep("https://reply.example.com", "s", (async () => new Response("", { status: 401 })) as typeof fetch)).rejects.toThrow("401");
    await expect(sweep("http://reply.example.com", "s", fetch)).rejects.toThrow("https");
  });
});
