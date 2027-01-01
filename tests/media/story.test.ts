import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ITEM_EDGE, MAX_ITEM_SCALE, STORY_COLORS, STORY_COLOR_NAMES, STORY_LABELS, changeItem, hitItem, layItem, newItem, wrapText,
} from "../../lib/media/story-items";
import { coversAll, firstRange, moveRange, videoTime } from "../../lib/media/video-range";
import { StorySession } from "../../lib/stories/upload-session";

interface Draft {
  id: string;
  file: Blob;
}
type Media = { id: string };
class Session extends StorySession<Draft, Media> {}

/** كل حرف عرضه نصف الحجم. */
const measure = (t: string, size: number) => Array.from(t).length * size * 0.5;

test("العنصر لا يخرج من الصورة ولا يتجاوز حدود الحجم", () => {
  const i = changeItem(newItem(1, "text", "نص"), { x: 2, y: -1, scale: 99 });
  assert.deepEqual([i.x, i.y, i.scale], [1 - ITEM_EDGE, ITEM_EDGE, MAX_ITEM_SCALE]);
  assert.equal(STORY_COLORS.length, STORY_COLOR_NAMES.length);
});

test("النص الطويل يلتف داخل 760، والكلمة الأطول من السطر تُقسم", () => {
  const long = wrapText("سيارة نظيفة جداً بحالة الوكالة للبيع بسعر مناسب", 70, 760, measure);
  assert.ok(long.length > 1);
  assert.equal(long.join(" "), "سيارة نظيفة جداً بحالة الوكالة للبيع بسعر مناسب");
  const word = wrapText("x".repeat(60), 70, 760, measure);
  assert.ok(word.every((l) => measure(l, 70) <= 760));
  assert.equal(word.join(""), "x".repeat(60));
  assert.deepEqual(wrapText("أ\nب", 70, 760, measure), ["أ", "ب"]);
});

test("ألوان العبارة والخلفية مقروءة", () => {
  assert.equal(layItem(newItem(1, "sticker", STORY_LABELS[0], { color: 0 }), measure).ink, STORY_COLORS[1]);
  assert.equal(layItem(newItem(1, "sticker", STORY_LABELS[0], { color: 2 }), measure).ink, STORY_COLORS[0]);
  assert.equal(layItem(newItem(1, "text", "نص", { color: 4, boxed: true }), measure).ink, STORY_COLORS[1]);
  assert.equal(layItem(newItem(1, "sticker", "🔥"), measure).box, null);
});

test("اللمس يصيب الأعلى، ويتبع التدوير", () => {
  const a = newItem(1, "text", "aaaaaaaaaa");
  const b = newItem(2, "sticker", "🔥");
  assert.equal(hitItem([a, b], 500, 889, 1000, 1778, measure)?.id, 2);
  assert.equal(hitItem([b, a], 500, 889, 1000, 1778, measure)?.id, 1);
  assert.equal(hitItem([a], 660, 889, 1000, 1778, measure)?.id, 1);
  const turned = changeItem(a, { turn: Math.PI / 2 });
  assert.equal(hitItem([turned], 660, 889, 1000, 1778, measure), null);
  assert.equal(hitItem([turned], 500, 1049, 1000, 1778, measure)?.id, 1);
});

test("مدى الفيديو: لا يتجاوز الحد ولا يقل عن الأدنى", () => {
  const o = { min: 1000, max: 30000, total: 90000 };
  const first = firstRange(90000, 30000);
  assert.deepEqual(first, { start: 0, end: 30000 });
  assert.deepEqual(moveRange(first, 0, 40000, o), { start: 10000, end: 40000 });
  assert.deepEqual(moveRange(first, 89900, 30000, o), { start: 89000, end: 90000 });
  assert.deepEqual(moveRange(first, 0, 200, o), { start: 0, end: 1000 });
  assert.deepEqual(moveRange({ start: 0, end: 500 }, 0, 100, { ...o, total: 500 }), { start: 0, end: 500 });
  assert.equal(coversAll(firstRange(12000, 30000), 12000), true);
  assert.equal(videoTime(67500), "1:07.5");
});

const drafts = [1, 2, 3, 4, 5].map((n) => ({ id: `${n}`, file: new Blob([`${n}`]) }));
const media = (d: Draft): Media => ({ id: d.id });

async function broken(session: Session) {
  await assert.rejects(
    session.send(drafts, async (d, _, track) => {
      track(`p${d.id}`);
      if (d.id === "3") throw new Error("network");
      return media(d);
    })
  );
}

test("انقطاع الشبكة عند الصورة 3: إعادة المحاولة ترفع 3 و4 و5 فقط وبالترتيب", async () => {
  const s = new Session();
  await broken(s);
  const sent: string[] = [];
  const out = await s.send(drafts, async (d, _, track) => {
    track(`q${d.id}`);
    sent.push(d.id);
    return media(d);
  });
  assert.deepEqual(sent, ["3", "4", "5"]);
  assert.deepEqual(out.map((m) => m.id), ["1", "2", "3", "4", "5"]);
  s.published = true;
  const gone: string[] = [];
  await s.discard(async () => true, async (p) => gone.push(p));
  assert.deepEqual(gone, ["p3"], "الملف الذي لم يكتمل فقط");
});

test("الترتيب بعد الفشل لا يعيد الرفع، والمحذوف يُنظَّف", async () => {
  const s = new Session();
  await s.send(drafts, async (d, _, track) => (track(`p${d.id}`), media(d)));
  const out = await s.send([drafts[4], drafts[0]], async () => assert.fail("رُفع من قبل"));
  assert.deepEqual(out.map((m) => m.id), ["5", "1"]);
  s.published = true;
  const gone: string[] = [];
  await s.discard(async () => true, async (p) => gone.push(p));
  assert.deepEqual(gone, ["p2", "p3", "p4"]);
});

test("إغلاق دون نشر يحذف ما رُفع؛ وإن لم يُعرف هل حُفظت القصة تبقى ملفاتها", async () => {
  const closed = new Session();
  await broken(closed);
  const gone: string[] = [];
  await closed.discard(async () => assert.fail("لم تبدأ الكتابة"), async (p) => gone.push(p));
  assert.deepEqual(gone, ["p1", "p2", "p3"]);

  for (const [answer, left] of [[async () => false, 0], [async () => true, 5], [async () => Promise.reject(new Error("offline")), 5]] as const) {
    const s = new Session();
    await s.send(drafts, async (d, _, track) => (track(`p${d.id}`), media(d)));
    s.saving = true;
    let n = 5;
    await s.discard(answer as () => Promise<boolean>, async () => n--);
    assert.equal(n, left);
  }
});
