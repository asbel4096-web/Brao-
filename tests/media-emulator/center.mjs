/**
 * مركز الوسائط من أوله إلى آخره على محاكيات Firebase (Firestore 8085، Storage 9195، Auth 9095) وخادم الموقع على 3042.
 * الخادم يتصل بالتخزين عبر old-files-proxy.mjs (9196) كي تبدو ملفات «unused» قديمة.
 * node tests/media-emulator/center.mjs — مشروع تجريبي demo-media فقط.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
Object.assign(process.env, {
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8085", FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9195",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9095", GCLOUD_PROJECT: "demo-media",
});
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const B = "demo-media.appspot.com", SITE = "http://127.0.0.1:3042";
const app = initializeApp({ projectId: "demo-media", storageBucket: B });
const db = getFirestore(app), bucket = getStorage(app).bucket(), auth = getAuth(app);
const link = (p, t = "tok") => `https://firebasestorage.googleapis.com/v0/b/${B}/o/${encodeURIComponent(p)}?alt=media&token=${t}`;

await Promise.all([
  fetch("http://127.0.0.1:8085/emulator/v1/projects/demo-media/databases/(default)/documents", { method: "DELETE" }),
  fetch("http://127.0.0.1:9095/emulator/v1/projects/demo-media/accounts", { method: "DELETE" }),
  bucket.deleteFiles({ force: true }),
]);

async function person(uid, data) {
  await auth.createUser({ uid, email: `${uid}@demo.test`, password: "demo-pass-1", ...(data.authPhoto ? { photoURL: data.authPhoto } : {}) });
  await db.doc(`users/${uid}`).set(data.doc);
  const r = await fetch("http://127.0.0.1:9095/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: `${uid}@demo.test`, password: "demo-pass-1", returnSecureToken: true }),
  });
  return (await r.json()).idToken;
}
const P = {
  listing: "listing-images/u1/1-1-سيارة حمراء.jpg", avatar: "users/u1/avatar_1.jpg", sub: "listing-images/u1/sub.jpg",
  named: "listing-images/u1/only-name.jpg", unused: "listing-images/u1/unused.jpg", unused2: "stories/u1/s9/unused.jpg",
  recent: "listing-images/u1/recent.jpg", electronics: "electronics-images/u1/free.jpg", secret: "private-docs/u1/passport.jpg",
  chat: "chat-media/c1/u1/hello.jpg", replaced: "listing-images/u1/replaced.jpg",
};
const admin = await person("boss", { doc: { isAdmin: true, role: "admin" } });
const moderator = await person("mod", { doc: { isAdmin: true, role: "moderator" } });
const user = await person("u1", { doc: { name: "x" }, authPhoto: link(P.avatar) });
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
await Promise.all(Object.values(P).map((p) => bucket.file(p).save(Buffer.concat([png, Buffer.from(p === P.unused ? "same" : p)]), {
  resumable: false, contentType: "image/png", metadata: { metadata: { firebaseStorageDownloadTokens: "tok" } } })));
await bucket.file("listing-images/u2/copy.jpg").save(Buffer.concat([png, Buffer.from("same")]), { resumable: false, contentType: "image/png" });
const batch = db.batch();
batch.set(db.doc("listings/L1"), { images: [link(P.listing)], title: "x" });
batch.set(db.doc("listings/L1/changes/c1/deep/d1"), { old: [{ url: `/_next/image?url=${encodeURIComponent(link(P.sub))}&w=64` }] });
batch.set(db.doc("posts/p1"), { note: "only-name.jpg", other: link("listing-images/u2/copy.jpg") });
batch.set(db.doc("adminLogs/old"), { targetType: "media", after: { files: [P.unused] } });
for (let i = 0; i < 350; i++) batch.set(db.doc(`filler/${String(i).padStart(4, "0")}`), { i });
await batch.commit();

const call = async (token, path, body) => {
  const r = await fetch(`${SITE}${path}`, { method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const ok = (name) => console.log("ok", name);

for (const [who, token] of [["guest", ""], ["user", user], ["moderator", moderator]])
  for (const [path, body] of [["/api/admin/media"], ["/api/admin/media/errors"], ["/api/admin/media/scan", { action: "start" }],
    ["/api/admin/media/trash", { action: "trash", names: [P.unused] }]]) {
    const r = await call(token, path, body);
    assert.ok([401, 403].includes(r.status), `${who} ${path} ${r.status}`);
  }
ok("only admins get in");

assert.equal((await call(admin, "/api/admin/media/trash", { action: "trash", names: [P.unused] })).status, 409);
ok("no deletion before a scan");
const cost = await call(admin, "/api/admin/media?view=cost");
assert.ok(cost.docs >= 357, String(cost.docs));
ok(`expected reads: ${cost.docs}`);

async function scan() {
  await new Promise((r) => setTimeout(r, 2500)); // اللقطة قبل ثانيتين من بدء القراءة
  const s = await call(admin, "/api/admin/media/scan", { action: "start" });
  assert.equal(s.ok, true, JSON.stringify(s));
  assert.equal((await call(admin, "/api/admin/media/scan", { action: "start" })).scan.id, s.scan.id, "a second start joins");
  for (let i = 0; i < 20; i++) {
    const r = await call(admin, "/api/admin/media/scan", { action: "step", id: s.scan.id });
    assert.equal(r.ok, true, JSON.stringify(r));
    if (r.scan?.phase === "done") return r.scan;
  }
  assert.fail("the scan did not end");
}
const done = await scan();
assert.equal(done.docs, cost.docs, "every document was read");
ok(`scan: ${done.files} files, ${done.docs} documents`);

const all = async () => Object.fromEntries((await call(admin, "/api/admin/media")).items.map((f) => [f.name, f]));
let f = await all();
assert.equal(f[P.listing].state, "used");
assert.equal(f[P.listing].refs[0].href, "/listings/L1");
assert.equal(f[P.sub].state, "used", "a link inside a subcollection");
assert.equal(f[P.avatar].state, "used", "the photo of a sign-in account");
assert.equal(f[P.named].state, "maybe");
assert.equal(f[P.electronics].state, "kept");
assert.equal(f[P.recent].state, "recent");
assert.equal(f[P.unused].state, "unused", "the log of the trash is not a use");
assert.ok(!f[P.secret] && !f[P.chat], "private files have no name here");
assert.equal((await fetch(f[P.listing].url)).status, 200, "the picture opens");
const o = (await call(admin, "/api/admin/media?view=overview")).index.overview;
assert.equal(o.hidden.count, 2);
assert.equal(o.repeated.count, 1);
assert.equal((await call(admin, `/api/admin/media?q=passport`)).total, 0);
ok("states, private files, repeated files");

const idx = bucket.file("media-admin/index.json.gz");
const unauth = await fetch(`http://127.0.0.1:9195/v0/b/${B}/o/${encodeURIComponent("media-admin/index.json.gz")}?alt=media`, { headers: { Authorization: `Bearer ${user}` } });
assert.equal(unauth.status, 403, "the rules let no client read the index");
ok("the index is private");

const { gunzipSync, gzipSync } = await import("node:zlib");
/** يجعل الملفات أقدم في الفهرس وفي التخزين معاً: المحاكي لا يسمح بتغيير وقت الإنشاء. */
async function patchIndex(change) {
  let [raw] = await idx.download({ decompress: false });
  if (raw[0] === 0x1f) raw = gunzipSync(raw);
  const v = JSON.parse(raw.toString());
  change(v);
  await idx.save(gzipSync(JSON.stringify(v)), { resumable: false, contentType: "application/gzip" });
}
const trash = (action, ...names) => call(admin, "/api/admin/media/trash", { action, names });
let r = await trash("trash", P.listing, P.named, P.recent, P.electronics, P.secret, "nothing/here.jpg");
assert.deepEqual(r.done, []);
assert.equal(r.refused.length, 6);
ok("used, maybe used, recent, protected, private and unknown files are refused");

