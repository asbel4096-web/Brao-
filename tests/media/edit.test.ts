import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_EDIT, clampEdit, geometryOf, isNeutral, isNoEdit, turnedSize, withContent, withFlip, withRatio, withTurn } from "../../lib/listing-image/core";
import { cropRatio, panCrop, zoomCrop, zoomOf } from "../../lib/media/geometry";

const W = 1600;
const H = 900;
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

test("بلا تعديل: النسبة وحدها والقص الكامل لا يعنيان تعديلاً", () => {
  assert.ok(isNoEdit(NO_EDIT));
  assert.ok(isNoEdit({ ...NO_EDIT, ratio: "4:3", crop: { x: 0, y: 0, w: 1, h: 1 } }));
  assert.ok(!isNoEdit({ ...NO_EDIT, flipH: true }));
  assert.ok(!isNoEdit({ ...NO_EDIT, crop: { x: 0.1, y: 0, w: 0.9, h: 1 } }));
  assert.ok(isNeutral({ ...NO_EDIT, flipH: true, rotate: 90 }));
  assert.ok(!isNeutral({ ...NO_EDIT, brightness: 1 }));
});

test("clampEdit يحفظ القص والقلب", () => {
  const e = withRatio({ ...NO_EDIT, flipV: true }, "1:1", W, H);
  assert.deepEqual(geometryOf(clampEdit({ ...e, brightness: 99 })), geometryOf(e));
});

test("اختيار نسبة ثم العودة إلى الصورة كاملة", () => {
  const e = withRatio(NO_EDIT, "1:1", W, H);
  close(cropRatio(e.crop!, W, H), 1);
  assert.equal(withRatio(e, null, W, H).crop, null);
  assert.equal(withRatio(NO_EDIT, "x", W, H).ratio, null);
});

test("التدوير يبقي النسبة المختارة والتكبير، وأربع مرات تعيد الأصل", () => {
  let e = withRatio(NO_EDIT, "4:3", W, H);
  e = { ...e, crop: panCrop(zoomCrop(e.crop!, 2, 0.5, 0.5, W, H), 0.3, 0.2) };
  const t = withTurn(e, 1, W, H);
  assert.equal(t.rotate, 90);
  assert.deepEqual(turnedSize(t, W, H), { w: H, h: W });
  close(cropRatio(t.crop!, H, W), 4 / 3);
  close(zoomOf(t.crop!, H, W), 2);
  const free = { ...NO_EDIT, crop: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } };
  let r = free;
  for (let i = 0; i < 4; i++) r = withTurn(r, 1, W, H) as typeof free;
  assert.equal(r.rotate, 0);
  (["x", "y", "w", "h"] as const).forEach((k) => close(r.crop[k], free.crop[k]));
  assert.equal(withTurn(NO_EDIT, -1, W, H).rotate, 270);
});

test("القلب مرتين يعيد الأصل", () => {
  const e = { ...NO_EDIT, crop: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } };
  const once = withFlip(e, true, false);
  assert.ok(once.flipH);
  close(once.crop!.x, 0.6);
  const twice = withFlip(once, true, false);
  assert.ok(!twice.flipH);
  close(twice.crop!.x, 0.1);
});

test("إزالة الفراغات تبقى داخل المحتوى وبالنسبة المختارة", () => {
  const content = { x: 0.2, y: 0.1, w: 0.6, h: 0.8 };
  assert.deepEqual(withContent(NO_EDIT, content, W, H).crop, content);
  const c = withContent(withRatio(NO_EDIT, "1:1", W, H), content, W, H).crop!;
  close(cropRatio(c, W, H), 1);
  assert.ok(c.x >= 0.2 - 1e-9 && c.y >= 0.1 - 1e-9 && c.x + c.w <= 0.8 + 1e-9 && c.y + c.h <= 0.9 + 1e-9);
});
