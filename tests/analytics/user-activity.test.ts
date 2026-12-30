import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRows, userList, type Activity, type ActorInput, type Place, type Presence } from "../../lib/analytics/user-activity";

const NOW = Date.UTC(2026, 11, 29, 10, 0); // 12:00 in Tripoli
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const user = (uid: string, name = uid, lastSeenMs: number | null = null) => ({ uid, name, photo: null, lastSeenMs });
const rowsOf = (users: ReturnType<typeof user>[], actors: Record<string, ActorInput>, presence: Presence = null) =>
  buildRows({ users, actors: new Map(Object.entries(actors)), presence, nowMs: NOW });
const list = (rows: ReturnType<typeof rowsOf>, place: Place = "all", activity: Activity = "any", q = "", page = 1) =>
  userList(rows, { place, activity, q, page }, NOW);
const ids = (r: ReturnType<typeof list>) => r.rows.map((x) => x.uid).sort();

const people = rowsOf([user("app"), user("web"), user("both"), user("old", "old", NOW - 2 * HOUR), user("never")], {
  app: { platformSeenMs: { ios: NOW - HOUR } },
  web: { platformSeenMs: { web: NOW - 3 * DAY } },
  both: { platformSeenMs: { android: NOW - 40 * DAY, web: NOW - HOUR } },
});

test("places split members by where they were active", () => {
  assert.deepEqual(ids(list(people, "app")), ["app", "both"]);
  assert.deepEqual(ids(list(people, "web")), ["both", "web"]);
  assert.deepEqual(ids(list(people, "app_only")), ["app"]);
  assert.deepEqual(ids(list(people, "web_only")), ["web"]);
  assert.deepEqual(ids(list(people, "both")), ["both"]);
  assert.deepEqual(ids(list(people, "unknown")), ["never", "old"]);
  assert.deepEqual(list(people).places, { all: 5, app: 2, web: 2, app_only: 1, web_only: 1, both: 1, unknown: 2 });
});

test("activity is measured in the chosen place only", () => {
  assert.deepEqual(ids(list(people, "app", "today")), ["app"]);
  assert.deepEqual(ids(list(people, "app", "inactive")), ["both"]);
  assert.deepEqual(ids(list(people, "web", "today")), ["both"]);
  assert.deepEqual(ids(list(people, "web", "7d")), ["both", "web"]);
  assert.deepEqual(ids(list(people, "all", "today")), ["app", "both", "old"]);
  assert.deepEqual(ids(list(people, "all", "inactive")), ["never"]);
  assert.equal(list(people, "app").activities.inactive, 1);
});

test("today starts at midnight in Libya", () => {
  const midnight = Date.UTC(2026, 11, 28, 22, 0);
  const rows = rowsOf([user("in"), user("out")], {
    in: { platformSeenMs: { web: midnight } }, out: { platformSeenMs: { web: midnight - 1 } },
  });
  assert.deepEqual(ids(list(rows, "web", "today")), ["in"]);
});

test("a member online on several devices is one row, online in each place", () => {
  const [r] = rowsOf([user("u")], {}, { u: { a: { platform: "web" }, b: { platform: "web" }, c: { platform: "android", startedAt: NOW - HOUR } } });
  assert.deepEqual(r.app, { lastMs: NOW, online: true, platform: "android" });
  assert.deepEqual(r.web, { lastMs: NOW, online: true, platform: "web" });
});

test("a connection left over for more than a day is not online", () => {
  const [r] = rowsOf([user("u")], {}, { u: { a: { platform: "web", startedAt: NOW - 25 * HOUR } } });
  assert.equal(r.web, null);
});

test("the app is the latest of Android and iPhone", () => {
  const [r] = rowsOf([user("u")], { u: { platformSeenMs: { android: NOW - DAY, ios: NOW - HOUR } } });
  assert.deepEqual(r.app, { lastMs: NOW - HOUR, online: false, platform: "ios" });
});

test("a record without times per platform falls back to its last platform", () => {
  const [r] = rowsOf([user("u")], { u: { platform: "web", lastActiveAtMs: NOW - HOUR } });
  assert.equal(r.app, null);
  assert.equal(r.web?.lastMs, NOW - HOUR);
});

test("search ignores Arabic spelling differences", () => {
  const rows = rowsOf([user("1", "أحمد فاطمة"), user("2", "سالم")], {});
  assert.deepEqual(ids(list(rows, "all", "any", "احمد فاطمه")), ["1"]);
  assert.equal(list(rows, "all", "any", "احمد").places.all, 1);
});

test("online first, then the most recent; 50 a page, and a page past the end is the last one", () => {
  const users = Array.from({ length: 60 }, (_, i) => user(`u${i}`));
  const actors = Object.fromEntries(users.map((u, i) => [u.uid, { platformSeenMs: { web: NOW - (i + 1) * 1000 } }]));
  const rows = rowsOf(users, actors, { u59: { a: { platform: "web" } } });
  const first = list(rows);
  assert.deepEqual([first.rows.length, first.total, first.pages, first.rows[0].uid, first.rows[1].uid], [50, 60, 2, "u59", "u0"]);
  assert.deepEqual([list(rows, "all", "any", "", 9).page, list(rows, "all", "any", "", 9).rows.length], [2, 10]);
});
