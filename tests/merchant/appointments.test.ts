// A visit someone asked for, and the seller's answer to it.
import test from "node:test";
import assert from "node:assert/strict";
import { parseAppointment, patchOf, statusLabel } from "../../lib/appointments/core";

const NOW = new Date("2027-01-02T10:00:00Z"), LATER = new Date("2027-01-03T10:00:00Z");
const stamp = (d: Date) => ({ toDate: () => d, toMillis: () => d.getTime() });

test("the three answers, and only what the rules let the seller write", () => {
  assert.deepEqual(patchOf("accept", null, NOW), { status: "accepted" });
  assert.deepEqual(patchOf("reject", null, NOW), { status: "rejected" });
  assert.deepEqual(patchOf("propose", LATER, NOW), { status: "rescheduled", proposedDate: LATER });
  for (const a of ["accept", "reject", "propose"] as const)
    for (const k of Object.keys(patchOf(a, LATER, NOW))) assert.ok(["status", "proposedDate", "updatedAt"].includes(k));
});
test("a proposed time in the past, or none, is refused", () => {
  for (const at of [null, NOW, new Date(NOW.getTime() - 1), new Date("x")]) assert.throws(() => patchOf("propose", at, NOW), RangeError);
});
test("a request is read, whole or not", () => {
  const a = parseAppointment("a", { dealerId: "d", userId: "u", userName: " علي ", userPhone: "0912345678", date: stamp(LATER), type: "تجربة قيادة", note: "بعد العصر", status: "pending", listingId: "l" });
  assert.deepEqual([a.id, a.userId, a.name, a.phone, a.date?.getTime(), a.type, a.note, a.status, a.listingId], ["a", "u", "علي", "0912345678", LATER.getTime(), "تجربة قيادة", "بعد العصر", "pending", "l"]);
  for (const raw of [{}, undefined, { date: "2027", proposedDate: 5, userName: null, status: 3 }]) {
    const b = parseAppointment("b", raw);
    assert.deepEqual([b.name, b.phone, b.date, b.proposedDate, b.type, b.status, b.listingId], ["مستخدم", "", null, null, "زيارة المعرض", "pending", null]);
  }
});
test("names of the states", () => {
  assert.deepEqual(["pending", "accepted", "rejected", "rescheduled", "later_idea"].map(statusLabel), ["جديد", "مقبول", "مرفوض", "اقترحت موعداً آخر", "جديد"]);
});
