import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DAY, FRESH_MS, Matcher, SCAN_VALID_MS, eachText, findFiles, overview, placeOf, showRef, stateOf, useOf, whyNotPurge, whyNotTrash,
  readEnough, type FileRecord,
} from "../../lib/media-admin/core";

const NOW = Date.UTC(2027, 0, 1);
const file = (name: string, more: Partial<FileRecord> = {}): FileRecord =>
  ({ name, size: 100, type: "image/jpeg", created: NOW - 60 * DAY, ...more });
const link = (path: string) => `https://firebasestorage.googleapis.com/v0/b/b.app/o/${encodeURIComponent(path)}?alt=media&token=t`;

test("places: what is private, what may be deleted", () => {
  assert.equal(placeOf("listing-images/u/a.jpg").section, "listings");
  assert.equal(placeOf("users/u/avatar.jpg").section, "profiles");
  assert.equal(placeOf("users/u/dealer/stories/1.jpg").section, "stories");
  assert.equal(placeOf("users/u/dealer/gallery/1.jpg").section, "profiles");
  assert.equal(placeOf("users/u/service/1.jpg").section, "services");
  for (const p of ["private-docs/u/x.jpg", "chat-media/c/u/x.jpg", "users/u/reports/x.jpg", "users/u/part-searches/x.jpg",
    "listing-video-uploads/u/l/i/source.mp4", "listing-video-review/u/x.mp4", "media-admin/index.json.gz", "something-new/x.jpg"]) {
    assert.equal(placeOf(p).isPrivate, true, p);
    assert.equal(placeOf(p).deletable, false, p);
  }
  assert.deepEqual(placeOf("parts-images/u/x.jpg"), { section: "parts", isPrivate: false, deletable: true, isPublic: false });
  assert.equal(placeOf("electronics-images/u/x.jpg").deletable, false);
  assert.equal(placeOf("listing-videos/l/x.mp4").deletable, false);
});

test("a reference is found in every form it is written in", () => {
  const path = "listing-images/u1/1699-1-سيارة حمراء.jpg";
  const ways = [
    link(path),
    `https://www.bratshocar.com/_next/image?url=${encodeURIComponent(link(path))}&w=640&q=75`,
    path, `/${path}`, `gs://b.app/${path}`, `https://storage.googleapis.com/b.app/${encodeURI(path)}`,
    JSON.stringify({ images: [link(path)] }), `انظر ${link(path)} هنا`, link(path.normalize("NFD")),
  ];
  for (const text of ways) {
    const f = file(path);
    new Matcher([f, file("listing-images/u1/other.jpg")]).note(text, "listings/x");
    assert.equal(f.refCount, 1, text);
    assert.deepEqual(f.refs, ["listings/x"]);
  }
});

test("a folder that is named keeps its files; the folder of a whole person does not", () => {
  const a = file("stories/u1/s1/video.mp4"), b = file("stories/u1/s2/video.mp4");
  const m = new Matcher([a, b]);
  m.note("stories/u1/s1/", "stories/x");
  m.note("stories/u1", "users/u1");
  assert.equal(a.refCount, 1);
  assert.equal(b.refCount, undefined);
});

test("only the name is known: maybe used, never offered for deletion", () => {
  const f = file("listing-images/u1/1699-1-photo.jpg");
  new Matcher([f]).note("1699-1-photo.jpg", "listings/x");
  assert.equal(f.refCount, undefined);
  assert.equal(stateOf(f, NOW), "maybe");
  assert.ok(whyNotTrash(f, { readTime: NOW }, NOW));
});

test("references are counted once per document and five are kept", () => {
  const f = file("listing-images/u1/a.jpg");
  const m = new Matcher([f]);
  for (let i = 0; i < 8; i++) {
    m.note(link(f.name), `listings/${i}`);
    if (i < 5) m.note(f.name, `listings/${i}`);
  }
  assert.equal(f.refs!.length, 5);
  assert.equal(f.refCount, 8);
});

test("a broken link or an empty list breaks nothing", () => {
  const f = file("listing-images/u1/50%.jpg");
  new Matcher([f]).note("listing-images/u1/50%.jpg", "listings/x");
  assert.equal(f.refCount, 1);
  new Matcher([]).note("%E0%A4%A", "listings/x");
});

