// The order of parts for a buyer, over pages (the same cases as the app), and what a part is shown with.
import test from "node:test";
import assert from "node:assert/strict";
import { parseItem, parseShop, countLabel, fitLabel, priceLabel, type PartsItem } from "../../lib/parts-stores/core";
import { fitKeys, parseCars, type Car } from "../../lib/parts-stores/fit";
import { PartsSearch, isEnough, matchesText, questionOf, searchKeys, type Ask, type Hit, type Query } from "../../lib/parts-stores/search";

/** Stored parts, newest first, answered as Firestore would: in stock first, then by age. */
class Source {
  asked: Ask[] = [];
  shopReads = 0;
  broken = false;
  constructor(readonly all: PartsItem[], readonly size = 24, readonly hidden: string[] = []) {}
  private answers = (i: PartsItem, a: Ask) =>
    (!a.storeUid || i.ownerId === a.storeUid) && (!a.categoryId || i.categoryId === a.categoryId)
    && (!a.words?.length || a.words.some((w) => i.words.includes(w))) && (!a.fit || fitKeys(i.cars).includes(a.fit)) && (!a.noCar || !i.cars.length);
  read = async (a: Ask, cursor: unknown) => {
    if (this.broken) throw new Error("offline");
    this.asked.push(a);
    const found = [true, false].flatMap((stock) => this.all.filter((i) => i.inStock === stock && this.answers(i, a)));
    const from = (cursor as number | null) ?? 0;
    const items = found.slice(from, from + this.size);
    return { items, read: items.length, cursor: from + items.length, more: from + items.length < found.length };
  };
  visible = async (uid: string) => {
    this.shopReads++;
    return !this.hidden.includes(uid);
  };
}
let n = 0;
const part = (cars: string, m: { stock?: boolean; owner?: string; words?: string[] } = {}) => {
  const p = parseCars(cars);
  const stock = m.stock ?? true;
  return parseItem(String(n++), {
    ownerId: m.owner ?? "s", name: cars || "بلا سيارة", categoryId: "brakes", condition: "new", shown: true, inStock: stock,
    availability: stock ? "in" : "out", universal: p.universal, words: m.words ?? [], cars: p.cars,
  }) as PartsItem;
};
const CAMRY: Car = { brandId: "toyota", modelId: "camry", model: null, year: 2017 };
const inShop = (q: Partial<Query> = {}): Query => ({ storeUid: "s", text: "", car: null, categoryId: null, ...q });
const search = (s: Source, q: Query, size = 24, keep?: (i: PartsItem) => boolean) => new PartsSearch(s.read, s.visible, q, size, keep);
async function all(s: PartsSearch): Promise<Hit[]> {
  const out: Hit[] = [];
  for (;;) {
    const page = await s.next();
    out.push(...page);
    if (s.done) return out;
    assert.equal(page.length, s.size, "a page fills while there is more");
  }
}

test("with a car: in stock first, inside it sure, partly, not known; other cars are left out", async () => {
  const parts = [
    part("", { stock: false }), part("تويوتا كورولا 2015-2020"), part("تويوتا كامري 2015-2020", { stock: false }), part("تويوتا زيزو 2017"),
    part("تويوتا"), part("كل السيارات"), part("تويوتا كامري 2015-2020"), part("هيونداي سوناتا 2017"), part("تويوتا", { stock: false }),
  ];
  const hits = await all(search(new Source(parts), inShop({ car: CAMRY }), 3));
  assert.deepEqual(hits.map((h) => parts.indexOf(h.item)), [6, 4, 3, 5, 2, 8, 0]);
  assert.deepEqual(hits.map((h) => h.fit), ["confirmed", "partial", "unknown", "unknown", "confirmed", "partial", "unknown"]);
});

test("a car whose year is not known: nothing is asked by year, and nothing is lost", async () => {
  const source = new Source([part("تويوتا كامري 2015-2020"), part("تويوتا"), part("")]);
  const hits = await all(search(source, inShop({ car: { ...CAMRY, year: null } })));
  assert.deepEqual(hits.map((h) => h.fit), ["partial", "partial", "unknown"]);
  assert.ok(!source.asked.some((a) => a.fit?.startsWith("c:")));
});

test("a brand outside the list: everything, as not known", async () => {
  const hits = await all(search(new Source([part("تويوتا كامري 2015-2020"), part("")]), inShop({ car: { brandId: null, modelId: null, model: "Jesko", year: 2022 } })));
  assert.deepEqual(hits.map((h) => h.fit), ["unknown", "unknown"]);
});

test("words: every word counts, few results still fill the page, nothing twice", async () => {
  const parts = Array.from({ length: 300 }, (_, i) => part("تويوتا كامري 2015-2020", { words: ["تيل", ...(i % 10 ? [] : ["امامي"])] }));
  const hits = await all(search(new Source(parts), inShop({ text: "تيل امامي" })));
  assert.equal(new Set(hits.map((h) => h.item.id)).size, 30);
  assert.equal(hits.length, 30);
  assert.equal(hits[0].fit, null);
});

