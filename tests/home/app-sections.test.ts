import { test } from "node:test";
import assert from "node:assert/strict";
import { appSections } from "../../lib/home-layout";

test("app sections follow their order; ties follow the app's own default order", () => {
  const rows = appSections([
    { id: "3", slug: "cars", order: 1 },
    { id: "1", slug: "brands", order: 1 },
    { id: "2", slug: "stories", order: 0, active: false },
  ]);
  assert.deepEqual(rows.map((r) => r.id), ["2", "1", "3"]);
  assert.deepEqual(rows.map((r) => r.visible), [false, true, true]);
  assert.equal(rows[1].label, "تصفّح حسب الماركة");
});

test("a section newer than this dashboard is still listed, by its stored name", () => {
  const rows = appSections([{ id: "9", slug: "new_thing", name: "قسم جديد", order: 5 }, { id: "1", slug: "cars", order: 2 }]);
  assert.deepEqual(rows.map((r) => r.label), ["أحدث السيارات", "قسم جديد"]);
});
