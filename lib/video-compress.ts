"use client";

/**
 * ضغط الفيديو في المتصفّح قبل الرفع (تحسين تدريجي)
 * ============================================================
 * يصغّر دقة الفيديو إلى 720p كحدّ أقصى ويعيد ترميزه ببتريت معقول،
 * فيقلّ الحجم بشكل كبير ويصير الرفع أسرع على الشبكات الضعيفة —
 * مع الحفاظ على الصوت.
 *
 * آمن تماماً: يعمل فقط حيث تُدعم MediaRecorder + captureStream
 * (أندرويد/كروم/كمبيوتر). على iOS Safari أو أي فشل/مهلة، يُعيد الملف
 * الأصلي كما هو فلا ينكسر الرفع أبداً.
 */

import type { VideoRange } from "./media/video-range";
import { loadVideoMetadata } from "./stories/helpers";

export interface CompressOptions {
  /** أقصى ارتفاع للفيديو الناتج (افتراضي 720). */
  maxHeight?: number;
  /** البتريت المستهدف بالبت/ثانية (افتراضي 2.5Mbps). */
  videoBitrate?: number;
  /** لا يُضغط إلا إذا تجاوز الحجم هذا الحدّ (افتراضي 15MB). */
  minBytesToCompress?: number;
  /** دالة تقدّم اختيارية 0–1. */
  onProgress?: (ratio: number) => void;
}

const DEFAULTS = {
  maxHeight: 720,
  videoBitrate: 2_500_000,
  minBytesToCompress: 15 * 1024 * 1024,
};

const MIME_CANDIDATES = [
  // الصيغة التي تعمل على كل الهواتف أولاً.
  "video/mp4;codecs=avc1.42E028,mp4a.40.2",
  "video/mp4;codecs=h264,aac",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

function isSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof (window as any).MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof (HTMLCanvasElement.prototype as any).captureStream === "function" &&
    typeof (HTMLVideoElement.prototype as any).captureStream === "function"
  );
}

function pickMimeType(): string | null {
  const MR: any = (window as any).MediaRecorder;
  if (!MR?.isTypeSupported) return null;
  for (const m of MIME_CANDIDATES) {
    try {
      if (MR.isTypeSupported(m)) return m;
    } catch {
      /* تجاهل */
    }
  }
  return null;
}

/** يعيد ترميز الفيديو، أو الجزء `range` منه، بتشغيله مرة واحدة. null عند الفشل. */
async function record(
  file: File,
  mimeType: string,
  cfg: {
    maxHeight: number;
    videoBitrate: number;
    onProgress?: (ratio: number) => void;
    range?: VideoRange;
    signal?: AbortSignal;
  }
): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  (video as any).crossOrigin = "anonymous";
  const from = (cfg.range?.start ?? 0) / 1000;

  const result = await new Promise<Blob | null>((resolve) => {
    let settled = false;
    let raf = 0;
    let watchdog: ReturnType<typeof setTimeout> | null = null;
    let recording: MediaRecorder | null = null;
    const finish = (b: Blob | null) => {
      if (settled) return;
      settled = true;
      if (raf) cancelAnimationFrame(raf);
      if (watchdog) clearTimeout(watchdog);
      video.pause();
      if (recording && recording.state !== "inactive") recording.stop();
      resolve(b);
    };
    cfg.signal?.addEventListener("abort", () => finish(null), { once: true });

    const start = () => {
      const ow = video.videoWidth;
      const oh = video.videoHeight;
      const dur = video.duration;
      if (settled) return;
      if (!ow || !oh || !dur || !isFinite(dur)) return finish(null);
      const to = cfg.range ? Math.min(dur, cfg.range.end / 1000) : dur;

      // تصغير مع الحفاظ على النسبة (تصغير فقط)
      const scale = Math.min(1, cfg.maxHeight / oh);
      const w = Math.max(2, Math.round((ow * scale) / 2) * 2);
      const h = Math.max(2, Math.round((oh * scale) / 2) * 2);

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return finish(null);
      ctx.drawImage(video, 0, 0, w, h);

      let streams: MediaStream;
      try {
        const canvasStream = (canvas as any).captureStream(30) as MediaStream;
        const srcStream = (video as any).captureStream() as MediaStream;
        streams = new MediaStream([...canvasStream.getVideoTracks(), ...srcStream.getAudioTracks()]);
      } catch {
        return finish(null);
      }

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(streams, { mimeType, videoBitsPerSecond: cfg.videoBitrate });
      } catch {
        return finish(null);
      }

      recording = recorder;
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        // جزء ناقص (توقف الفيديو أو انتهت المهلة) ليس قصاً ناجحاً.
        if (!chunks.length || (cfg.range && video.currentTime < to - 0.5)) return finish(null);
        finish(new Blob(chunks, { type: mimeType }));
      };
      recorder.onerror = () => finish(null);

      const stop = () => {
        try {
          // إن كان متوقفاً فحدث onstop في الطريق ومعه النتيجة.
          if (recorder.state !== "inactive") recorder.stop();
        } catch {
          finish(null);
        }
      };

      const draw = () => {
        if (settled) return;
        try {
          ctx.drawImage(video, 0, 0, w, h);
        } catch {
          /* تجاهل إطاراً تالفاً */
        }
        if (to > from && cfg.onProgress) {
          cfg.onProgress(Math.min(1, Math.max(0, (video.currentTime - from) / (to - from))));
        }
        if (cfg.range && video.currentTime >= to) {
          video.pause();
          return stop();
        }
        raf = requestAnimationFrame(draw);
      };

      video.onended = stop;
      // في تبويب مخفي لا يعمل requestAnimationFrame، فلا يتجاوز التسجيل نهاية الجزء.
      video.ontimeupdate = () => {
        if (cfg.range && video.currentTime >= to) {
          video.pause();
          stop();
        }
      };

      // مهلة أمان: مدة الفيديو + 12 ثانية
      watchdog = setTimeout(stop, Math.round((to - from) * 1000) + 12_000);

      try {
        recorder.start();
        void video.play().then(
          () => {
            raf = requestAnimationFrame(draw);
          },
          () => finish(null)
        );
      } catch {
        finish(null);
      }
    };

    video.onloadedmetadata = () => {
      if (!from) return start();
      video.onseeked = () => {
        video.onseeked = null;
        start();
      };
      video.currentTime = from;
    };
    video.onerror = () => finish(null);
  });

  try {
    URL.revokeObjectURL(url);
  } catch {
    /* ignore */
  }
  return result;
}

