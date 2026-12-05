const test = require("node:test");
const { equal, deepEqual, ok } = require("node:assert/strict");
const m = require("../../.unit-build/banners/track-client.js");

const REACH_KEY = "bratsho:banner-reach:v1";

/** In-memory stand-in for localStorage. */
function memStore() {
  const data = new Map();
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => {
      data.set(k, String(v));
    },
  };
}

/** Injected timer: records what is scheduled; fire() runs the oldest pending callback. */
function fakeTimer() {
  const t = { active: [], created: 0 };
  t.setTimer = (fn, ms) => {
    const h = { fn, ms };
    t.active.push(h);
    t.created++;
    return h;
  };
  t.clearTimer = (h) => {
    t.active = t.active.filter((x) => x !== h);
  };
  t.fire = () => t.active.shift().fn();
  return t;
}

const tick = () => new Promise((r) => setImmediate(r));
const ev = (b, t = "imp") => ({ b, t, p: "web_home" });

function mk(send, opts = {}) {
  const timer = fakeTimer();
  const q = new m.TrackQueue(send, {
    country: () => "LY",
    setTimer: timer.setTimer,
    clearTimer: timer.clearTimer,
    ...opts,
  });
  return { q, timer };
}

test("markFirst once per day", () => {
  const s = memStore();
  equal(m.markFirst(s, "a", "2026-12-05"), true);
  equal(m.markFirst(s, "a", "2026-12-05"), false);
  equal(m.markFirst(s, "b", "2026-12-05"), true);
  deepEqual(JSON.parse(s.data.get(REACH_KEY)), { day: "2026-12-05", ids: ["a", "b"] });
  equal(m.markFirst(s, "a", "2026-12-06"), true);
  deepEqual(JSON.parse(s.data.get(REACH_KEY)), { day: "2026-12-06", ids: ["a"] });
  s.data.set(REACH_KEY, "{not json");
  equal(m.markFirst(s, "a", "2026-12-06"), true);
  const throwing = {
    getItem() {
      throw new Error("denied");
    },
    setItem() {
      throw new Error("denied");
    },
  };
  equal(m.markFirst(throwing, "a", "2026-12-05"), false);
  const full = {
    getItem: () => null,
    setItem() {
      throw new Error("quota");
    },
  };
  equal(m.markFirst(full, "a", "2026-12-05"), false);
});

test("flush at 20", async () => {
  const sends = [];
  const { q } = mk(async (p) => {
    sends.push(p);
  });
  for (let i = 0; i < 19; i++) q.push(ev(`b${i}`));
  await tick();
  equal(sends.length, 0);
  q.push(ev("b19"));
  await tick();
  equal(sends.length, 1);
  equal(sends[0].events.length, 20);
  equal(q.size(), 0);
});

test("chunks", async () => {
  const sends = [];
  const { q } = mk(
    async (p) => {
      sends.push(p);
    },
    { flushAt: 1000 },
  );
  const pushed = [];
  for (let i = 0; i < 60; i++) {
    const e = ev(`b${i % 25}`, i % 7 === 0 ? "click" : "imp");
    pushed.push(e);
    q.push(e);
  }
  await q.flush();
  ok(sends.length > 1);
  for (const p of sends) {
    ok(p.events.length <= 50);
    ok(new Set(p.events.map((e) => e.b)).size <= 20);
  }
  const all = sends.flatMap((p) => p.events);
  equal(all.length, 60);
  ok(all.every((e, i) => e === pushed[i]));
  equal(q.size(), 0);

  // 60 events on 2 banners: the 50-event limit cuts the first chunk.
  const sends2 = [];
  const two = mk(
    async (p) => {
      sends2.push(p);
    },
    { flushAt: 1000 },
  );
  for (let i = 0; i < 60; i++) two.q.push(ev(`c${i % 2}`));
  await two.q.flush();
  deepEqual(
    sends2.map((p) => p.events.length),
    [50, 10],
  );
});

test("failure keeps 200", async () => {
  let fail = true;
  const sent = [];
  const { q, timer } = mk(async (p) => {
    if (fail) throw new Error("offline");
    sent.push(...p.events);
  });
  for (let i = 0; i < 250; i++) q.push(ev(`b${i}`));
  await tick();
  await q.flush();
  equal(q.size(), 200);
  equal(timer.active.length, 1); // still queued: the 30 s retry is armed
  fail = false;
  await q.flush();
  equal(q.size(), 0);
  deepEqual(
    sent.map((e) => e.b),
    Array.from({ length: 200 }, (_, i) => `b${i + 50}`),
  );
  equal(timer.active.length, 0);
});

test("payload", async () => {
  const sends = [];
  const send = async (p) => {
    sends.push(p);
  };
  const { q } = mk(send);
  q.push({ b: "a", t: "imp", p: "web_home", first: true });
  q.push(ev("a", "click"));
  await q.flush();
  deepEqual(sends[0], {
    v: 1,
    src: "web",
    country: "LY",
    events: [
      { b: "a", t: "imp", p: "web_home", first: true },
      { b: "a", t: "click", p: "web_home" },
    ],
  });
  const unknown = mk(send, { country: () => null });
  unknown.q.push(ev("a"));
  await unknown.q.flush();
  equal(sends[1].country, null);
  const broken = mk(send, {
    country: () => {
      throw new Error("x");
    },
  });
  broken.q.push(ev("a"));
  await broken.q.flush();
  equal(sends[2].country, null);
});

test("flush every 30 s only while events are queued", async () => {
  const sends = [];
  const { q, timer } = mk(async (p) => {
    sends.push(p);
  });
  equal(timer.active.length, 0);
  q.push(ev("a"));
  equal(timer.active.length, 1);
  equal(timer.active[0].ms, 30000);
  q.push(ev("b"));
  equal(timer.created, 1);
  equal(sends.length, 0);
  timer.fire();
  await tick();
  equal(sends.length, 1);
  deepEqual(
    sends[0].events.map((e) => e.b),
    ["a", "b"],
  );
  equal(timer.active.length, 0);
  await q.flush();
  equal(sends.length, 1);
  equal(timer.active.length, 0);
  equal(timer.created, 1);
});

test("staff roles", () => {
  equal(m.isStaffClaim("analytics"), true);
  equal(m.isStaffClaim("user"), false);
  equal(m.STAFF_ROLES.length, 9);
  deepEqual(
    [...m.STAFF_ROLES],
    [
      "super_admin",
      "admin",
      "moderator",
      "support",
      "analytics",
      "finance",
      "marketing",
      "content_editor",
      "campaign_manager",
    ],
  );
  for (const r of m.STAFF_ROLES) equal(m.isStaffClaim(r), true);
  equal(m.isStaffClaim(undefined), false);
  equal(m.isStaffClaim(null), false);
  equal(m.isStaffClaim(1), false);
  equal(m.isStaffClaim("dealer"), false);
});
