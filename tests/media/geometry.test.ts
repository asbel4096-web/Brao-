import { test } from "node:test";
import assert from "node:assert/strict";
import * as g from "../../lib/media/geometry";

const near = (a: g.Crop, b: g.Crop) =>
  (["x", "y", "w", "h"] as const).forEach((k) => assert.ok(Math.abs(a[k] - b[k]) < 1e-6, `${k}: ${a[k]} ≠ ${b[k]}`));

test("fitCrop: أكبر إطار بالنسبة، في المنتصف أو قرب النقطة", () => {
  near(g.fitCrop(1600, 900, 4 / 3), { x: 0.125, y: 0, w: 0.75, h: 1 });
  near(g.fitCrop(900, 1600, 1), { x: 0, y: 0.21875, w: 1, h: 0.5625 });
  near(g.fitCrop(1600, 900, 4 / 3, 1, 0.5), { x: 0.25, y: 0, w: 0.75, h: 1 });
  near(g.fitCrop(1200, 900, 4 / 3), g.WHOLE);
});

test("panCrop: يتبع السحب ولا يخرج من الصورة", () => {
  const c = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };
  near(g.panCrop(c, 0.2, -0.1), { x: 0.15, y: 0.3, w: 0.5, h: 0.5 });
  near(g.panCrop(c, 9, 9), { x: 0, y: 0, w: 0.5, h: 0.5 });
  near(g.panCrop(c, -9, -9), { x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
});

test("zoomCrop: يثبّت النقطة، ويبقي النسبة، وحدّه 1..5", () => {
  const base = g.fitCrop(1600, 900, 4 / 3);
  const c = g.zoomCrop(base, 2, 0, 0, 1600, 900);
  near(c, { x: 0.125, y: 0, w: 0.375, h: 0.5 });
  assert.ok(Math.abs(g.cropRatio(c, 1600, 900) - 4 / 3) < 1e-9);
  assert.ok(Math.abs(g.zoomOf(c, 1600, 900) - 2) < 1e-9);
  assert.ok(Math.abs(g.zoomOf(g.zoomCrop(base, 99, 0.5, 0.5, 1600, 900), 1600, 900) - g.MAX_ZOOM) < 1e-9);
  near(g.zoomCrop(c, 0.1, 0.5, 0.5, 1600, 900), { x: 0, y: 0, w: 0.75, h: 1 });
});

test("turnCrop و flipCrop: القص يتبع محتواه", () => {
  const c = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 };
  near(g.turnCrop(c, 1), { x: 0.4, y: 0.1, w: 0.4, h: 0.3 });
  near(g.turnCrop(g.turnCrop(c, 1), 3), c);
  near(g.turnCrop(c, 4), c);
  near(g.flipCrop(c, true, false), { x: 0.6, y: 0.2, w: 0.3, h: 0.4 });
  near(g.flipCrop(c, false, true), { x: 0.1, y: 0.4, w: 0.3, h: 0.4 });
});

test("cropPixels: داخل الصورة ولا يقل عن بكسل", () => {
  assert.deepEqual(g.cropPixels(null, 300, 200), { x: 0, y: 0, w: 300, h: 200 });
  assert.deepEqual(g.cropPixels({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, 301, 201), { x: 150, y: 100, w: 151, h: 101 });
  assert.deepEqual(g.cropPixels({ x: 0.9, y: 0.9, w: 0.1, h: 0.1 }, 2, 2), { x: 1, y: 1, w: 1, h: 1 });
});

function picture(w: number, h: number, box: [number, number, number, number], edge = 255) {
  const d = new Uint8ClampedArray(w * h * 4).fill(edge);
  for (let y = box[1]; y < box[3]; y++)
    for (let x = box[0]; x < box[2]; x++) d.set([(x * 37) % 200, (y * 53) % 200, 40, 255], (y * w + x) * 4);
  return d;
}

test("findContent: يزيل الحواف الفارغة فقط", () => {
  near(g.findContent(picture(100, 100, [10, 20, 90, 80]), 100, 100)!, { x: 0.1, y: 0.2, w: 0.8, h: 0.6 });
  near(g.findContent(picture(100, 100, [0, 25, 100, 75], 0), 100, 100)!, { x: 0, y: 0.25, w: 1, h: 0.5 });
  assert.equal(g.findContent(picture(100, 100, [0, 0, 100, 100]), 100, 100), null);
  assert.equal(g.findContent(picture(100, 100, [0, 0, 0, 0]), 100, 100), null); // لون واحد
});

test("السجل: السحب خطوة واحدة، والتعديل بعد التراجع يمحو الإعادة", () => {
  let h = g.startHistory(0);
  h = g.pushHistory(h, 1, "pan");
  h = g.pushHistory(h, 2, "pan");
  h = g.endGesture(h);
  h = g.pushHistory(h, 3, "pan");
  assert.deepEqual(h.past, [0, 2]);
  h = g.undo(h);
  assert.equal(h.now, 2);
  assert.equal(g.redo(h).now, 3);
  h = g.pushHistory(h, 9);
  assert.deepEqual(h.future, []);
  assert.equal(g.undo(g.undo(g.undo(h))).now, 0);
});
