// Fills the local emulators with made-up data. Refuses to run against a real project.
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error("Run npm run dev:local. This script works with the emulators only.");
initializeApp({ projectId: "demo-auto-reply" });
const db = getFirestore(), auth = getAuth(), now = new Date(), T = "bratsho-car", day = 864e5;
const stamp = { tenantId: T, createdAt: now, updatedAt: now };
const people = [["local-admin", "admin@example.com", null], ["local-owner", "owner@example.com", "tenant_owner"], ["local-moderator", "moderator@example.com", "moderator"], ["local-viewer", "viewer@example.com", "viewer"]];
for (const [uid, email, role] of people) {
  await auth.createUser({ uid, email, emailVerified: true, password: "local-only-password" }).catch((e) => { if (e.code !== "auth/uid-already-exists") throw e; });
  if (role) await db.doc(`autoReplyMembers/${T}_${uid}`).set({ ...stamp, uid, email, role, status: "active" });
}
await db.doc(`autoReplyTenants/${T}`).set({ ...stamp, name: "براتشو كار", status: "active" });
await db.doc(`autoReplySettings/${T}`).set({ ...stamp, status: "active", emergencyStop: false, ai: { enabled: false, dailyLimitUsd: 0.5, monthlyLimitUsd: 5 }, retentionDays: 90, allowedDomains: [], shareListingPhone: false, listingSource: "bratsho_car" });
await db.doc(`autoReplyPrompts/${T}`).set({ ...stamp, status: "active", businessName: "براتشو كار", phone: "0910000000", address: "طرابلس", website: "https://www.bratshocar.com", version: 1 });
await db.doc(`autoReplySubscriptions/${T}`).set({ ...stamp, planId: "enterprise", status: "trialing", renewsAt: new Date(+now + 30 * day) });
await db.doc("listings/demo0001").set({ title: "هيونداي سوناتا 2016", brand: "هيونداي", model: "سوناتا", year: 2016, price: 33000, city: "طرابلس", status: "approved" });
const policy = { price_inquiry: "auto", availability_inquiry: "auto", location_inquiry: "auto", phone_number_request: "auto", vehicle_details: "auto", app_download: "auto", purchase_intent: "review", complaint: "review", unknown: "review", spam: "ignore", offensive_content: "ignore" };
const account = (platform, externalId, name, o = {}) => db.doc(`autoReplyAccounts/${platform}_${externalId}`).set({ ...stamp, platform, externalId, name, username: null, connection: "facebook_login", linkedPageId: null, status: "active", automationEnabled: true, mode: "hybrid", categoryPolicy: policy, minConfidence: 0.75, nestedComments: "review", webhookSubscribed: true, connectedBy: null, ...o });
await account("facebook", "1001", "براتشو كار"); await account("instagram", "2001", "براتشو كار", { username: "bratsho.demo", mode: "manual" });
await account("facebook", "1002", "معرض تجريبي", { status: "pending_selection", mode: "manual", webhookSubscribed: false });
await db.doc("autoReplyRules/demoRule1").set({ ...stamp, status: "active", name: "الضمان", enabled: true, priority: 80, match: "partial", keywords: ["ضمان", "كفالة"], intent: "vehicle_details", action: "reply", reply: "أهلاً بك، تفاصيل الضمان تختلف من سيارة إلى أخرى. اتصل بنا على {phone}.", accountIds: [], postIds: [] });
await db.doc("autoReplyPosts/facebook_1001__p1").set({ ...stamp, accountId: "facebook_1001", postId: "p1", text: "هيونداي سوناتا 2016 للبيع، حالة ممتازة", kind: "photo", publishedAt: new Date(+now - 3600000), commentsCount: 11, fetchedAt: now, permalink: "https://www.facebook.com/", listingId: "demo0001", expireAt: new Date(+now + 90 * day) });
const demo = [["كيا سبورتاج 2018 فل الفل، ماشية 80 ألف", "photo"], ["تويوتا كامري 2015، تكييف وكهرباء تعمل بحالة ممتازة", "album"], ["جولة سريعة داخل هيونداي توسان 2020", "reel"], ["", "photo"], ["مرسيدس C200 موديل 2012 وارد أوروبا", "video"], ["نشتري سيارتك نقداً، تواصل معنا", "text"], ["عروض نهاية السنة على كل السيارات", "photo"]];
for (let i = 0; i < 42; i++) { const [text, kind] = demo[i % demo.length], ig = i % 3 === 1, a = ig ? "instagram_2001" : "facebook_1001", postId = `post${i}`; await db.doc(`autoReplyPosts/${a}__${postId}`).set({ ...stamp, accountId: a, postId, text, kind, permalink: ig ? "https://www.instagram.com/" : "https://www.facebook.com/", image: null, publishedAt: new Date(+now - (i * 1.7 + 0.2) * day), commentsCount: (i * 7) % 40, listingId: null, linkedBy: null, fetchedAt: now, expireAt: new Date(+now + 90 * day) }); }
for (const a of ["facebook_1001", "instagram_2001"]) await db.doc(`autoReplyAccounts/${a}`).update({ postsSyncedAt: now });

