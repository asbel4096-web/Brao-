// The desk of the shop: pressing «+» and «−», the form of a part, and where the shop stands.
import test from "node:test";
import assert from "node:assert/strict";
import { Counter, carYears, deskNote, emptyItem, fieldError, gather, itemForm, itemPayload, itemProblems, parseReview } from "../../lib/parts-stores/desk";
import { LIMITS, parseItem, parseShop, type PartsItem, type PartsShop } from "../../lib/parts-stores/core";

const tick = (ms = 30) => new Promise((done) => setTimeout(done, ms));
/** The count on the server; another phone may change it too. */
const server = (quantity: number) => {
  const s = { quantity, sent: [] as number[], fail: false, hold: null as Promise<void> | null, send: async (delta: number) => {
    s.sent.push(delta);
    await s.hold;
    if (s.fail) throw new Error("offline");
    return (s.quantity = Math.max(0, s.quantity + delta));
  } };
  return s;
};

test("presses close together are one change, added to what the server has now", async () => {
  const s = server(5), c = new Counter(5, s.send, () => {}, () => {}, 5);
  c.press(-1); c.press(-1); c.press(-1);
  assert.equal(c.shown, 2);
  s.quantity = 4; // another phone sold one
  await tick();
  assert.deepEqual(s.sent, [-3]);
  assert.equal(c.shown, 1);
});
test("a press while one is on its way waits for it", async () => {
  const s = server(5), c = new Counter(5, s.send, () => {}, () => {}, 5);
  let go = () => {};
  s.hold = new Promise((done) => (go = done));
  c.press(1);
  await tick(15);
  c.press(1);
  await tick(15);
  assert.deepEqual(s.sent, [1]);
  assert.equal(c.shown, 7);
  go();
  await tick();
  assert.deepEqual(s.sent, [1, 1]);
  assert.equal(c.shown, 7);
});
test("a failed change shows the old count and says so; nothing goes under zero or over the limit", async () => {
  const s = server(1), errors: unknown[] = [], c = new Counter(1, s.send, () => {}, (e) => errors.push(e), 5);
  s.fail = true;
  c.press(-1); c.press(-1);
  assert.equal(c.shown, 0);
  await tick();
  assert.deepEqual(s.sent, [-1]);
  assert.equal(c.shown, 1);
  assert.equal(errors.length, 1);
  const top = new Counter(LIMITS.quantity, s.send, () => {}, () => {}, 5);
  top.press(1);
  assert.equal(top.shown, LIMITS.quantity);
});
test("a lost answer: the count is read again, so the same press is not made twice", async () => {
  let asked = 0;
  const c = new Counter(5, async () => { throw new Error("lost"); }, () => {}, () => {}, 5, async () => (asked++, 4));
  c.press(-1);
  await tick();
  assert.deepEqual([c.shown, c.busy, asked], [4, false, 1]);
  const off = new Counter(5, async () => { throw new Error("lost"); }, () => {}, () => {}, 5, async () => { throw new Error("offline"); });
  off.press(-1);
  await tick();
  assert.deepEqual([off.shown, off.busy], [5, false]);
});
test("leaving the page sends what was pressed", async () => {
  const s = server(5), c = new Counter(5, s.send, () => {}, () => {}, 10_000);
  c.press(2);
  c.flush();
  assert.deepEqual(s.sent, [2]);
});

