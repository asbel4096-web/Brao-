// The cars a part fits: the same cases as the server and the app (contract: partsStores).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as core from "../../lib/parts-stores/core";
import { CARS_MAX, YEAR_MAX, YEAR_MIN, carOf, formatCars, itemFit, parseCars } from "../../lib/parts-stores/fit";

const contract = JSON.parse(readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")).partsStores;
const named = (all: { id: string; label: string }[]) => Object.fromEntries(all.map((x) => [x.id, x.label]));

test("the words and limits are the contract's", () => {
  assert.equal(core.FLAG, contract.flag);
  assert.deepEqual(core.STATUSES, named(contract.statuses));
  assert.deepEqual(core.CONDITIONS, named(contract.conditions));
  assert.deepEqual(core.ORIGINALITY, named(contract.originality));
  assert.deepEqual(core.AVAILABILITY, named(contract.availability));
  assert.deepEqual(core.CATEGORIES, named(contract.categories));
  assert.deepEqual(core.LIMITS, contract.limits);
  assert.deepEqual([YEAR_MIN, YEAR_MAX, CARS_MAX], [...contract.years, contract.limits.cars]);
});

for (const c of contract.fitCases) {
  test(`fit: ${c.name}`, () => {
    const p = parseCars(c.cars);
    assert.deepEqual(p.errors, []);
    assert.equal(itemFit(p, carOf(c.car.brand, c.car.model, c.car.year)), c.expect);
  });
}

for (const c of contract.carsCases) {
  test(`cars: «${c.text}»`, () => {
    const p = parseCars(c.text);
    assert.deepEqual(p.cars.map((l) => [l.brandId, l.modelId, l.from, l.to]), c.lines);
    assert.equal(p.universal, c.universal === true);
    assert.equal(p.errors.length, c.errors ?? 0);
    assert.equal(p.warnings.length, c.warnings ?? 0);
    if (c.format !== undefined) assert.equal(formatCars(p.cars, p.universal), c.format);
  });
}
