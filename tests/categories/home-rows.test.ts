import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rowsAtTop, rowsBelow } from "../../lib/home-rows";

const groups = [{ name: "قطع غيار سيارات" }, { name: "سيارات" }, { name: "ساحبة سيارات" }, { name: "فئة قديمة" }];

test("only the cars row moves to the top; the others keep their order", () => {
  assert.deepEqual(rowsAtTop(groups).map((g) => g.name), ["سيارات"]);
  assert.deepEqual(rowsBelow(groups).map((g) => g.name), ["قطع غيار سيارات", "ساحبة سيارات", "فئة قديمة"]);
});

test("the home page shows the latest cars right after the search", () => {
  const page = readFileSync("app/page.tsx", "utf8");
  const at = (s: string) => {
    const i = page.indexOf(s);
    assert.ok(i > 0, s);
    return i;
  };
  assert.ok(at("<SearchHero />") < at("<LatestCarsSection />"));
  assert.ok(at("<LatestCarsSection />") < at("<FridayMarketBanner />"));
  assert.ok(at("<MostSavedSection />") < at("<DynamicCategorySections />"));
});
