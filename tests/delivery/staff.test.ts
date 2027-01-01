// The desk of staff: lists the database can answer, decisions the server takes, and no code of an order anywhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { canPerform } from "../../lib/admin/permissions";
import { ALL_ROLES } from "../../lib/admin/roles";
import * as s from "../../lib/delivery/staff";

const at = (p: string) => join(process.cwd(), p);
const indexes: { collection: string; fields: [string, string][] }[] = JSON.parse(readFileSync(at("tests/delivery/fixtures/indexes.json"), "utf8"));
const answered = (collection: string, q: s.StaffQuery) => {
  const equal = q.where.filter(([f]) => f !== q.orderBy).map(([f]) => f);
  return !equal.length || indexes.some((i) => i.collection === collection && i.fields.length === equal.length + 1
    && equal.every((f) => i.fields.slice(0, -1).some(([x]) => x === f)) && i.fields[i.fields.length - 1][0] === q.orderBy
    && i.fields[i.fields.length - 1][1] === (q.dir === "asc" ? "ASCENDING" : "DESCENDING"));
};

test("every list has its index", () => {
  for (const t of Object.keys(s.DRIVER_TABS) as s.DriverTab[]) assert.ok(answered("delivery_drivers", s.driversQuery(t)), t);
  for (const t of Object.keys(s.ORDER_TABS) as s.OrderTab[]) assert.ok(answered("delivery_orders", s.ordersQuery(t, 5)), t);
  assert.ok(!answered("delivery_orders", { where: [["trial", "==", true]], orderBy: "createdAt", dir: "desc" }));
});
const app = process.env.BRATSHO_APP_DIR;
test("the indexes are those of the app", { skip: !app }, () => {
  const all = JSON.parse(readFileSync(join(app!, "firestore.indexes.json"), "utf8")).indexes.filter((i: any) => i.collectionGroup.startsWith("delivery_"));
  assert.deepEqual(indexes, all.map((i: any) => ({ collection: i.collectionGroup, fields: i.fields.map((f: any) => [f.fieldPath, f.order]) })));
});
test("the desk opens for the roles the server accepts", () => {
  for (const role of ALL_ROLES) {
    assert.equal(canPerform(role, s.REVIEW_PERMISSION), ["super_admin", "admin", "moderator"].includes(role), role);
    assert.equal(s.canRunTrial(role), ["super_admin", "admin"].includes(role), role);
  }
});
test("no driver is accepted or refused before the papers were read", () => {
  const d = (kyc: string, suspended = false) => ({ kyc, suspended });
  assert.deepEqual(s.driverDecisions(d("pending"), false), ["suspend"]);
  assert.deepEqual(s.driverDecisions(d("pending"), true), ["approve", "reject", "suspend"]);
  assert.deepEqual(s.driverDecisions(d("rejected"), true), ["approve", "suspend"]);
  assert.deepEqual(s.driverDecisions(d("approved"), true), ["suspend"]);
  assert.deepEqual(s.driverDecisions(d("approved", true), true), ["restore"]);
  assert.deepEqual((["approve", "reject", "suspend", "restore"] as const).filter(s.needsReason), ["reject", "suspend"]);
});
test("an order is cancelled until its end, and only an open problem is answered", () => {
  assert.deepEqual(s.orderDecisions({ status: "picked_up", issue: { open: true } }), ["resolve", "cancel"]);
  assert.deepEqual(s.orderDecisions({ status: "delivered", issue: { open: false } }), []);
  assert.ok(s.asksGoods({ status: "picked_up" }) && !s.asksGoods({ status: "accepted" }));
});
test("the file of a driver names its papers and does not carry their places", () => {
  const f = s.parseDriverFile({ phone: "0912345678", documents: { nationalId: "private-docs/u/delivery/a.jpg", license: "" }, review: { reason: "معلومات مضللة", note: "اللوحة" } });
  assert.deepEqual(f, { phone: "0912345678", papers: ["nationalId"], answer: "معلومات مضللة: اللوحة" });
});
test("no code that staff run reads the code of an order", () => {
  const files = (p: string): string[] => (statSync(at(p)).isDirectory() ? readdirSync(at(p)).flatMap((f) => files(`${p}/${f}`)) : [p]);
  const all = [...files("components/delivery/admin"), ...files("app/admin/delivery"), "lib/delivery/staff-client.ts", "lib/delivery/staff.ts"];
  for (const f of all) assert.doesNotMatch(readFileSync(at(f), "utf8"), /parseCode|watchCode|private["'`, ]+customer|\.pin\b|shareToken/, f);
});
