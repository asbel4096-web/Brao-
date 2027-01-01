// A button writes what the existing pages write, and nothing else.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import type { Row } from "../../lib/merchant/dashboard";

type Api = { runAction(r: Row, a: string): Promise<void>; actionError(e: unknown, r: Row, a: string): string };
function load(fail?: unknown) {
  const sent: unknown[] = [];
  const say = (kind: string) => async (...x: unknown[]) => { if (fail) throw fail; sent.push([kind, ...x]); };
  class CallError extends Error {}
  const js = ts.transpileModule(readFileSync(join(process.cwd(), "lib", "merchant", "dashboard-client.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const parts: Record<string, unknown> = {
    "firebase/firestore": { doc: (_: unknown, c: string, id: string) => `${c}/${id}`, serverTimestamp: () => "now", updateDoc: say("write") },
    "@/lib/firebase": { db: {} }, "@/lib/listing-expiry/renew": { renewListing: say("renewListing") },
    "@/lib/electronics/client": { ownerAction: say("electronics"), call: say("call"), CallError, errorMessage: (e: Error) => e.message },
    "@/lib/real-estate/client": { ownerAction: say("real_estate"), PropertyCallError: CallError },
    "./dashboard": {},
  };
  const mod = { exports: {} as Api };
  new Function("require", "module", "exports", js)((id: string) => parts[id], mod, mod.exports);
  return { ...mod.exports, sent, CallError };
}
const row = (source: string) => ({ source, id: "a" }) as Row;

test("cars: each button writes its own fields", async () => {
  const x = load();
  for (const a of ["pause", "republish", "renew", "sold", "unsold"]) await x.runAction(row("listings"), a);
  assert.deepEqual(x.sent, [
    ["write", "listings/a", { status: "paused", updatedAt: "now" }], ["write", "listings/a", { status: "pending", updatedAt: "now" }], ["renewListing", "a"],
    ["write", "listings/a", { sold: true, soldAt: "now" }], ["write", "listings/a", { sold: false, soldAt: null }],
  ]);
});
test("products and properties: the server's own action", async () => {
  const x = load();
  await x.runAction(row("electronics"), "republish");
  await x.runAction(row("electronics"), "sold");
  await x.runAction(row("real_estate"), "republish");
  await x.runAction(row("real_estate"), "pause");
  assert.deepEqual(x.sent, [["electronics", "a", "resume"], ["electronics", "a", "sold"], ["real_estate", "a", "resume"], ["real_estate", "a", "pause"]]);
});
test("an unknown button does nothing", async () => {
  const x = load();
  await assert.rejects(x.runAction(row("listings"), "edit"));
  await assert.rejects(x.runAction(row("electronics"), "fly"));
  assert.deepEqual(x.sent, []);
});
test("a refusal says what can be done", () => {
  const x = load(), refused = { code: "permission-denied", message: "Missing permissions" };
  assert.match(x.actionError(refused, row("listings"), "republish"), /حصتك/);
  assert.doesNotMatch(x.actionError(refused, row("listings"), "pause"), /حصتك|Missing/);
  assert.equal(x.actionError(new x.CallError("نص الخادم"), row("real_estate"), "pause"), "نص الخادم");
  assert.doesNotMatch(x.actionError(new Error("socket"), row("electronics"), "pause"), /socket/);
});
