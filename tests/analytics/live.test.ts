import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeLive } from "../../lib/analytics/live";

const base = { presence: null, staffIds: new Set<string>(), guests5m: 0, active5m: 0, batches: [] };
const conn = { platform: "web" };

test("one user with three connections is one online user and three sessions", () => {
  const live = summarizeLive({ ...base, presence: { u1: { a: conn, b: conn, c: conn } } });
  assert.equal(live.onlineUsers, 1);
  assert.equal(live.activeSessions, 3);
});

test("staff are left out of both", () => {
  const live = summarizeLive({ ...base, presence: { boss: { a: conn }, u1: { a: conn } }, staffIds: new Set(["boss"]) });
  assert.equal(live.onlineUsers, 1);
  assert.equal(live.activeSessions, 1);
});

test("guest sessions add to active sessions but not to online users", () => {
  const live = summarizeLive({ ...base, presence: { u1: { a: conn } }, guests5m: 4, active5m: 6 });
  assert.equal(live.onlineUsers, 1);
  assert.equal(live.activeSessions, 5);
  assert.equal(live.guestsActive5m, 4);
  assert.equal(live.active5m, 6);
});

test("no presence at all gives zeros", () => {
  const live = summarizeLive(base);
  assert.deepEqual(live, { onlineUsers: 0, activeSessions: 0, guestsActive5m: 0, active5m: 0, feed: [] });
});

test("the feed is newest first, at most 30, without heartbeats or identities", () => {
  const batches = [
    { actorId: "secret", platform: "ios", receivedAtMs: 1000, events: [{ n: "heartbeat" }, { n: "login" }] },
    { actorId: "secret", platform: "web", receivedAtMs: 2000, events: Array.from({ length: 40 }, () => ({ n: "listing_view" })) },
  ];
  const live = summarizeLive({ ...base, batches });
  assert.equal(live.feed.length, 30);
  assert.deepEqual(live.feed[0], { atMs: 2000, name: "listing_view", category: "listings", platform: "web" });
  assert.equal(JSON.stringify(live).includes("secret"), false);
  const small = summarizeLive({ ...base, batches: [batches[0]] });
  assert.deepEqual(small.feed, [{ atMs: 1000, name: "login", category: "account", platform: "ios" }]);
});

test("a connection older than a day is a leftover, not a person online", () => {
  const now = Date.UTC(2026, 11, 24, 10);
  const live = summarizeLive({
    ...base,
    nowMs: now,
    presence: {
      gone: { a: { platform: "web", startedAt: now - 25 * 3_600_000 } },
      here: { a: { platform: "web", startedAt: now - 60_000 }, b: { platform: "web", startedAt: now - 25 * 3_600_000 } },
    },
  });
  assert.equal(live.onlineUsers, 1);
  assert.equal(live.activeSessions, 1);
});
