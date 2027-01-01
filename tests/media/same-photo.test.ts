import { test } from "node:test";
import assert from "node:assert/strict";
import { withoutRepeats } from "../../lib/media/same-photo";

const f = (text: string, name = "a.jpg") => new File([text], name);

test("يتجاهل المكرر بالمحتوى لا بالاسم", async () => {
  const have = [f("car-1")];
  const r = await withoutRepeats(have, [f("car-1", "copy.jpg"), f("car-2"), f("car-2", "x.jpg"), f("other")]);
  assert.deepEqual(r.files.map((x) => x.size), [5, 5]);
  assert.equal(r.repeated, 2);
});
