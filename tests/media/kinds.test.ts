import { test } from "node:test";
import assert from "node:assert/strict";
import { KINDS, MEDIA_KINDS, checkRatios, kindOfCategory, parseRatio, readRatios, resolveKind } from "../../lib/media/kinds";

test("النسب الافتراضية كما طلبها المالك", () => {
  const want = {
    listing: "4:3", property: "4:3", electronics: "4:3", parts: "1:1", logo: "1:1", cover: "16:9",
    avatar: "1:1", story: "9:16", reel: "9:16", post: "1:1", banner: "16:9",
  };
  for (const [k, r] of Object.entries(want)) assert.equal(KINDS[k as keyof typeof want].ratio, r);
  for (const k of MEDIA_KINDS) assert.notEqual(parseRatio(KINDS[k].ratio), null);
});

test("القص اختياري لصور الإعلانات وثابت للشعار والغلاف والصورة الشخصية", () => {
  for (const k of ["listing", "property", "electronics", "parts", "service", "post"] as const) assert.equal(KINDS[k].locked, false);
  for (const k of ["logo", "cover", "avatar", "story", "reel"] as const) assert.equal(KINDS[k].locked, true);
});

test("parseRatio: يرفض الصيغ الخاطئة والنسب المتطرفة", () => {
  assert.equal(parseRatio("4:3"), 4 / 3);
  for (const bad of ["", "4/3", "0:3", "3:0", "100:1", "1:9", 1.3, null, "4:3:2"]) assert.equal(parseRatio(bad), null);
});

test("الإعدادات: قيمة خاطئة لا تكسر شيئاً", () => {
  const s = readRatios({ ratios: { listing: "16:9", cover: "x", nope: "1:1" } });
  assert.deepEqual(s, { listing: "16:9" });
  assert.equal(resolveKind("listing", s).ratio, "16:9");
  assert.equal(resolveKind("cover", { cover: "x" }).ratio, "16:9");
  for (const bad of [null, undefined, 5, { ratios: "x" }, {}]) assert.deepEqual(readRatios(bad), {});
});

test("قسم قطع الغيار مربع وغيره 4:3", () => {
  assert.equal(kindOfCategory("car-parts"), "parts");
  assert.equal(kindOfCategory("cars"), "listing");
  assert.equal(kindOfCategory(""), "listing");
});

test("حفظ الإدارة: يرفض غير المعروف والخاطئ، ولا يخزّن الافتراضي", () => {
  assert.deepEqual(checkRatios({ listing: "16:9", cover: "16:9", parts: "4:3" }), { listing: "16:9", parts: "4:3" });
  for (const bad of [null, [], "x", { nope: "1:1" }, { listing: "1:99" }, { listing: 1 }, { toString: "1:1" }]) assert.equal(checkRatios(bad), null);
});
