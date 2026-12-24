import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

/** Runs the real service worker file with a stand-in browser. */
function load() {
  const listeners: any[] = [];
  const order: string[] = [];
  const shown: any[] = [];
  const opened: string[] = [];
  let background: any;
  const self: any = {
    location: { search: "?apiKey=a&projectId=p&messagingSenderId=1", origin: "https://site.test" },
    addEventListener: (type: string, fn: any) => { order.push(type); listeners.push([type, fn]); },
    registration: { showNotification: (title: string, o: any) => shown.push({ title, ...o }) },
    clients: { matchAll: async () => [], openWindow: async (u: string) => { opened.push(u); } },
  };
  runInNewContext(readFileSync("public/firebase-messaging-sw.js", "utf8"), {
    self, URL, URLSearchParams, console: { log() {}, error() {} },
    importScripts: () => order.push("sdk"),
    firebase: { initializeApp() {}, messaging: () => ({ onBackgroundMessage: (f: any) => { background = f; } }) },
  });
  const click = async (data: any) => {
    let stopped = false;
    let work: any;
    listeners.find(([t]) => t === "notificationclick")[1]({
      notification: { data, close() {} },
      stopImmediatePropagation: () => { stopped = true; },
      waitUntil: (p: any) => { work = p; },
    });
    await work;
    return stopped;
  };
  return { order, shown, opened, click, background: (p: any) => background(p) };
}

test("a push the Firebase SDK already displays is not displayed a second time", () => {
  const sw = load();
  sw.background({ notification: { title: "t", body: "b" }, data: { link: "/x" } });
  assert.equal(sw.shown.length, 0);
  sw.background({ data: { title: "t", body: "b", link: "/x" } });
  assert.equal(sw.shown.length, 1);
});

test("our click handler is registered before the SDK's and opens the right page", async () => {
  const sw = load();
  assert.ok(sw.order.indexOf("notificationclick") < sw.order.indexOf("sdk"));
  const review = { type: "admin_listing_pending", listingId: "L1", link: "/listing/L1" };
  assert.equal(await sw.click({ FCM_MSG: { data: review, notification: {} } }), true);
  await sw.click({ FCM_MSG: { data: { link: "/messages/c1" }, fcmOptions: { link: "/messages/c1" } } });
  await sw.click({ link: "/x" });
  await sw.click({ link: "https://evil.test/y" });
  assert.deepEqual(sw.opened, [
    "https://site.test/admin/listings?id=L1", "https://site.test/messages/c1", "https://site.test/x", "https://site.test/",
  ]);
});