const ITEM = parseItem("11111111-1111-4111-8111-111111111111", {
  ownerId: "s", name: "فحمات", categoryId: "brakes", condition: "used", price: 85.5, partNumber: "04465", cars: [{ brandId: "toyota", modelId: "camry", model: null, from: 2015, to: 2020 }],
  images: ["https://x/1.jpg"], revision: 4, shown: true,
}) as PartsItem;
const OWN = { quantity: 3, sku: "A1", shelf: "رف", stockVersion: 7 };
test("the form of a part keeps everything; a copy starts without count and code", () => {
  const f = itemForm(ITEM, OWN, false);
  assert.deepEqual(itemPayload(f, {}), {
    name: "فحمات", categoryId: "brakes", condition: "used", originality: null, partNumber: "04465", maker: null, cars: ITEM.cars, universal: false, price: 85.5,
    images: ["https://x/1.jpg"], description: null, hidden: false, quantity: 3, sku: "A1", shelf: "رف",
  });
  const copy = itemPayload(itemForm(ITEM, OWN, true), {});
  assert.deepEqual([copy.quantity, copy.sku, copy.shelf, copy.images], [0, null, "رف", []], "the photos belong to the first part and go when it goes");
});
test("numbers typed in Arabic are read, photos of this device become links, and every car means no list", () => {
  const f = { ...emptyItem(), name: " فلتر ", categoryId: "engine", condition: "new", quantity: "١٢", price: "٨٥٫٥", images: ["local:1"], universal: true, cars: ITEM.cars };
  assert.deepEqual(itemProblems(f), {});
  const p = itemPayload(f, { "local:1": "https://x/2.jpg" });
  assert.deepEqual([p.name, p.quantity, p.price, p.images, p.cars, p.universal], ["فلتر", 12, 85.5, ["https://x/2.jpg"], [], true]);
});
test("a comma before three digits is thousands, before one or two it is a fraction", () => {
  const price = (v: string) => itemPayload({ ...emptyItem(), price: v }, {}).price;
  assert.deepEqual(["12,000", "1,500", "١٬٥٠٠", "1,250.5", "85,5", "٨٥٫٥"].map(price), [12000, 1500, 1500, 1250.5, 85.5, 85.5]);
  assert.equal(itemProblems({ ...emptyItem(), price: "1,2,3" }).price, "invalid");
});
test("one year alone leaves the other side open", () => {
  assert.deepEqual([carYears("2015", ""), carYears("", "2018"), carYears("2015", "2015"), carYears("", "")], [{ from: 2015, to: null }, { from: null, to: 2018 }, { from: 2015, to: 2015 }, { from: null, to: null }]);
});
test("pages are gathered until there is enough, and a failed page leaves the place where it was", async () => {
  const pages: Record<string, { items: PartsItem[]; cursor: unknown; more: boolean }> = { null: { items: [ITEM], cursor: "b", more: true }, b: { items: [ITEM], cursor: "c", more: false } };
  const read = async (cursor: unknown) => pages[String(cursor)];
  assert.deepEqual(await gather(read, null, () => true), { found: [ITEM, ITEM], cursor: "c", more: false });
  assert.deepEqual((await gather(read, null, () => false)).found, []);
  await assert.rejects(gather(async (c) => { if (c) throw new Error("offline"); return pages.null; }, null, () => true));
});
test("what is missing or wrong is named before sending", () => {
  assert.deepEqual(itemProblems(emptyItem()), { name: "required", categoryId: "required", condition: "required", quantity: "required" });
  const bad = itemProblems({ ...emptyItem(), name: "x", categoryId: "a", condition: "b", quantity: "1.5", price: "0" });
  assert.deepEqual(bad, { name: "too_short", quantity: "invalid", price: "invalid" });
  assert.match(fieldError("sku", "taken"), /لقطعة أخرى/);
  assert.match(fieldError("phone", "required"), /مطلوب/);
  assert.match(fieldError("phone", "invalid"), /09/);
});

test("where the shop stands, and what waits for a reviewer", () => {
  const shop = (m: object) => parseShop("u", { name: "محل", status: "approved", visible: true, ...m }) as PartsShop;
  assert.match(deskNote(shop({ status: "pending" }), null).note ?? "", /نراجع محلك/);
  assert.equal(deskNote(shop({}), null).note, null);
  assert.match(deskNote(shop({ closed: true }), null).note ?? "", /أغلقت المحل/);
  const waiting = parseReview({ change: { status: "pending", name: "اسم جديد", logo: "https://x/l.jpg" }, itemsTotal: 3 });
  assert.deepEqual(waiting.waiting, { name: "اسم جديد", logo: "https://x/l.jpg", cover: null });
  assert.equal(waiting.itemsLimit, LIMITS.items);
  assert.match(deskNote(shop({}), waiting).note ?? "", /الجديدة/);
  const refused = parseReview({ change: { status: "rejected", name: "x", review: { reason: "اسم غير مناسب", note: "غيّره" } } });
  assert.deepEqual(deskNote(shop({}), refused).why, "اسم غير مناسب: غيّره");
  assert.equal(deskNote(shop({ status: "rejected" }), parseReview({ review: { reason: "أوراق غير واضحة" } })).why, "أوراق غير واضحة");
});
