import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NO_EDIT,
  applyAdjustments,
  autoEdit,
  chooseFit,
  clampEdit,
  hasSiteStamp,
  isNoEdit,
  isOptimizableSrc,
  outputSize,
} from "../../lib/listing-image/core";

const BOX = 4 / 3;

test("chooseFit: يقص فقط عندما يكون القص طفيفاً", () => {
  assert.equal(chooseFit(1600, 1200, BOX), "cover"); // 4:3
  assert.equal(chooseFit(1500, 1000, BOX), "cover"); // 3:2
  assert.equal(chooseFit(1000, 1000, BOX), "contain"); // 1:1
  assert.equal(chooseFit(1920, 1080, BOX), "contain"); // 16:9
  assert.equal(chooseFit(1080, 1920, BOX), "contain"); // 9:16
  assert.equal(chooseFit(4000, 1000, BOX), "contain"); // بانوراما
  assert.equal(chooseFit(800, 2400, BOX), "contain"); // طويلة
  assert.equal(chooseFit(0, 0, BOX), "contain"); // أبعاد مجهولة: لا قص
});

test("outputSize: يحافظ على النسبة ولا يكبّر", () => {
  assert.deepEqual(outputSize(4000, 3000), { width: 1920, height: 1440 });
  assert.deepEqual(outputSize(1080, 1920), { width: 1080, height: 1920 });
  assert.deepEqual(outputSize(640, 480), { width: 640, height: 480 });
  assert.deepEqual(outputSize(8000, 2000), { width: 2560, height: 640 }); // بانوراما
  assert.deepEqual(outputSize(4000, 3000, 2400), { width: 2400, height: 1800 }); // من لوحة الإدارة
  assert.deepEqual(outputSize(8000, 2000, 1000), { width: 1000, height: 250 });
  assert.deepEqual(outputSize(640, 480, 2400), { width: 640, height: 480 });
});

test("clampEdit: حدود تمنع التعديل المضلّل", () => {
  const e = clampEdit({ ...NO_EDIT, brightness: 500, contrast: -500, saturation: 90, sharpness: -3, rotate: 450 as never });
  assert.equal(e.brightness, 30);
  assert.equal(e.contrast, -30);
  assert.equal(e.saturation, 15);
  assert.equal(e.sharpness, 0);
  assert.equal(e.rotate, 90);
});

function pixels(list: [number, number, number][]): Uint8ClampedArray {
  return Uint8ClampedArray.from(list.flatMap(([r, g, b]) => [r, g, b, 255]));
}

function hue(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return 0;
  const h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

const CAR_COLORS: [number, number, number][] = [
  [180, 30, 40], // أحمر
  [25, 50, 110], // أزرق
  [200, 160, 40], // ذهبي
  [30, 90, 60], // أخضر
  [240, 240, 238], // أبيض
  [20, 20, 22], // أسود
];

test("applyAdjustments: التعديل الفارغ لا يغيّر أي بكسل", () => {
  const data = pixels(CAR_COLORS);
  applyAdjustments(data, 6, 1, NO_EDIT);
  assert.deepEqual(data, pixels(CAR_COLORS));
});

test("applyAdjustments: أقصى الإضاءة والتشبع لا يغيّر صبغة لون السيارة", () => {
  const data = pixels(CAR_COLORS);
  applyAdjustments(data, 6, 1, {
    ...NO_EDIT,
    brightness: 30,
    contrast: 30,
    saturation: 15,
    shadows: 60,
  });
  CAR_COLORS.slice(0, 4).forEach(([r, g, b], i) => {
    const after = hue(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    assert.ok(Math.abs(after - hue(r, g, b)) <= 3, `hue ${hue(r, g, b)} -> ${after}`);
  });
});

test("applyAdjustments: تقليل التشويش يُبقي الخدش الواضح", () => {
  // صورة 5×5 رمادية وفيها خط فاتح (خدش) في العمود الأوسط.
  const list: [number, number, number][] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 5; x++) list.push(x === 2 ? [190, 190, 190] : [90, 90, 90]);
  const data = pixels(list);
  applyAdjustments(data, 5, 5, { ...NO_EDIT, denoise: 100 });
  assert.equal(data[(2 * 5 + 2) * 4], 190);
  assert.equal(data[(2 * 5 + 1) * 4], 90);
});

test("applyAdjustments: الحدّة تزيد تباين الحواف", () => {
  const data = pixels([[100, 100, 100], [100, 100, 100], [140, 140, 140]]);
  applyAdjustments(data, 3, 1, { ...NO_EDIT, sharpness: 100 });
  assert.ok(data[4] < 100);
  assert.ok(data[8] > 140);
});

test("autoEdit: ترفع الصورة المظلمة ولا تلمس المتوازنة تقريباً", () => {
  const dark = pixels(Array.from({ length: 100 }, (_, i) => [i % 60, i % 60, i % 60] as [number, number, number]));
  const d = autoEdit(dark);
  assert.ok(d.shadows > 0);
  assert.ok(d.denoise > 0);
  assert.ok(d.saturation <= 6);
  const good = pixels(Array.from({ length: 256 }, (_, i) => [i, i, i] as [number, number, number]));
  const g = autoEdit(good);
  assert.equal(g.shadows, 0);
  assert.equal(g.denoise, 0);
  assert.equal(g.rotate, 0);
});

test("isNoEdit", () => {
  assert.equal(isNoEdit(NO_EDIT), true);
  assert.equal(isNoEdit({ ...NO_EDIT, rotate: 90 }), false);
});

test("hasSiteStamp: نفس قاعدة التطبيق", () => {
  const base = "https://firebasestorage.googleapis.com/v0/b/x/o/listing-images%2Fu1%2F";
  assert.equal(hasSiteStamp(`${base}1790000000000-1-car.jpg?alt=media`), true);
  assert.equal(hasSiteStamp(`${base}1600000000000-1-car.jpg?alt=media`), false);
  assert.equal(hasSiteStamp(`${base}402c629f-7a0d-4859-801b-4696a4a45d17.jpg?alt=media`), false);
  assert.equal(hasSiteStamp("not a url"), false);
});

test("isOptimizableSrc: نطاقات next.config فقط", () => {
  assert.equal(isOptimizableSrc("https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg"), true);
  assert.equal(isOptimizableSrc("https://example.com/a.jpg"), false);
  assert.equal(isOptimizableSrc("blob:https://x/1"), false);
  assert.equal(isOptimizableSrc("/icons/car-card.svg"), false);
});

test("autoEdit: لا تجعل الصورة المظلمة المشوّشة أغمق", () => {
  // التحليل يجري على مصغّرة (التشويش مُتوسَّط) والتطبيق على البكسلات المشوّشة.
  const smooth = pixels(Array.from({ length: 400 }, () => [26, 26, 26] as [number, number, number]));
  const noisy = pixels(
    Array.from({ length: 400 }, (_, i) => {
      const v = (i * 7) % 53; // متوسط 26
      return [v, v, v] as [number, number, number];
    })
  );
  const mean = (d: Uint8ClampedArray) => d.reduce((s, v, i) => (i % 4 === 0 ? s + v : s), 0) / 400;
  const before = mean(noisy);
  applyAdjustments(noisy, 20, 20, autoEdit(smooth));
  assert.ok(mean(noisy) > before * 1.2, `${before} -> ${mean(noisy)}`);
});
