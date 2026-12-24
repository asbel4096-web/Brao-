import { test } from "node:test";
import assert from "node:assert/strict";
import { rowsAtTop, rowsBelow } from "../../lib/home-rows";

const groups = [{ name: "قطع غيار سيارات" }, { name: "سيارات" }, { name: "ساحبة سيارات" }, { name: "فئة قديمة" }];

test("only the cars row moves to the top; the others keep their order", () => {
  assert.deepEqual(rowsAtTop(groups).map((g) => g.name), ["سيارات"]);
  assert.deepEqual(rowsBelow(groups).map((g) => g.name), ["قطع غيار سيارات", "ساحبة سيارات", "فئة قديمة"]);
});
