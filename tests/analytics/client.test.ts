import { test } from "node:test";
import assert from "node:assert/strict";
import { AnalyticsRejected, createAnalyticsClient, type Batch, type Reply } from "../../lib/analytics/client";

const tick = () => new Promise((r) => setImmediate(r));

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

function world(local = memory()) {
  let now = Date.UTC(2026, 11, 24, 10);
  let ids = 0;
  const prefix = Math.random().toString(36).slice(2, 8);
  const timers = new Set<{ ms: number; due: number; fn: () => void }>();
  const w = {
    local,
    session: memory(),
    sent: [] as Batch[],
    attempts: [] as Batch[],
    error: null as Error | null,
    reply: { enabled: true, flushSeconds: 60 } as Reply,
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const next = [...timers].sort((a, b) => a.due - b.due)[0];
        if (!next || next.due > end) break;
        now = next.due;
        next.due += next.ms;
        next.fn();
        await tick();
      }
      now = end;
    },
    build: () =>
      createAnalyticsClient({
        send: async (b) => {
          w.attempts.push(b);
          if (w.error) throw w.error;
          w.sent.push(b);
          return w.reply;
        },
        local: w.local,
        session: w.session,
        now: () => now,
        newId: () => `id-${prefix}-${String(++ids).padStart(6, "0")}`,
        every: (ms, fn) => {
          const t = { ms, due: now + ms, fn };
          timers.add(t);
          return () => void timers.delete(t);
        },
      }),
  };
  return w;
}

const names = (w: { sent: Batch[] }) => w.sent.flatMap((b) => b.events.map((e) => e.n));

test("flush sends session_start first and the install id survives a reload", async () => {
  const w = world();
  const a = w.build();
  a.resume();
  a.track("login");
  await a.flush();
  assert.deepEqual(names(w), ["session_start", "login"]);
  assert.equal(w.sent[0].platform, "web");
  const b = w.build();
  b.resume();
  b.track("login");
  await b.flush();
  assert.equal(w.sent[1].installId, w.sent[0].installId);
  assert.equal(w.sent[1].sessionId, w.sent[0].sessionId, "a reload in the same tab is the same session");
});

test("a failed send is retried with the same batch id; a rejected one is dropped", async () => {
  const w = world();
  const a = w.build();
  w.error = new Error("offline");
  a.resume();
  await a.flush();
  w.error = null;
  await a.flush();
  assert.equal(w.sent[0].batchId, w.attempts[0].batchId);
  w.error = new AnalyticsRejected();
  a.track("login");
  await a.flush();
  w.error = null;
  await a.flush();
  assert.equal(w.sent.length, 1);
});

test("25 events send without waiting for the timer", async () => {
  const w = world();
  const a = w.build();
  for (let i = 0; i < 25; i++) a.track("listing_view", { listingId: `l${i}` });
  await tick();
  assert.equal(w.sent[0].events.length, 25);
});

test("offline, the newest 200 queued events are kept and there is no retry storm", async () => {
  const w = world();
  const a = w.build();
  w.error = new Error("offline");
  for (let i = 0; i < 250; i++) {
    a.track("listing_view", { listingId: `l${i}` });
    await tick();
  }
  assert.equal(w.attempts.length, 1);
  w.error = null;
  for (let i = 0; i < 10; i++) await a.flush();
  const got = w.sent.flatMap((b) => b.events.map((e) => e.p.listingId));
  assert.equal(got.length, 225);
  assert.deepEqual(got.slice(25), Array.from({ length: 200 }, (_, i) => `l${i + 50}`));
});

test("29 minutes away keeps the session, 31 starts a new one", async () => {
  const w = world();
  const a = w.build();
  const session = async () => {
    a.track("login");
    await a.flush();
    return w.sent[w.sent.length - 1].sessionId;
  };
  a.resume();
  const first = await session();
  await a.background();
  await w.advance(29 * 60_000);
  a.resume();
  assert.equal(await session(), first);
  await a.background();
  await w.advance(31 * 60_000);
  a.resume();
  assert.notEqual(await session(), first);
});

test("session seconds leave out hidden time", async () => {
  const w = world();
  const a = w.build();
  a.resume();
  await w.advance(90_000);
  await a.background();
  await w.advance(600_000);
  a.resume();
  await w.advance(30_000);
  a.track("login");
  await a.flush();
  assert.equal(w.sent[w.sent.length - 1].sessionSeconds, 120);
});

test("a disabled reply stops tracking until the next load", async () => {
  const w = world();
  w.reply = { enabled: false, flushSeconds: 60 };
  const a = w.build();
  a.resume();
  await a.flush();
  a.track("login");
  await a.flush();
  await w.advance(600_000);
  assert.equal(w.sent.length, 1);
});

test("heartbeat every 3 minutes while visible, nothing while hidden", async () => {
  const w = world();
  const a = w.build();
  a.resume();
  await w.advance(7 * 60_000);
  assert.equal(names(w).filter((n) => n === "heartbeat").length, 2);
  await a.background();
  const before = w.sent.length;
  await w.advance(20 * 60_000);
  assert.equal(w.sent.length, before);
});

test("two tabs share the install id and keep their own unsent events", async () => {
  const shared = memory();
  const one = world(shared);
  const two = world(shared);
  const a = one.build();
  const b = two.build();
  one.error = two.error = new Error("offline");
  a.track("login");
  await a.flush();
  b.track("logout");
  await b.flush();
  one.error = two.error = null;
  await a.flush();
  await b.flush();
  assert.equal(one.sent[0].installId, two.sent[0].installId);
  assert.deepEqual(names(one), ["login"]);
  assert.deepEqual(names(two), ["logout"]);
});

test("hiding the page sends the last part of the session", async () => {
  const w = world();
  const a = w.build();
  a.resume();
  await a.flush();
  await w.advance(50_000);
  await a.background();
  assert.equal(w.sent[w.sent.length - 1].sessionSeconds, 50);
  assert.equal(names(w)[names(w).length - 1], "heartbeat");
});

test("an account change is sent at once", async () => {
  const w = world();
  const a = w.build();
  a.resume();
  const first = a.flush();
  await a.ping();
  await first;
  assert.deepEqual(names(w), ["session_start", "heartbeat"]);
});

test("subscribers hear whether collection is on, including late ones", async () => {
  const w = world();
  const a = w.build();
  const early: boolean[] = [];
  a.onEnabled((v) => early.push(v));
  a.resume();
  await a.flush();
  const late: boolean[] = [];
  const stop = a.onEnabled((v) => late.push(v));
  stop();
  w.reply = { enabled: false, flushSeconds: 60 };
  a.track("login");
  await a.flush();
  assert.deepEqual(early, [true, false]);
  assert.deepEqual(late, [true]);
});
