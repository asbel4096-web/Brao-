// The desk of the shop: pressing «+» and «−», the form of a part, and where the shop stands.
import test from "node:test";
import assert from "node:assert/strict";
import { Counter, deskNote, emptyItem, fieldError, itemForm, itemPayload, itemProblems, parseReview } from "../../lib/parts-stores/desk";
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
  assert.deepEqual([copy.quantity, copy.sku, copy.shelf], [0, null, "رف"]);
});
test("numbers typed in Arabic are read, photos of this device become links, and every car means no list", () => {
  const f = { ...emptyItem(), name: " فلتر ", categoryId: "engine", condition: "new", quantity: "١٢", price: "٨٥٫٥", images: ["local:1"], universal: true, cars: ITEM.cars };
  assert.deepEqual(itemProblems(f), {});
  const p = itemPayload(f, { "local:1": "https://x/2.jpg" });
  assert.deepEqual([p.name, p.quantity, p.price, p.images, p.cars, p.universal], ["فلتر", 12, 85.5, ["https://x/2.jpg"], [], true]);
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