test("words and a car: up to 200 are read before they are ordered, then it goes on; sold out stays last", async () => {
  const parts = Array.from({ length: 250 }, (_, i) => part(i === 190 ? "تويوتا كامري 2015-2020" : i === 240 ? "تويوتا كامري 2016-2018" : "", { words: ["تيل"] }));
  const hits = await all(search(new Source(parts, 50), inShop({ text: "تيل", car: CAMRY })));
  assert.deepEqual([hits.length, parts.indexOf(hits[0].item), parts.indexOf(hits[200].item)], [250, 190, 240]);
  const two = [part("تويوتا كامري 2015-2020", { words: ["تيل"], stock: false }), part("", { words: ["تيل"] })];
  assert.deepEqual((await all(search(new Source(two), inShop({ text: "تيل", car: CAMRY })))).map((h) => two.indexOf(h.item)), [1, 0]);
});

test("all shops: the parts of a stopped shop are gone, and each shop is asked about once", async () => {
  const source = new Source(Array.from({ length: 40 }, (_, i) => part("", { owner: i % 2 ? "stopped" : "good", words: ["تيل"] })), 24, ["stopped"]);
  const hits = await all(search(source, inShop({ storeUid: null, text: "تيل" })));
  assert.deepEqual([hits.length, [...new Set(hits.map((h) => h.item.ownerId))], source.shopReads], [20, ["good"], 2]);
});

test("a failed read: asking again goes on where it stopped", async () => {
  const parts = Array.from({ length: 60 }, () => part(""));
  const source = new Source(parts);
  const s = search(source, inShop());
  const first = await s.next();
  source.broken = true;
  await assert.rejects(s.next());
  source.broken = false;
  assert.deepEqual([...first, ...(await all(s))].map((h) => h.item.id), parts.map((p) => p.id));
});

test("a seller who is blocked is left out", async () => {
  const source = new Source([part("", { owner: "a", words: ["تيل"] }), part("", { owner: "b", words: ["تيل"] })]);
  const hits = await all(search(source, inShop({ storeUid: null, text: "تيل" }), 24, (i) => i.ownerId !== "a"));
  assert.deepEqual(hits.map((h) => h.item.ownerId), ["b"]);
});

test("all shops need words or a car", () => {
  const every = inShop({ storeUid: null });
  assert.deepEqual([every, { ...every, text: "ت" }, { ...every, text: "تيل" }, { ...every, car: CAMRY }, inShop()].map(isEnough), [false, false, true, true, true]);
});

test("what Firestore is asked for has an index: one of words, car and no car", () => {
  assert.deepEqual(questionOf({ storeUid: "s", categoryId: null, words: ["تيل"] }), [["shown", "==", true], ["ownerId", "==", "s"], ["words", "array-contains-any", ["تيل"]]]);
  assert.deepEqual(questionOf({ storeUid: null, categoryId: "body", fit: "b:toyota" }),
    [["shown", "==", true], ["countryCode", "==", "LY"], ["categoryId", "==", "body"], ["fits", "array-contains", "b:toyota"]]);
  assert.deepEqual(questionOf({ storeUid: "s", categoryId: null, noCar: true }), [["shown", "==", true], ["ownerId", "==", "s"], ["noCar", "==", true]]);
});

test("a part is found by the start of its words and of its number, as on the server", () => {
  assert.deepEqual(searchKeys("تيل الفرامل"), ["فرامل"]);
  assert.deepEqual(searchKeys("04465-33471"), ["04465", "0446533471"]);
  assert.deepEqual(searchKeys("ت"), []);
  assert.ok(matchesText(["تيل", "فرامل"], "تيل الفرامل"));
  assert.ok(!matchesText(["تيل"], "تيل فرامل"));
  assert.ok(matchesText(["0446533"], "04465-33"));
});

test("what a part says", () => {
  const p = part("تويوتا كامري 2015-2020");
  assert.equal(priceLabel(p), "السعر عند الطلب");
  assert.match(priceLabel({ ...p, price: 85 }), /د\.ل/);
  assert.equal(fitLabel(p, null), null);
  assert.equal(fitLabel(p, "confirmed"), "تناسب سيارتك");
  assert.equal(fitLabel(p, "unknown"), "تحقّق مع البائع");
  assert.equal(fitLabel({ ...p, universal: true }, "unknown"), "تناسب كل السيارات");
  assert.deepEqual([0, 1, 2, 7, 11, 320, 103].map(countLabel), [null, "قطعة واحدة", "قطعتان", "7 قطع", "11 قطعة", "320 قطعة", "103 قطع"]);
});

test("damaged documents are left out, and damaged parts of a good one are ignored", () => {
  const good = { ownerId: "s", name: "تيل", categoryId: "brakes", condition: "new" };
  for (const bad of [{ name: " " }, { ownerId: 5 }, { categoryId: "boats" }, { condition: "toString" }]) assert.equal(parseItem("x", { ...good, ...bad }), null);
  const p = parseItem("x", { ...good, price: -5, images: ["javascript:x", "https://a/b.jpg", 7], cars: [{ brandId: 4 }, { brandId: "kia", from: "x" }], originality: "constructor" }) as PartsItem;
  assert.deepEqual([p.price, p.images, p.cars, p.originality], [null, ["https://a/b.jpg"], [{ brandId: "kia", modelId: null, model: null, from: null, to: null }], null]);
  assert.equal(parseShop("u", { name: " " }), null);
  const s = parseShop("u", { name: "محل", status: "approved", visible: "yes", itemsCount: -2, logo: "http://x" });
  assert.deepEqual([s?.visible, s?.itemsCount, s?.logo], [false, 0, null]);
});
