import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("public pages make no fixed claim about sellers or the size of the market", () => {
  const text = ["listing-details", "search-hero", "cta-section"].map((f) => readFileSync(`components/${f}.tsx`, "utf8")).join("\n");
  for (const claim of ["تاجر موثّق", "إعلان موثّق", "خلال ساعة", "آلاف", "السيارات الأول"]) assert.ok(!text.includes(claim), claim);
  assert.match(text, /negotiable === true && \(\s*<div[^>]*>قابل للتفاوض/);
});
