import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { addSections } from "../../lib/add-sections";
import { FEATURE_FLAGS } from "../../lib/features/types";

const ids = (open: string[]) => addSections((id) => open.includes(id)).map((s) => s.id);

test("no other section open: only the main form, so the button does not ask", () => {
  assert.deepEqual(ids([]), ["main"]);
});

test("only the open sections are offered, the main form first", () => {
  assert.deepEqual(ids(["electronics"]), ["main", "electronics"]);
  assert.deepEqual(ids(["real_estate"]), ["main", "real_estate"]);
  assert.deepEqual(ids(["electronics", "real_estate"]), ["main", "real_estate", "electronics"]);
});

test("each section has a real page and a real switch", () => {
  const flags = Object.values(FEATURE_FLAGS) as string[];
  for (const s of addSections(() => true)) {
    assert.ok(existsSync(`app/(public)${s.href}/page.tsx`), s.href);
    if (s.id !== "main") assert.ok(flags.includes(s.id), s.id);
  }
});
