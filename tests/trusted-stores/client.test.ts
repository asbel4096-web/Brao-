// The reads, with Firestore replaced: how many, which ones, and what is done with a bad answer.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";

type Row = { id: string; data: () => object };
let asked: string[] = [];
let answer: { rows: object[]; fromCache?: boolean; error?: Error } = { rows: [] };
const part = (name: string) => (...a: unknown[]) => `${name}(${a.map((x) => JSON.stringify(x)).join(",")})`;
const snapshot = async (q: string) => {
  asked.push(q);
  if (answer.error) throw answer.error;
  const docs: Row[] = answer.rows.map((d, i) => ({ id: `d${i}`, data: () => d }));
  return { docs, empty: !docs.length, metadata: { fromCache: answer.fromCache === true } };
};
const firestore = {
  collection: (_: unknown, name: string) => name,
  query: (...a: string[]) => a.join(" "),
  where: part("where"), orderBy: part("orderBy"), limit: part("limit"), startAfter: () => "after",
  getDocs: snapshot, getDocsFromServer: snapshot,
};
const M = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = M._load;
M._load = (id, ...rest) => (id === "firebase/firestore" ? firestore : id.endsWith("/firebase") ? { db: {} } : load(id, ...rest));
const memory = new Map<string, string>();
const lasting = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => lasting.get(k) ?? null, setItem: (k: string, v: string) => lasting.set(k, v), removeItem: (k: string) => lasting.delete(k) };
(globalThis as { sessionStorage?: unknown }).sessionStorage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchHomeStores, fetchStores, homeWasEmpty } = require("../../lib/trusted-stores/client") as typeof import("../../lib/trusted-stores/client");

const card = (more: object = {}) => ({ uid: "u1", activity: "cars", name: "متجر", status: "verified", shown: true, ...more });
const EVERY = ["cars", "real_estate", "electronics"] as const;
beforeEach(() => {
  asked = [];
  memory.clear();
  lasting.clear();
  answer = { rows: [card(), card({ name: null })] };
});

test("the home page asks once for twelve, in order, and keeps the answer", async () => {
  assert.equal((await fetchHomeStores([...EVERY])).length, 1);
  assert.deepEqual(asked, ['trustedStores where("shown","==",true) where("activity","in",["cars","real_estate","electronics"]) orderBy("rank") limit(12)']);
  assert.equal((await fetchHomeStores([...EVERY])).length, 1);
  assert.equal(asked.length, 1);
  await fetchHomeStores(["cars"]);
  assert.equal(asked[1], 'trustedStores where("shown","==",true) where("activity","in",["cars"]) orderBy("rank") limit(12)');
});

test("a failed read and an answer without a connection are not kept as an empty list", async () => {
  answer = { rows: [], fromCache: true };
  await assert.rejects(fetchHomeStores([...EVERY]));
  answer = { rows: [], error: new Error("x") };
  await assert.rejects(fetchHomeStores([...EVERY]));
  answer = { rows: [card()] };
  assert.equal((await fetchHomeStores([...EVERY])).length, 1);
});

test("a place is kept on the home page unless the last answer was nothing", async () => {
  assert.equal(homeWasEmpty(["cars"]), false);
  answer = { rows: [] };
  await fetchHomeStores(["cars"]);
  assert.equal(homeWasEmpty(["cars"]), true);
  assert.equal(homeWasEmpty(["electronics"]), false);
  memory.clear();
  answer = { rows: [], error: new Error("x") };
  await assert.rejects(fetchHomeStores(["cars"]));
  assert.equal(homeWasEmpty(["cars"]), true);
  answer = { rows: [card()] };
  await fetchHomeStores(["cars"]);
  assert.equal(homeWasEmpty(["cars"]), false);
});

test("damaged storage is read again", async () => {
  memory.set("bratsho:trusted-stores:cars", "{x");
  assert.equal((await fetchHomeStores(["cars"])).length, 1);
  assert.equal(asked.length, 1);
});

test("no open section, no read", async () => {
  assert.deepEqual(await fetchHomeStores([]), []);
  assert.deepEqual((await fetchStores([], { activity: null, city: null, text: "" }, null)).items, []);
  assert.equal(asked.length, 0);
});

test("pages of twenty; a name is looked for in all of them", async () => {
  answer = { rows: Array.from({ length: 20 }, (_, i) => card({ uid: `u${i}`, name: i ? "متجر" : "أحمد" })) };
  const first = await fetchStores([...EVERY], { activity: "cars", city: "سبها", text: "" }, null);
  assert.ok(first.hasMore && first.cursor && first.items.length === 20);
  assert.match(asked[0], /"activity","==","cars".*"city","==","سبها".*limit\(20\)/);
  const found = await fetchStores([...EVERY], { activity: null, city: null, text: "احمد" }, null);
  assert.deepEqual([found.items.length, found.hasMore], [1, false]);
  assert.match(asked[1], /limit\(300\)/);
});