const url = "https://www.bratshocar.com/listings/demo0001";
const rows = [
  ["facebook", "تنفع لعائلة من ستة أشخاص؟ نبي سيارة واسعة للسفر", "unknown", "awaiting_review", "pending", null, ["ai_off", "category_review"], 0],
  ["instagram", "كم آخر سعر؟", "price_inquiry", "awaiting_review", "pending", `أهلاً بك، سعر هيونداي سوناتا 2016 هو 33,000 د.ل. التفاصيل: ${url}`, ["manual_mode"], 0.92],
  ["facebook", "انا نبيها، كيف نوصلكم؟", "purchase_intent", "awaiting_review", "pending", "أهلاً بك، يمكنك التواصل معنا على 0910000000.", ["category_review"], 0.92],
  ["facebook", "ليا يومين نتصل ومحدش يرد", "complaint", "awaiting_review", "pending", null, ["needs_person"], 0.9],
  ["facebook", "شن سعرها؟", "price_inquiry", "published", "auto_approved", `أهلاً بك، سعر هيونداي سوناتا 2016 هو 33,000 د.ل. التفاصيل: ${url}`, [], 0.92],
  ["facebook", "مازالت موجودة؟", "availability_inquiry", "published", "auto_approved", `أهلاً بك، هيونداي سوناتا 2016 ما زالت متوفرة. التفاصيل: ${url}`, [], 0.92],
  ["facebook", "فيها ضمان؟", "vehicle_details", "published", "auto_approved", "أهلاً بك، تفاصيل الضمان تختلف من سيارة إلى أخرى. اتصل بنا على 0910000000.", [], 1],
  ["instagram", "where are you located?", "location_inquiry", "published", "approved", "Hello, the location is طرابلس.", [], 0.92],
  ["facebook", "وين مكانكم", "location_inquiry", "failed", "auto_approved", "أهلاً بك، الموقع: طرابلس.", [], 0.92],
  ["facebook", "ما شاء الله تبارك الله", "unknown", "skipped", "none", null, ["small_talk"], 1],
  ["facebook", "زيادة متابعين بسعر رخيص", "spam", "skipped", "none", null, ["category_ignored"], 0.9],
];
const words = (s) => [...new Set(s.split(/[\s؟?،,.]+/).filter((w) => w.length > 1))];
for (let i = 0; i < 40; i++) {
  const [platform, text, intent, status, approval, reply, reasons, confidence] = rows[i % rows.length], first = i < rows.length;
  if (!first && ["awaiting_review", "failed"].includes(status)) continue;
  const at = new Date(+now - (i * 47 + 6) * 60000), id = `${platform}_demo${String(i).padStart(3, "0")}`, sent = status === "published";
  await db.doc(`autoReplyComments/${id}`).set({ ...stamp, accountId: platform === "facebook" ? "facebook_1001" : "instagram_2001", platform, externalCommentId: `demo${i}`, postId: "p1", mediaId: null, parentId: null, nested: false, authorKey: `demo${i}`, commentText: text, searchTokens: words(text), intent, language: /[a-z]/.test(text) ? "en" : "ar", confidence, decisionSource: text.includes("ضمان") ? "rule" : "keywords", matchedRuleId: null, listingId: null, suggestedReply: reply, publishedReply: sent ? reply : null, replyExternalId: sent ? `r${i}` : null, approvalStatus: approval, processingStatus: status, reasons, errorClass: status === "failed" ? "unknown" : null, counted: true, decidedBy: null, receivedAt: at, processedAt: at, repliedAt: sent ? at : null, expireAt: new Date(+now + 90 * day) });
}
const key = (d) => new Date(+d + 2 * 3600000).toISOString(), month = {};
const add = (to, x) => { for (const [k, v] of Object.entries(x)) if (typeof v === "number") to[k] = (to[k] ?? 0) + v; else { to[k] ??= {}; add(to[k], v); } };
for (let i = 0; i < 60; i++) {
  const d = new Date(+now - i * day), n = Math.round(26 + 14 * Math.sin(i / 2.3) + (i % 7 === 0 ? 12 : 0)), auto = Math.round(n * 0.62), ok = Math.round(n * 0.14), ai = Math.round(n * 0.11), ig = Math.round(n * 0.3);
  const u = { comments: n, processed: n, autoReplies: auto, approvedReplies: ok, skipped: n - auto - ok, aiCalls: ai, aiInputTokens: ai * 1100, aiOutputTokens: ai * 90, aiMicros: ai * 155, platform: { facebook: n - ig, instagram: ig }, account: { facebook_1001: n - ig, instagram_2001: ig }, intents: { price_inquiry: Math.round(n * 0.44), availability_inquiry: Math.round(n * 0.2), location_inquiry: Math.round(n * 0.12), vehicle_details: Math.round(n * 0.1), unknown: Math.round(n * 0.09), purchase_intent: Math.round(n * 0.05) } };
  await db.doc(`autoReplyUsage/${T}_${key(d).slice(0, 10)}`).set({ tenantId: T, period: "day", key: key(d).slice(0, 10), ...u });
  add((month[key(d).slice(0, 7)] ??= {}), u);
}
for (const [k, u] of Object.entries(month)) await db.doc(`autoReplyUsage/${T}_${k}`).set({ tenantId: T, period: "month", key: k, ...u });
console.log("Local demo data is ready. Sign in as owner@example.com, moderator@example.com, viewer@example.com or admin@example.com (password in scripts/seed-local.mjs).");
