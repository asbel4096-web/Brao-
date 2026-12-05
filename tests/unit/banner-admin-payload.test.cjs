const test = require("node:test");
const { equal, deepEqual } = require("node:assert/strict");
const m = require("../../.unit-build/banners/admin-payload.js");

// What the server stores for startDay / endDay: 00:00 and 23:59:59 Libya time (UTC+2) of that day.
const dayStart = (y, mo, d) => Date.UTC(y, mo - 1, d) - 7_200_000;
const dayEnd = (y, mo, d) => dayStart(y, mo, d) + 86_400_000 - 1000;

const url = (name) =>
  `https://firebasestorage.googleapis.com/v0/b/demo-bucket/o/homepage%2Fbanners%2Fc1%2F${name}?alt=media&token=t`;
const PHONE = url("phone_1.jpg");
const WIDE = url("wide_1.png");
const UPDATED = 1765000000123;

/** An adminBannerList campaign (B5). */
const original = {
  id: "c1",
  state: "published",
  displayState: "running",
  title: "عرض الشتاء",
  subtitle: "خصم خاص",
  mobileImageUrl: PHONE,
  imageUrl: WIDE,
  destination: { v: 1, type: "listing", id: "abc", label: "إعلان: سيارة" },
  startAt: dayStart(2026, 12, 1),
  endAt: dayEnd(2026, 12, 31),
  order: 1,
  placements: ["home_hero", "web_home"],
  countries: ["LY"],
  live: true,
  syncProblem: false,
  updatedAt: UPDATED,
};
const base = { id: "c1", expectedUpdatedAt: UPDATED };
const edit = (over, c = original) => m.buildSavePayload(c, { ...m.formOf(c), ...over }, c.id);

test("new payload", () => {
  const form = {
    title: " عرض ",
    subtitle: "خصم",
    mobileImageUrl: PHONE,
    imageUrl: WIDE,
    linkText: "/listings/abc",
    startDay: "2026-12-10",
    endDay: "2026-12-20",
    enabled: true,
  };
  deepEqual(m.buildSavePayload(null, form, "n1"), {
    id: "n1",
    title: "عرض",
    subtitle: "خصم",
    mobileImageUrl: PHONE,
    imageUrl: WIDE,
    linkText: "/listings/abc",
    startDay: "2026-12-10",
    endDay: "2026-12-20",
    publish: true,
  });
  // Empty strings are left out; no placements or countries, so the server defaults apply.
  const draft = m.buildSavePayload(null, { ...m.formOf(null), mobileImageUrl: PHONE, enabled: false }, "n2");
  deepEqual(draft, { id: "n2", mobileImageUrl: PHONE, publish: false });
  equal("placements" in draft, false);
  equal("countries" in draft, false);
});

test("existing sends only changes", () => {
  deepEqual(edit({ title: "عرض الصيف" }), { ...base, title: "عرض الصيف" });
  deepEqual(edit({ mobileImageUrl: url("phone_2.jpg") }), { ...base, mobileImageUrl: url("phone_2.jpg") });
  // Nothing changed: only the id and the expected version.
  deepEqual(edit({}), base);
  deepEqual(edit({ title: "  عرض الشتاء " }), base);
  // Never `publish` for an existing campaign (the switch goes through adminBannerSetState).
  deepEqual(edit({ enabled: false }), base);
  const draft = { ...original, state: "draft", displayState: "draft" };
  deepEqual(edit({ enabled: true }, draft), base);
});

test("clear sends null", () => {
  deepEqual(edit({ subtitle: "" }), { ...base, subtitle: null });
  deepEqual(edit({ subtitle: "   " }), { ...base, subtitle: null });
  deepEqual(edit({ title: "", imageUrl: "" }), { ...base, title: null, imageUrl: null });
  // The link is cleared with "": the server reads `linkText: null` as an unknown link (B5: '' clears too).
  deepEqual(edit({ linkText: "" }), { ...base, linkText: "" });
});

test("unchanged link is not sent", () => {
  equal(m.formOf(original).linkText, "/listings/abc");
  equal("linkText" in edit({ linkText: "/listings/abc", title: "x" }), false);
  equal("linkText" in edit({ linkText: " /listings/abc " }), false);
  const ext = { ...original, destination: { v: 1, type: "external", url: "https://example.com/offer" } };
  equal("linkText" in edit({ title: "x" }, ext), false);
  const none = { ...original };
  delete none.destination;
  deepEqual(edit({}, none), base);
  deepEqual(edit({ linkText: "/traders/u1" }), { ...base, linkText: "/traders/u1" });
});

test("dates", () => {
  const f = m.formOf(original);
  // The server's 00:00 / 23:59:59 Libya read back as the same days (no off-by-one).
  equal(f.startDay, "2026-12-01");
  equal(f.endDay, "2026-12-31");
  deepEqual(edit({ startDay: "2026-12-10" }), { ...base, startDay: "2026-12-10" });
  deepEqual(edit({ startDay: "" }), { ...base, startDay: null });
  deepEqual(edit({ endDay: "2027-01-05" }), { ...base, endDay: "2027-01-05" });
  deepEqual(edit({ endDay: "" }), { ...base, endDay: null });
  // A start set in the app with a time (14:30 Libya) reads as its day and is not resent.
  const timed = { ...original, startAt: dayStart(2026, 12, 1) + 14.5 * 3_600_000 };
  equal(m.formOf(timed).startDay, "2026-12-01");
  deepEqual(edit({}, timed), base);
  // 23:59:59 Libya is still that day; midnight Libya is the next one.
  equal(m.formOf({ ...original, startAt: Date.UTC(2026, 11, 1, 21, 59, 59) }).startDay, "2026-12-01");
  equal(m.formOf({ ...original, startAt: Date.UTC(2026, 11, 1, 22, 0, 0) }).startDay, "2026-12-02");
});

