import { test } from "node:test";
import assert from "node:assert/strict";
import { WEB_SECTIONS, webLayout, moveKey, toggleKey } from "../../lib/home-layout";

const DEFAULT = WEB_SECTIONS.map((s) => s.key);

test("without a saved order the trusted stores and the latest cars come right after the search", () => {
  const { order, hidden } = webLayout({});
  assert.deepEqual(order, DEFAULT);
  assert.deepEqual(order.slice(0, 4), ["banners", "search", "trustedStores", "cars"]);
  assert.equal(hidden.size, 0);
});

test("a saved order is followed exactly", () => {
  const saved = [...DEFAULT].reverse();
  assert.deepEqual(webLayout({ webOrder: saved }).order, saved);
});

test("unknown and repeated keys are ignored, and every section appears once", () => {
  const { order } = webLayout({ webOrder: ["stats", "gone", "stats", "cars"] });
  assert.equal(order.length, DEFAULT.length);
  assert.deepEqual([...order].sort(), [...DEFAULT].sort());
  assert.ok(order.indexOf("stats") < order.indexOf("cars"));
});

test("a section missing from the saved order goes after its nearest earlier neighbour", () => {
  const saved = DEFAULT.filter((k) => k !== "brands").reverse();
  const { order } = webLayout({ webOrder: saved });
  assert.equal(order[order.indexOf("recent") + 1], "brands");
});

test("damaged saved values fall back to the default", () => {
  const { order, hidden } = webLayout({ webOrder: "x", webHidden: { a: 1 } } as never);
  assert.deepEqual(order, DEFAULT);
  assert.equal(hidden.size, 0);
});

test("the search can never be hidden", () => {
  assert.deepEqual([...webLayout({ webHidden: ["search", "stats"] }).hidden], ["stats"]);
  assert.deepEqual(toggleKey([], "search"), []);
});

test("banners switched off in the old settings stay hidden until the new list is saved", () => {
  const old = { sectionsOrder: ["banners"], enabledSections: ["newest"] };
  assert.ok(webLayout(old).hidden.has("banners"));
  assert.ok(!webLayout({ ...old, webHidden: [] }).hidden.has("banners"));
});

test("moving swaps neighbours and stops at the ends", () => {
  assert.deepEqual(moveKey(["a", "b", "c"], "b", -1), ["b", "a", "c"]);
  assert.deepEqual(moveKey(["a", "b", "c"], "a", -1), ["a", "b", "c"]);
  assert.deepEqual(moveKey(["a", "b", "c"], "c", 1), ["a", "b", "c"]);
});

test("hiding then showing returns to the start", () => {
  assert.deepEqual(toggleKey(["stats"], "cars"), ["stats", "cars"]);
  assert.deepEqual(toggleKey(["stats", "cars"], "cars"), ["stats"]);
});