const named = (blob: Blob, mimeType: string, file: File, suffix: string) =>
  new File([blob], `${(file.name || "video").replace(/\.[^.]+$/, "")}-${suffix}.${mimeType.includes("mp4") ? "mp4" : "webm"}`, {
    type: (blob.type || mimeType).split(";")[0],
    lastModified: Date.now(),
  });

export const canTrimVideo = () => isSupported() && pickMimeType() !== null;

/** الجزء `range` من الفيديو في ملف جديد. يرمي خطأ برسالة للمستخدم عند الفشل أو الإلغاء. */
export async function trimVideo(
  file: File,
  range: VideoRange,
  height: number | undefined,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (ratio: number) => void } = {}
): Promise<File> {
  const mimeType = isSupported() ? pickMimeType() : null;
  if (!mimeType) throw new Error("متصفحك لا يدعم قص الفيديو. اختر مقطعاً أقصر.");
  const blob = await record(file, mimeType, { maxHeight: await keptHeight(file, height), videoBitrate: 4_000_000, range, signal, onProgress });
  if (!blob) throw new Error("تعذّر قص الفيديو. حاول مرة أخرى أو اختر فيديو آخر.");
  return named(blob, mimeType, file, "cut");
}

/** أقصى ارتفاع: 720 للعرضي، و1280 للعمودي حتى لا يضيق عرضه إلى 405. */
async function keptHeight(file: File, short?: number): Promise<number> {
  const { width, height } = await loadVideoMetadata(file);
  return storyVideoHeight(width, height, short);
}

/** `short` الضلع الأقصر من لوحة الإدارة. */
export const storyVideoHeight = (width = 0, height = 0, short = 720) => (height > width ? Math.round((short * 16) / 9) : short);

/** دقة لوحة الإدارة إن حُدِّدت: يُضغط ما هو أكبر منها مهما كان حجم ملفه. */
export async function videoSize(file: File, short?: number): Promise<CompressOptions> {
  if (!short) return {};
  const { width, height } = await loadVideoMetadata(file);
  const maxHeight = storyVideoHeight(width, height, short);
  return { maxHeight, ...(height > maxHeight ? { minBytesToCompress: 0 } : {}) };
}

export async function compressVideo(
  file: File,
  opts: CompressOptions = {}
): Promise<File> {
  const cfg = { ...DEFAULTS, ...opts };

  try {
    if (!file.type.startsWith("video/")) return file;
    if (!isSupported()) return file;
    if (file.size < cfg.minBytesToCompress) return file; // صغير أصلاً

    const mimeType = pickMimeType();
    if (!mimeType) return file;

    const result = await record(file, mimeType, cfg);

    // إن فشل أو لم يقلّ الحجم فعلياً → الأصل
    if (!result || result.size >= file.size) return file;

    return named(result, mimeType, file, "compressed");
  } catch {
    return file;
  }
}