// ملف يبدو قديماً في الفهرس لكن وقته في التخزين مختلف = استُبدل بعد الفحص.
await patchIndex((v) => { for (const x of v.files) if (x.name === P.replaced) x.created -= 40 * 864e5; });
r = await trash("trash", P.replaced);
assert.match(r.refused[0].why, /تغيّر/);
assert.ok((await bucket.file(P.replaced).exists())[0]);
ok("a file replaced after the scan stays");

await patchIndex((v) => { v.readTime -= 61 * 60_000; });
r = await trash("trash", P.unused);
assert.match(r.refused[0].why, /ساعة/);
ok("an old scan deletes nothing");

const there = async (p) => (await bucket.file(p).exists())[0];
await scan();
r = await trash("trash", P.unused, P.unused2);
assert.deepEqual(r.done.sort(), [P.unused, P.unused2].sort(), JSON.stringify(r));
assert.ok(!(await there(P.unused)) && (await there(`media-trash/${P.unused}`)));
f = await all();
assert.ok(!f[P.unused], "gone from the list at once");
ok("unused files go to the trash");

r = await trash("purge", P.unused);
assert.deepEqual(r.done, []);
ok("nothing is deleted for good before another scan");

r = await trash("restore", P.unused);
assert.deepEqual(r.done, [P.unused]);
const [meta] = await bucket.file(P.unused).getMetadata();
assert.equal(meta.metadata?.firebaseStorageDownloadTokens, "tok", "the old links work again");
assert.equal(meta.contentType, "image/png");
assert.ok(!(await there(`media-trash/${P.unused}`)));
ok("a restored file is as it was");

