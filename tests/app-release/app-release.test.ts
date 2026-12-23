import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRelease, formatSize, androidLabel } from "../../lib/app-release/core";

const BASE = "https://downloads.bratshocar.com";

const valid = {
  versionName: "1.0.0",
  versionCode: 94,
  sizeBytes: 209715200,
  publishedAt: "2026-12-23T20:00:00Z",
  minSdk: 24,
  sha256: "a".repeat(64),
  apkUrl: `${BASE}/android/v94/app-release.apk`,
  notes: ["تحسينات"],
};

test("يقبل بيان إصدار صحيحاً", () => {
  assert.deepEqual(parseRelease(valid, BASE), valid);
});

test("يرفض رابطاً خارج نطاق التنزيل الرسمي", () => {
  const evil = [
    "https://evil.example/android/app-release.apk",
    "https://downloads.bratshocar.com.evil.example/android/a.apk",
    "http://downloads.bratshocar.com/android/a.apk",
    `${BASE}/other/a.apk`,
    `${BASE}/android/a.exe`,
    `${BASE}/android/../secret.apk`,
  ];
  for (const apkUrl of evil) assert.equal(parseRelease({ ...valid, apkUrl }, BASE), null, apkUrl);
});

test("يرفض الحقول الناقصة أو الفاسدة", () => {
  assert.equal(parseRelease(null, BASE), null);
  assert.equal(parseRelease({ ...valid, versionCode: "94" }, BASE), null);
  assert.equal(parseRelease({ ...valid, sizeBytes: 0 }, BASE), null);
  assert.equal(parseRelease({ ...valid, sha256: "xyz" }, BASE), null);
  assert.equal(parseRelease({ ...valid, publishedAt: "أمس" }, BASE), null);
});

test("الملاحظات اختيارية وتُنظّف", () => {
  assert.deepEqual(parseRelease({ ...valid, notes: undefined }, BASE)?.notes, []);
  assert.deepEqual(parseRelease({ ...valid, notes: ["أ", 5, ""] }, BASE)?.notes, ["أ"]);
});

test("تنسيق الحجم وإصدار أندرويد", () => {
  assert.equal(formatSize(209715200), "200 م.ب");
  assert.equal(androidLabel(24), "Android 7.0 أو أحدث");
  assert.equal(androidLabel(99), "Android (API 99) أو أحدث");
});