test("moveInOrder", () => {
  deepEqual(m.moveInOrder(["a", "b", "c"], "c", -1), ["a", "c", "b"]);
  deepEqual(m.moveInOrder(["a", "b", "c"], "a", 1), ["b", "a", "c"]);
  deepEqual(m.moveInOrder(["a", "b", "c"], "a", -1), ["a", "b", "c"]);
  deepEqual(m.moveInOrder(["a", "b", "c"], "c", 1), ["a", "b", "c"]);
  deepEqual(m.moveInOrder(["a", "b", "c"], "x", -1), ["a", "b", "c"]);
  const ids = ["a", "b"];
  m.moveInOrder(ids, "b", -1);
  deepEqual(ids, ["a", "b"]);
});

test("linkTextOf", () => {
  equal(m.linkTextOf({ type: "listing", id: "abc" }), "/listings/abc");
  equal(m.linkTextOf({ type: "external", url: "https://example.com/x" }), "https://example.com/x");
  equal(m.linkTextOf(undefined), "");
  equal(m.linkTextOf({ type: "screen", id: "dealers" }), "/traders");
  equal(m.linkTextOf({ type: "section", id: "cars" }), "/listings?category=cars");
  equal(m.linkTextOf({ type: "banner", id: "b1" }), "");
});

test("formOf", () => {
  // A new campaign: every text empty and the switch on (R-W3-b).
  deepEqual(m.formOf(null), {
    title: "",
    subtitle: "",
    mobileImageUrl: "",
    imageUrl: "",
    linkText: "",
    startDay: "",
    endDay: "",
    enabled: true,
  });
  deepEqual(m.formOf(original), {
    title: "عرض الشتاء",
    subtitle: "خصم خاص",
    mobileImageUrl: PHONE,
    imageUrl: WIDE,
    linkText: "/listings/abc",
    startDay: "2026-12-01",
    endDay: "2026-12-31",
    enabled: true,
  });
  equal(m.formOf({ ...original, state: "paused", displayState: "paused" }).enabled, false);
  const bare = {
    id: "c2",
    state: "draft",
    displayState: "draft",
    order: 2,
    placements: ["home_hero"],
    countries: [],
    live: false,
    syncProblem: false,
    updatedAt: 1,
  };
  deepEqual(m.formOf(bare), { ...m.formOf(null), enabled: false });
});

test("rebaseForm keeps the admin's edits and takes the rest from the fresh campaign", () => {
  const was = m.formOf(original);
  const typed = { ...was, title: "عنوان جديد" };
  // Paused meanwhile, and the subtitle changed elsewhere: the typed title stays.
  const fresh = { ...original, state: "paused", displayState: "paused", subtitle: "نص آخر", updatedAt: UPDATED + 5 };
  deepEqual(m.rebaseForm(typed, was, fresh), { ...m.formOf(fresh), title: "عنوان جديد" });
  // After a save the sent values are the base, so the server's form of each value replaces them.
  const sent = { ...was, linkText: "https://www.bratshocar.com/traders/u1" };
  const saved = { ...original, destination: { v: 1, type: "account", id: "u1" }, updatedAt: UPDATED + 9 };
  deepEqual(m.rebaseForm(sent, sent, saved), m.formOf(saved));
  equal(m.rebaseForm(sent, sent, saved).linkText, "/traders/u1");
});

test("rebaseForm: a field changed here and elsewhere keeps the old base (S3); a one-sided edit rebases", () => {
  const was = m.formOf(original);
  const typed = { ...was, title: "عنوان جديد", endDay: "2027-01-15" };
  // Another admin changed the typed title to something else: no rebase, so the next save gets S3.
  const theirs = { ...original, title: "عنوان آخر", updatedAt: UPDATED + 5 };
  equal(m.rebaseForm(typed, was, theirs), null);
  // The same for a cleared field, and for one conflicting field among others.
  equal(m.rebaseForm(typed, was, { ...original, endAt: undefined, updatedAt: UPDATED + 5 }), null);
  equal(m.rebaseForm({ ...was, subtitle: "نص" }, was, { ...original, subtitle: "", updatedAt: UPDATED + 5 }), null);
  // Elsewhere the same value was typed: nothing is lost, so the form rebases.
  const same = { ...theirs, title: "عنوان جديد" };
  deepEqual(m.rebaseForm(typed, was, same), { ...m.formOf(same), endDay: "2027-01-15" });
  // One-sided: the admin's title, another admin's subtitle and pause; the fresh base comes in.
  const other = { ...original, subtitle: "نص آخر", state: "paused", displayState: "paused", updatedAt: UPDATED + 7 };
  deepEqual(m.rebaseForm(typed, was, other), { ...m.formOf(other), title: "عنوان جديد", endDay: "2027-01-15" });
  // Nothing typed (switch or reorder): the fresh campaign as it is.
  deepEqual(m.rebaseForm(was, was, theirs), m.formOf(theirs));
});
