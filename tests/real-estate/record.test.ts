// A view or a contact that could not be counted never disturbs the reader.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const source = readFileSync(join(process.cwd(), "lib", "real-estate", "client.ts"), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;

function load(send: (name: string, data: unknown) => Promise<unknown>) {
  const mod = { exports: {} as { recordProperty(event: string, id: string): unknown } };
  const firebase = { getFunctions: () => ({}), httpsCallable: (_: unknown, name: string) => (data: unknown) => send(name, data) };
  const fake = (id: string) => (id === "firebase/functions" ? firebase : id === "@/lib/firebase" ? { auth: { app: {} } } : {});
  new Function("require", "module", "exports", js)(fake, mod, mod.exports);
  return mod.exports;
}

test("an event goes to the server with the property", async () => {
  const sent: unknown[] = [];
  load(async (name, data) => (sent.push([name, data]), { data: { ok: true } })).recordProperty("view", "p1");
  await new Promise(setImmediate);
  assert.deepEqual(sent, [["recordRealEstateEvent", { listingId: "p1", event: "view" }]]);
});

test("a failed call is silent", async () => {
  const unhandled: unknown[] = [];
  const note = (e: unknown) => void unhandled.push(e);
  process.on("unhandledRejection", note);
  assert.equal(load(async () => { throw Object.assign(new Error("x"), { code: "functions/internal" }); }).recordProperty("phone", "p1"), undefined);
  await new Promise((r) => setTimeout(r, 20));
  process.off("unhandledRejection", note);
  assert.deepEqual(unhandled, []);
});
