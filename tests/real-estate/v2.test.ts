// Market fields, daily rent, map zones, requests, projects and packages. The app runs the same contract cases.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as re from "../../lib/real-estate/core";
import * as cal from "../../lib/real-estate/calendar";
import * as f from "../../lib/real-estate/form";
import * as k from "../../lib/real-estate/packages";
import * as pr from "../../lib/real-estate/projects";
import * as q from "../../lib/real-estate/query";
import * as rq from "../../lib/real-estate/requests";
import * as z from "../../lib/real-estate/zone";

const c = JSON.parse(readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")).realEstate;
const options = (key: string) => Object.fromEntries(c[key].map((o: { id: string; label: string }) => [o.id, o.label]));
const NOW = Date.UTC(2026, 11, 30), DAY = 86400000;
const property = (over: Record<string, unknown> = {}) =>
  re.parseProperty("p1", { ...c.validDraft, ownerId: "u1", status: "approved", expiresAt: NOW + DAY, ...over });
const daily = { purpose: "rent", rentPeriod: "daily" };

/* ---- market fields ---- */
test("infrastructure, papers and price of a metre match the contract", () => {
  assert.deepEqual(re.INFRASTRUCTURE, options("infrastructure"));
  assert.deepEqual(re.LEGAL_STATUSES, options("legalStatuses"));
  assert.deepEqual(re.KEPT_WHEN_ABSENT, c.keptWhenAbsent);
  assert.equal(cal.CALENDAR_DAYS_AHEAD, c.dailyRent.maxDaysAhead);
  for (const x of c.pricePerMeter.cases) assert.equal(re.pricePerMeter(x.price, x.area), x.expect || null);
  for (const [price, area] of [[1, 0], ["1", 2], [NaN, 2], [undefined, 2]]) assert.equal(re.pricePerMeter(price, area), null);
  assert.equal(re.officePath("bait"), c.links.office.replace("{handle}", "bait"));
});
test("the new fields are read, and those of a daily rent only from one", () => {
  const extra = {
    infrastructure: ["solar"], parkingCovered: true, parkingCapacity: 2, truckEntrance: true, legalStatus: "certificate", papersReady: true,
    maxGuests: 6, deposit: 200, bookedDays: ["2027-01-01"], calendarUpdatedAt: NOW, projectId: "pr-1",
  };
  const p = property({ ...daily, ...extra });
  assert.deepEqual(
    [p.infrastructure, p.parkingCovered, p.parkingCapacity, p.truckEntrance, p.legalLabel, p.papersReady, p.maxGuests, p.deposit, p.bookedDays, p.calendarUpdatedAt, p.projectId],
    [["solar"], true, 2, true, "شهادة عقارية", true, 6, 200, ["2027-01-01"], NOW, "pr-1"]);
  const sale = property(extra);
  assert.deepEqual([sale.daily, sale.maxGuests, sale.deposit, sale.bookedDays, sale.calendarUpdatedAt], [false, null, null, [], null]);
  const odd = property({ legalStatus: "constructor", papersReady: true, parkingCapacity: "2", infrastructure: "solar" });
  assert.deepEqual([odd.legalLabel, odd.papersReady, odd.parkingCapacity, odd.infrastructure], [null, false, null, []]);
});
test("the form removes what no longer fits and names every new field when it is sent", () => {
  let s = f.emptyForm("id-12345678", "LY");
  for (const [key, v] of Object.entries({
    ...c.validDraft, ...daily, maxGuests: 4, deposit: 100, legalStatus: "other", papersReady: true, parkingCovered: true, parkingCapacity: 3, truckEntrance: true,
  })) if (key !== "images") s = f.setField(s, key, v);
  assert.deepEqual(f.stepErrors(s, 1), {});
  const monthly = f.setField(s, "rentPeriod", "monthly").fields;
  assert.deepEqual([monthly.maxGuests, monthly.deposit], [undefined, undefined]);
  assert.equal(f.setField(s, "purpose", "sale").fields.maxGuests, undefined);
  assert.equal(f.setField(s, "legalStatus", null).fields.papersReady, undefined);
  assert.equal(f.setField(s, "truckEntrance", false).fields.truckEntrance, undefined);
  const land = f.setField(s, "propertyType", "land").fields;
  assert.deepEqual([land.parkingCovered, land.parkingCapacity], [undefined, undefined]);
  const sent = f.formPayload(f.setField(f.setField(s, "maxGuests", null), "legalStatus", null));
  assert.deepEqual([sent.maxGuests, sent.legalStatus, sent.papersReady, sent.infrastructure, sent.deposit], [null, null, null, null, 100]);
  assert.deepEqual(re.validateProperty({ ...sent, images: ["https://e.com/1.jpg"] }), {});
});
test("an edit starts with the stored fields and changes nothing by itself", () => {
  const stored = { ...daily, maxGuests: 4, deposit: 100, legalStatus: "other", infrastructure: ["fiber"], parkingCapacity: 3 };
  const form = f.formOf(property(stored), null);
  for (const [key, v] of Object.entries(stored)) assert.deepEqual(form.fields[key], v, key);
  assert.equal(form.fields.papersReady, undefined);
  assert.deepEqual(f.changedFields(form, f.setField(form, "papersReady", true)), ["papersReady"]);
});

/* ---- calendar ---- */
test("only real days are days", () => {
  assert.ok(cal.parseDay("2028-02-29"));
  for (const d of ["2027-02-30", "2027-13-01", "2027-1-1", "", null, 20270101]) assert.equal(cal.parseDay(d), null, String(d));
  assert.equal(cal.dayKey(cal.addDays(cal.parseDay("2026-12-31")!, 1)), "2027-01-01");
});
test("a month starts on Saturday and has every day once", () => {
  const m = cal.monthDays(2027, 0); // 1 January 2027 is a Friday
  assert.equal(m.indexOf("2027-01-01"), 6);
  assert.equal(m[7], "2027-01-02");
  assert.equal(m.length % 7, 0);
  assert.equal(m.filter(Boolean).length, 31);
  assert.equal(cal.monthDays(2028, 1).filter(Boolean).length, 29);
});
test("only the changes of a calendar are sent", () => {
  assert.deepEqual(cal.bookedChanges(["2027-01-01", "2027-01-02"], new Set(["2027-01-02", "2027-01-05", "2027-01-04"])),
    { book: ["2027-01-04", "2027-01-05"], free: ["2027-01-01"] });
});

/* ---- zones ---- */
test("a circle holds what is near and survives its link", () => {
  const zone = z.circleZone(32.88721, 13.19129, 5);
  assert.equal(z.zoneText(zone), "c:32.8872,13.1913,5");
  assert.deepEqual(z.parseZone(z.zoneText(zone)), zone);
  assert.ok(z.zoneContains(zone, 32.9, 13.2));
  assert.ok(!z.zoneContains(zone, 32.95, 13.2));
  const b = z.zoneBounds(zone);
  assert.ok(b.south < 32.8872 && b.north > 32.8872 && b.west < 13.1913 && b.east > 13.1913);
});
test("a drawn shape is reduced, keeps its form and survives its link", () => {
  const line = Array.from({ length: 400 }, (_, i) => {
    const a = (i / 400) * 2 * Math.PI, r = 0.03 + 0.003 * Math.sin(9 * a);
    return { lat: 32.88 + r * Math.sin(a), lng: 13.19 + r * Math.cos(a) };
  });
  const zone = z.drawnZone(line)!;
  assert.ok(zone.points.length <= z.ZONE_MAX_POINTS && zone.points.length >= 8);
  assert.ok(z.zoneText(zone).length <= 1200);
  assert.deepEqual(z.parseZone(z.zoneText(zone)), zone);
  assert.ok(z.zoneContains(zone, 32.88, 13.19) && !z.zoneContains(zone, 32.92, 13.19));
});
test("what is not a zone is none", () => {
  for (const s of ["", "c:", "c:32,13", "c:32,13,0", "c:32,13,51", "c:32,13,2.5", "c:95,13,2", "c:x,13,2", "c:,,2", "p:32,13;33,14", "p:32,13;33,14;x", "p:1,1;1,1;1,1", "q:32,13,2", `p:${"32.1,13.1;".repeat(200)}`])
    assert.equal(z.parseZone(s), null, s.slice(0, 30));
  assert.equal(z.drawnZone([{ lat: 32, lng: 13 }, { lat: 32.0001, lng: 13 }, { lat: 32.0001, lng: 13.0001 }]), null);
});

/* ---- search ---- */
test("the new filters survive the trip through a link", () => {
  const params = {
    purpose: "rent", type: "tourist", period: "daily", infrastructure: "solar,fiber", legal: "certificate", papers: "1", covered: "1", garage: "2",
    truck: "1", guests: "6", from: "2027-01-03", to: "2027-01-05", zone: "c:32.8872,13.1913,5", sort: "cheapestPerMeter",
  };
  assert.deepEqual(q.queryParams(q.parseQuery(params)), params);
  assert.deepEqual(q.queryParams(q.parseQuery(Object.fromEntries(new URLSearchParams(q.listPath(q.parseQuery(params)).split("?")[1])))), params);
  assert.deepEqual(q.filterLabels(q.parseQuery(params), "د.ل").map((x) => x.key), ["infrastructure", "legal", "papers", "covered", "garage", "truck", "guests", "stay", "zone"]);
});
test("filters that do not fit are ignored", () => {
  const of = (p: Record<string, string>) => q.queryParams(q.parseQuery(p));
  assert.deepEqual(of({ purpose: "rent", period: "monthly", guests: "3", from: "2027-01-01", to: "2027-01-02" }), { purpose: "rent", period: "monthly" });
  assert.deepEqual(of({ type: "land", covered: "1", garage: "2", sort: "cheapestPerMeter", zone: "bad", legal: "gold" }), { type: "land" });
  assert.deepEqual(of({ purpose: "rent", period: "daily", from: "2027-01-05", to: "2027-01-02" }), { purpose: "rent", period: "daily", from: "2027-01-02", to: "2027-01-05" });
  assert.deepEqual(of({ purpose: "rent", period: "daily", to: "2027-01-02" }), { purpose: "rent", period: "daily", from: "2027-01-02", to: "2027-01-02" });
  assert.deepEqual(q.sortsOf(q.parseQuery({ purpose: "rent" })), ["newest", "cheapest"]);
  assert.deepEqual(q.sortsOf(q.parseQuery({ purpose: "sale" })), ["newest", "cheapest", "cheapestPerMeter"]);
});
test("matching the new filters", () => {
  const has = (params: Record<string, string>, over: Record<string, unknown>) => q.matches(q.parseQuery(params), property(over));
  assert.ok(has({ amenities: "parking" }, { amenities: [], parkingCapacity: 1 }) && has({ amenities: "ac" }, { amenities: [], infrastructure: ["central_ac"] }));
  assert.ok(!has({ amenities: "parking" }, { amenities: [] }));
  assert.ok(has({ garage: "2" }, { parkingCapacity: 2 }) && !has({ garage: "3" }, { parkingCapacity: 2 }) && !has({ garage: "1" }, {}));
  assert.ok(!has({ papers: "1" }, { legalStatus: "other" }) && has({ papers: "1", legal: "other" }, { legalStatus: "other", papersReady: true }));
  assert.ok(!has({ truck: "1" }, {}) && !has({ covered: "1" }, {}) && !has({ infrastructure: "solar" }, {}));
  const stay = { ...daily, period: "daily", from: "2027-01-03", to: "2027-01-05" };
  assert.ok(!has(stay, { ...daily, bookedDays: ["2027-01-05"] }) && has(stay, { ...daily, bookedDays: ["2027-01-06"] }) && has(stay, daily));
  assert.ok(!has({ ...stay, guests: "4" }, { ...daily, maxGuests: 3 }) && !has({ ...stay, guests: "4" }, daily));
  const zone = { zone: "c:32.8872,13.1913,5" };
  assert.ok(has(zone, { location: { lat: 32.89, lng: 13.19 } }) && !has(zone, { location: { lat: 32.1, lng: 13.19 } }) && !has(zone, { location: null }));
});

/* ---- requests ---- */
test("requests match the contract", () => {
  assert.deepEqual([Object.keys(rq.REQUEST_STATUSES), rq.REQUEST_LIMITS, rq.REQUESTS_PATH], [c.requests.statuses, c.requests.limits, c.requests.link]);
});
for (const x of c.requests.cases) test(`validateRequest: ${x.name}`, () => assert.deepEqual(rq.validateRequest({ ...c.requests.valid, ...x.set }), x.errors));
test("a request: its form, and when it is over", () => {
  assert.deepEqual(rq.setRequestField({ purpose: "rent", rentPeriod: "daily" }, "purpose", "sale"), { purpose: "sale" });
  assert.deepEqual(rq.setRequestField({ propertyType: "villa", rooms: 3 }, "propertyType", "land"), { propertyType: "land" });
  assert.deepEqual(rq.setRequestField({ note: "x" }, "note", ""), {});
  const r = rq.parseRequest("r", { ...c.requests.valid, status: "open", expiresAt: NOW });
  assert.ok(rq.isRequestOpen(r, NOW - 1) && !rq.isRequestOpen(r, NOW));
  assert.deepEqual([rq.requestStatusLabel(r, NOW - 1), rq.requestStatusLabel(r, NOW)], ["مفتوح", "انتهت مدته"]);
  assert.equal(rq.parseRequest("r", { status: "toString", budget: "x" }).status, "closed");
  assert.ok(rq.replyProblem("  ") && rq.replyProblem("نعم") && rq.replyProblem("x".repeat(501)));
  assert.equal(rq.replyProblem("عندي ما تطلبه"), null);
});

/* ---- projects ---- */
test("projects match the contract", () => {
  const p = c.projects;
  assert.deepEqual([Object.keys(pr.PROJECT_STAGES), pr.PROJECT_STATUSES, pr.PROJECT_REVIEW_FIELDS, pr.PROJECT_LIMITS, pr.PROJECTS_PATH],
    [p.stages, p.statuses, p.reviewFields, p.limits, p.link]);
});
for (const x of c.projects.cases) test(`validateProject: ${x.name}`, () => assert.deepEqual(pr.validateProject({ ...c.projects.valid, ...x.set }), x.errors));
test("a project is read, also a broken one", () => {
  const p = pr.parseProject("a", { ...c.projects.valid, deliveryMonth: "2028-06", status: "rejected", review: { reason: "بيانات", note: "ناقصة" }, units: 5 });
  assert.deepEqual([p.delivery, p.reviewReason, p.units, p.stageLabel], ["6/2028", "بيانات\nناقصة", 5, "قيد الإنشاء"]);
  const { images, ...rest } = c.projects.valid; // the form holds the photos on their own
  assert.deepEqual([p.fields, p.images], [{ ...rest, deliveryMonth: "2028-06", units: 5 }, images]);
  assert.equal(pr.parseProject("a", { stage: "ready", deliveryMonth: "2028-06" }).delivery, null);
  assert.deepEqual(pr.parseProject("a", { stage: "toString", images: "x", priceFrom: -1 }).stageLabel, "");
  assert.ok(pr.isProjectListed(pr.parseProject("a", { status: "removed", removedBy: "staff" })));
  assert.ok(!pr.isProjectListed(pr.parseProject("a", { status: "removed", removedBy: "owner" })));
  assert.deepEqual(pr.setProjectField({ stage: "building", deliveryMonth: "2028-06" }, "stage", "ready"), { stage: "ready" });
  assert.deepEqual(re.reviewDecisions(p), ["approve", "remove"]);
  assert.equal(re.reportedPropertyPath({ targetType: "real_estate", projectId: "a", targetUserId: "u" }, "r"), "/real-estate/projects/a?report=r");
});

/* ---- packages ---- */
test("packages match the contract, and are sold outside the addresses the app opens", () => {
  const p = c.packages;
  assert.deepEqual([k.PACKAGE_LIMITS, k.PACKAGE_DAYS, k.PACKAGE_FEATURE_DAYS, k.PACKAGE_PATH], [p.limits, p.days, p.featureDays, p.link]);
  assert.ok(!k.BUY_PACKAGE_PATH.startsWith("/real-estate"));
});
for (const x of c.packages.cases) test(`validatePackage: ${x.name}`, () => assert.deepEqual(k.validatePackage({ ...c.packages.valid, ...x.set }), x.errors));
test("offers and periods are read, broken ones left out", () => {
  const good = c.packages.valid;
  assert.deepEqual(k.parsePackages({ packages: [good, { ...good, price: 0 }, null, { ...good, id: 5 }] }).map((x) => x.id), [good.id]);
  assert.deepEqual([k.parsePackages(undefined), k.parsePackages({ packages: "x" })], [[], []]);
  const at = (ms: number) => ({ seconds: ms / 1000 });
  const all = k.parsePeriods({ periods: [
    { packageId: "b", name: "ب", featured: 2, startsAt: at(NOW + DAY), until: at(NOW + 31 * DAY) },
    { packageId: "a", name: "أ", featured: 5, used: 7, startsAt: at(NOW - DAY), until: at(NOW + DAY) },
    { name: "x" }, null,
  ] });
  assert.deepEqual(all.map((x) => [x.packageId, x.left]), [["a", 0], ["b", 2]]);
  assert.deepEqual(k.periodsNow(all, NOW).map((x) => x?.packageId), ["a", "b"]);
  assert.deepEqual(k.periodsNow(all, NOW + DAY).map((x) => x?.packageId), ["b", undefined]);
  assert.deepEqual(k.periodsNow([], NOW), [null, null]);
});
test("offices of a higher package come first, the others in any order", () => {
  const o = [1, 3, 1, 2].map((packagePriority, id) => ({ id, packagePriority }));
  assert.deepEqual(k.orderOffices(o, () => 0).map((x) => x.packagePriority), [3, 2, 1, 1]);
  let r = 1;
  assert.deepEqual(k.orderOffices(o, () => (r -= 0.1)).map((x) => x.id), [1, 3, 2, 0]);
});
