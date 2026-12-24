import { test } from "node:test";
import assert from "node:assert/strict";
import { createPresence, type PresencePort } from "../../lib/analytics/presence-controller";

const tick = () => new Promise((r) => setImmediate(r));

function fake() {
  const log: string[] = [];
  let listener: (c: boolean) => void = () => {};
  const port: PresencePort = {
    onConnected: (l) => {
      listener = l;
      return () => {
        listener = () => {};
      };
    },
    add: async (uid) => void log.push(`add ${uid}`),
    goOnline: () => void log.push("online"),
    goOffline: () => void log.push("offline"),
  };
  return { port, log, connect: (c: boolean) => listener(c) };
}

test("adds a connection when connected, and again after a reconnect", async () => {
  const f = fake();
  const p = createPresence(f.port);
  p.start("u1");
  f.connect(true);
  f.connect(false);
  f.connect(true);
  await tick();
  assert.deepEqual(f.log, ["online", "add u1", "add u1"]);
});

test("starting twice for one user does nothing more; stop goes offline", async () => {
  const f = fake();
  const p = createPresence(f.port);
  p.start("u1");
  p.start("u1");
  p.stop();
  p.stop();
  f.connect(true);
  assert.deepEqual(f.log, ["online", "offline"]);
});

test("a different user goes offline first", () => {
  const f = fake();
  const p = createPresence(f.port);
  p.start("u1");
  p.start("u2");
  assert.deepEqual(f.log, ["online", "offline", "online"]);
});
