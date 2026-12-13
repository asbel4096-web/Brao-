const test = require("node:test");
const assert = require("node:assert/strict");
const w = require("../../.reels-unit-build/watch.js");

const item = (over = {}) => ({
  reelId: "r1",
  owner: { uid: "u1", name: "سالم", photoURL: null, verified: false },
  caption: "سيارة جميلة",
  hashtags: [],
  counts: { likes: 0, comments: 0, saves: 0, shares: 0, views: 0 },
  playback: {
    base: "https://media.bratshocar.com/r1/",
    expiresAt: 1000,
    files: { mp4: { "720p": "720p.mp4" }, poster: "poster.jpg", thumb: "thumb.jpg" },
  },
  status: "ready",
  listing: null,
  ...over,
});

test("isReelId table", () => {
  const cases = [
    ["r1", true],
    ["A_b-9", true],
    ["a".repeat(64), true],
    ["a".repeat(65), false],
    ["", false],
    ["__x__", false],
    ["a/b", false],
    ["a b", false],
    [null, false],
    [5, false],
    [undefined, false],
  ];
  for (const [v, ok] of cases) assert.equal(w.isReelId(v), ok, String(v));
});

test("isWatchable refuses testersOnly and non-ready items, and visibleComments drops hidden ones", () => {
  assert.equal(w.isWatchable(item()), true);
  assert.equal(w.isWatchable(item({ testersOnly: true })), false);
  assert.equal(w.isWatchable(item({ status: "processing" })), false);
  assert.equal(w.isWatchable(item({ playback: null })), false);
  assert.equal(w.isWatchable(null), false);
  assert.equal(w.isWatchable(undefined), false);
  const list = [{ id: 1 }, { id: 2, hidden: true }, { id: 3, hidden: false }];
  assert.deepEqual(w.visibleComments(list).map((c) => c.id), [1, 3]);
});

test("watchMeta titles, the 160-code-point cut and its fallback", () => {
  const url = "https://www.bratshocar.com";
  const m = w.watchMeta(item(), url);
  assert.equal(m.title, "سالم على براتشو كار");
  assert.equal(m.description, "سيارة جميلة");
  assert.equal(m.image, "https://media.bratshocar.com/r1/poster.jpg");
  assert.equal(m.url, "https://www.bratshocar.com/reels/watch/r1");
  const noName = w.watchMeta(item({ owner: { uid: "u", name: "", photoURL: null, verified: false }, caption: "" }), url);
  assert.equal(noName.title, "ريلز على براتشو كار");
  assert.equal(noName.description, "شاهد هذا الريلز على براتشو كار");
  const cut = (caption) => w.watchMeta(item({ caption }), url).description;
  assert.equal(cut("x".repeat(200)), "x".repeat(160));
  // The cut counts code points, so an emoji (two UTF-16 units) is never split into a lone surrogate.
  const car = "\u{1F697}";
  assert.equal(cut("a".repeat(159) + car + "b".repeat(10)), "a".repeat(159) + car);
  assert.equal(cut("a".repeat(158) + car + car + "b"), "a".repeat(158) + car + car);
  assert.equal(cut(car.repeat(200)), car.repeat(160));
  assert.equal(cut(car.repeat(160)), car.repeat(160), "160 code points are not cut");
  assert.equal(cut("سيارة " + car + " ".repeat(3) + "ج".repeat(170)), "سيارة " + car + "   " + "ج".repeat(150));
  assert.equal(w.watchMeta(item({ playback: null }), url).image, null);
});

test("androidIntentUrl exact string", () => {
  assert.equal(
    w.androidIntentUrl("r1", "https://www.bratshocar.com/reels/watch/r1"),
    "intent://www.bratshocar.com/reels/watch/r1#Intent;scheme=https;package=com.bratshocar.app;S.browser_fallback_url=https%3A%2F%2Fwww.bratshocar.com%2Freels%2Fwatch%2Fr1%3Fapp%3Dmissing;end",
  );
});

test("bestMp4 prefers 720p then 480p then 360p", () => {
  assert.equal(w.bestMp4({ "360p": "c", "480p": "b", "720p": "a" }), "a");
  assert.equal(w.bestMp4({ "360p": "c", "480p": "b" }), "b");
  assert.equal(w.bestMp4({ "360p": "c" }), "c");
  assert.equal(w.bestMp4({}), null);
});

test("needsRefresh at the margin", () => {
  assert.equal(w.needsRefresh(1_000_000, 1_000_000 - 300_001), false);
  assert.equal(w.needsRefresh(1_000_000, 1_000_000 - 300_000), true);
  assert.equal(w.needsRefresh(1_000_000, 2_000_000), true);
  assert.equal(w.needsRefresh(1_000_000, 900_000, 50_000), false);
});
