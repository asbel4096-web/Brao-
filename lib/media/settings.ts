import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { MediaKind, RatioSettings } from "./kinds";
import { NO_SETTINGS, readSettings, type MediaSettings, type PhotoLimits, type VideoKind, type VideoLimits } from "./limits";

const WAIT_MS = 1500;
let cached: Promise<MediaSettings> | null = null;
let asked = 0;

/** إعدادات مركز الوسائط. لا تؤخر الرفع: عند البطء أو الفشل تبقى القيم المعتادة. */
export function mediaSettings(): Promise<MediaSettings> {
  if (!cached) {
    asked = Date.now();
    cached = getDoc(doc(db, "config", "media")).then((s) => readSettings(s.data()));
  }
  const read = cached.catch(() => {
    cached = null;
    return NO_SETTINGS;
  });
  return Promise.race([
    read,
    new Promise<MediaSettings>((done) => setTimeout(() => done(NO_SETTINGS), Math.max(0, asked + WAIT_MS - Date.now()))),
  ]);
}

export const mediaRatios = async (): Promise<RatioSettings> => (await mediaSettings()).ratios;
export const photoLimits = async (kind: MediaKind): Promise<PhotoLimits> => (await mediaSettings()).photos[kind] ?? {};
export const videoLimits = async (kind: VideoKind): Promise<VideoLimits> => (await mediaSettings()).videos[kind] ?? {};
