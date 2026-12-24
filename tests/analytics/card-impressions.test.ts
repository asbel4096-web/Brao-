import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The home page rows and the listings page use three different cards; the app counts all of them.
for (const file of [
  "components/listing-card.tsx",
  "components/compact-listing-card.tsx",
  "components/cards/dynamic-listing-card.tsx",
]) {
  test(`${file} reports when its listing is seen`, () => {
    const source = readFileSync(file, "utf8");
    assert.match(source, /useImpression\(cardRef, listing\.id\)/);
    assert.match(source, /<(motion\.)?article\s+ref=\{cardRef\}/);
  });
}