await db.doc("posts/late").set({ url: link(P.unused2) });
await scan();
let t = (await call(admin, "/api/admin/media?view=trash")).items;
assert.equal(t.length, 1);
assert.match(t[0].keep, /ارتباط/);
assert.deepEqual((await trash("purge", P.unused2)).done, []);
ok("a file in the trash that a document names is not deleted");

await db.doc("posts/late").delete();
await scan();
assert.deepEqual((await trash("purge", P.unused2)).done, [P.unused2]);
assert.ok(!(await there(`media-trash/${P.unused2}`)));
ok("deleted for good after a clean scan");

const logs = (await db.collection("adminLogs").where("targetType", "==", "media").get()).docs.map((d) => d.data().action);
for (const a of ["media_scan_start", "media_trash", "media_restore", "media_purge"]) assert.ok(logs.includes(a), a);
ok("every action is in the admin log");

const s1 = await call(admin, "/api/admin/media/scan", { action: "start" });
const both = await Promise.all([0, 1].map(() => call(admin, "/api/admin/media/scan", { action: "step", id: s1.scan.id })));
assert.ok(both.every((x) => x.ok || x.status === 410), JSON.stringify(both));
ok("two steps at once do no harm");

const error = { kind: "listing", media: "image", stage: "rejected", reason: "size", bytes: 3e7, platform: "web", version: "1", name: "secret.jpg" };
assert.equal((await call("", "/api/media/errors", error)).status, 401);
assert.equal((await call(user, "/api/media/errors", { ...error, reason: "<b>" })).status, 400);
for (let i = 0; i < 3; i++) assert.equal((await call(user, "/api/media/errors", error)).ok, true);
const rows = await db.collection("mediaErrors").get();
assert.equal(rows.size, 1, "one document per person, day and reason");
assert.equal(rows.docs[0].data().count, 3);
assert.ok(!JSON.stringify([rows.docs[0].id, rows.docs[0].data()]).match(/u1|secret/));
assert.equal((await call(admin, "/api/admin/media/errors?days=1")).items[0].count, 3);
ok("errors: signed in only, counted, without names");

const set = (b) => call(admin, "/api/admin/media-settings", b);
assert.equal((await set({ ratios: { listing: "4:3" }, photos: { listing: { side: 9000 } }, videos: {} })).status, 400);
assert.equal((await set({ ratios: { parts: "4:3" }, photos: { listing: { side: 1600, mb: null } }, videos: { story: { seconds: 20 } } })).ok, true);
let c = (await db.doc("config/media").get()).data();
assert.deepEqual([c.ratios, c.photos, c.videos], [{ parts: "4:3" }, { listing: { side: 1600 } }, { story: { seconds: 20 } }]);
assert.equal((await set({ ratios: { parts: "16:9" } })).ok, true);
c = (await db.doc("config/media").get()).data();
assert.deepEqual([c.ratios, c.photos], [{ parts: "16:9" }, { listing: { side: 1600 } }], "the old page keeps the new fields");
assert.equal((await set({ ratios: {}, appSizes: "no" })).status, 400);
assert.equal((await set({ ratios: {}, appSizes: false })).ok, true);
assert.equal((await db.doc("config/media").get()).data().appSizes, false);
ok("settings");
console.log("ALL OK");
