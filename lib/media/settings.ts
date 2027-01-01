import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { readRatios, type RatioSettings } from "./kinds";

const WAIT_MS = 1500;
let cached: Promise<RatioSettings> | null = null;

/** النسب المعدَّلة من لوحة الإدارة. لا تؤخر المحرر: عند البطء أو الفشل تبقى الافتراضية. */
export function mediaRatios(): Promise<RatioSettings> {
  cached ??= getDoc(doc(db, "config", "media")).then((s) => readRatios(s.data()));
  const read = cached.catch(() => {
    cached = null;
    return {};
  });
  return Promise.race([read, new Promise<RatioSettings>((done) => setTimeout(() => done({}), WAIT_MS))]);
}
