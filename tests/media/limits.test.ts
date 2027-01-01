import assert from "node:assert/strict";
import test from "node:test";
import { checkLimits, readSettings } from "../../lib/media/limits";
import { hasSizes } from "../../lib/media/sized";
import { parseError, reasonOf } from "../../lib/media-admin/errors";

test("readSettings keeps what is valid and drops the rest", () => {
  const s = readSettings({
    ratios: { listing: "1:1", nope: "1:1" },
    photos: { listing: { side: 1600, quality: 20, mb: 10.5 }, cover: { mb: 25 }, nope: { side: 1600 }, story: "x" },
    videos: { story: { seconds: 31, mb: 200, height: 540 }, reel: { seconds: 60, height: 700 } },
  });
  assert.deepEqual(s, {
    ratios: { listing: "1:1" },
    photos: { listing: { side: 1600 }, cover: { mb: 25 } },
    videos: { story: { mb: 200, height: 540 }, reel: { seconds: 60 } },
    appSizes: true,
  });
});

test("only an explicit false sends the app back to the originals", () => {
  assert.equal(readSettings({ appSizes: false }).appSizes, false);
  for (const appSizes of [true, null, 0, "false"]) assert.equal(readSettings({ appSizes }).appSizes, true);
});

test("public photos have sizes; private and expiring ones do not", () => {
  const at = (path: string) => `https://firebasestorage.googleapis.com/v0/b/b/o/${encodeURIComponent(path)}?alt=media`;
  for (const path of ["listing-images/l/a.jpg", "users/u/a.jpg", "users/u/service/a.jpg", "homepage/stories/a.jpg"]) assert.ok(hasSizes(at(path)), path);
  for (const path of ["stories/u/s/a.jpg", "chat-media/c/u/a.jpg", "private-docs/u/a.jpg", "users/u/reports/a.jpg", "users/u/part-searches/a.jpg"])
    assert.equal(hasSizes(at(path)), false, path);
  for (const src of ["/icons/car-card.svg", "blob:http://x/1", "https://example.com/a.jpg"]) assert.equal(hasSizes(src), false, src);
});

test("nothing saved, or garbage, means the usual values", () => {
  for (const data of [undefined, null, 5, "x", [], { photos: [], videos: null }])
    assert.deepEqual(readSettings(data), { ratios: {}, photos: {}, videos: {}, appSizes: true });
});

test("checkLimits refuses the whole form for one bad value", () => {
  assert.deepEqual(checkLimits({ photos: { logo: { side: 640, quality: null } }, videos: {} }), { photos: { logo: { side: 640 } }, videos: {} });
  for (const bad of [
    { photos: { logo: { side: 639 } }, videos: {} },
    { photos: { logo: { side: "900" } }, videos: {} },
    { photos: { logo: { colour: 1 } }, videos: {} },
    { photos: { nope: {} }, videos: {} },
    { photos: {}, videos: { story: { seconds: 40 } } },
    { photos: {} },
    { videos: {} },
    null,
  ]) assert.equal(checkLimits(bad), null, JSON.stringify(bad));
});

test("an error report carries only known words", () => {
  const good = { kind: "listing", media: "image", stage: "rejected", reason: "size", bytes: 12.4, platform: "android", version: "1.4.0+12" };
  assert.deepEqual(parseError({ ...good, uid: "u", name: "me.jpg" }), { ...good, bytes: 12 });
  assert.deepEqual(parseError({ ...good, kind: "x", bytes: -4, version: "<b>" }), { ...good, kind: "other", bytes: 0, version: "" });
  for (const bad of [null, "x", { ...good, stage: "toString" }, { ...good, reason: "x" }, { ...good, platform: "" }, { ...good, media: "pdf" }])
    assert.equal(parseError(bad), null);
});

test("reasonOf", () => {
  assert.equal(reasonOf({ code: "storage/unauthorized" }), "denied");
  assert.equal(reasonOf({ code: "storage/retry-limit-exceeded" }), "network");
  assert.equal(reasonOf(new Error("x")), "unknown");
  assert.equal(reasonOf(null), "unknown");
});
