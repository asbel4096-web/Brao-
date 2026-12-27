import { test } from "node:test";
import assert from "node:assert/strict";
import { priceBand } from "../../lib/analytics/params";

test("price bands have the app's edges, Libya only", () => {
  assert.equal(priceBand(19999, "LY"), "lt20k");
  assert.equal(priceBand(20000, "LY"), "20to40k");
  assert.equal(priceBand(40000), "40to70k");
  assert.equal(priceBand(70000, "LY"), "70to120k");
  assert.equal(priceBand(120000, "LY"), "gte120k");
  assert.equal(priceBand(0, "LY"), undefined);
  assert.equal(priceBand(50000, "TN"), undefined);
});