test("eachText reads nested values, map keys and references, not bytes", () => {
  const seen: string[] = [];
  eachText({ fields: {
    images: { arrayValue: { values: [{ stringValue: "a" }, { mapValue: { fields: { url: { stringValue: "b" } } } }] } },
    ref: { referenceValue: "c" }, n: { integerValue: "5" }, raw: { bytesValue: "d" },
  } }, (t) => seen.push(t));
  assert.deepEqual(seen, ["images", "a", "url", "b", "ref", "c", "n", "raw"]);
});

test("states", () => {
  assert.equal(stateOf(file("listing-images/u/a.jpg", { refCount: 1 }), NOW), "used");
  assert.equal(stateOf(file("listing-images/u/a.jpg"), NOW), "unused");
  assert.equal(stateOf(file("listing-images/u/a.jpg", { created: NOW - FRESH_MS + 1 }), NOW), "recent");
  assert.equal(stateOf(file("electronics-images/u/a.jpg"), NOW), "kept");
});

test("uses: private records show no id", () => {
  assert.equal(useOf("listings/1"), "listing");
  assert.equal(useOf("dealerStories/1"), "story");
  assert.equal(useOf("real_estate_private/1"), "other");
  assert.equal(useOf("users/u/notifications/1"), "other");
  assert.deepEqual(showRef("chats/c/messages/m"), { use: "other", label: "سجل آخر" });
  assert.equal(showRef("listings/1").href, "/listings/1");
  assert.equal(showRef("partsItems/1").href, "/parts/item/1");
  assert.equal(useOf("partsStores/u"), "store");
  assert.equal(useOf("partsItemsPrivate/1"), "other");
});

const files = [
  file("listing-images/u1/a.jpg", { size: 10, hash: "h", refs: ["listings/L1"], refCount: 1 }),
  file("listing-images/u2/b.jpg", { size: 10, hash: "h" }),
  file("stories/u1/s/c.mp4", { size: 900, type: "video/mp4", refs: ["chats/secret"], refCount: 1, created: NOW }),
];

test("search and filters", () => {
  const names = (q: Parameters<typeof findFiles>[1]) => findFiles(files, q, NOW).map((f) => f.name.split("/").pop());
  assert.deepEqual(names({}), ["c.mp4", "a.jpg", "b.jpg"]);
  assert.deepEqual(names({ q: "l1" }), ["a.jpg"]);
  assert.deepEqual(names({ q: "secret" }), []);
  assert.deepEqual(names({ section: "stories" }), ["c.mp4"]);
  assert.deepEqual(names({ type: "image", state: "unused" }), ["b.jpg"]);
  assert.deepEqual(names({ use: "listing" }), ["a.jpg"]);
  assert.deepEqual(names({ repeated: true }), ["a.jpg", "b.jpg"]);
  assert.deepEqual(names({ sort: "big" })[0], "c.mp4");
});

test("totals", () => {
  const o = overview({ files, trash: [file("x/y", { size: 7 })], hidden: { videos: { count: 2, size: 50 } } }, NOW);
  assert.deepEqual(o.total, { count: 3, size: 920 });
  assert.deepEqual(o.states.unused, { count: 1, size: 10 });
  assert.deepEqual(o.repeated, { count: 1, size: 10 });
  assert.deepEqual(o.trash, { count: 1, size: 7 });
  assert.deepEqual(o.hidden, { count: 2, size: 50 });
  assert.equal(o.sections[0].section, "stories");
});

test("a scan that read too little is thrown away", () => {
  assert.equal(readEnough(0, null), false);
  assert.equal(readEnough(0, 357), false);
  assert.equal(readEnough(300, 357), false);
  assert.equal(readEnough(350, 357), true);
  assert.equal(readEnough(10, null), true);
});

test("the trash takes only what a fresh scan calls unused", () => {
  const f = files[1];
  assert.equal(whyNotTrash(f, { readTime: NOW - 1000 }, NOW), null);
  assert.ok(whyNotTrash(f, { readTime: NOW - SCAN_VALID_MS - 1 }, NOW));
  assert.ok(whyNotTrash(files[0], { readTime: NOW }, NOW));
  assert.ok(whyNotTrash(undefined, { readTime: NOW }, NOW));
});

test("for good: only after a later scan that found nothing", () => {
  const t = file("listing-images/u/a.jpg", { created: NOW });
  assert.ok(whyNotPurge(t, { readTime: NOW - 1 }));
  assert.equal(whyNotPurge(t, { readTime: NOW + 1 }), null);
  assert.ok(whyNotPurge({ ...t, refCount: 1 }, { readTime: NOW + 1 }));
  assert.ok(whyNotPurge({ ...t, maybe: true }, { readTime: NOW + 1 }));
});
