"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { bestMp4, needsRefresh, type WatchItem } from "@/lib/reels/watch";

type Playback = NonNullable<WatchItem["playback"]>;

function videoUrl(p: Playback): string | null {
  const name = bestMp4(p.files.mp4);
  return name ? p.base + name : null;
}

const CHECK_EVERY_MS = 30000;

/**
 * مشغّل الريلز: صامت ويبدأ تلقائياً، وزر للصوت. يُجدَّد الرابط قبل انتهائه
 * بخمس دقائق عبر onRefresh مع الحفاظ على موضع التشغيل وحالته.
 */
export function ReelVideo({
  playback,
  onRefresh,
}: {
  playback: Playback;
  onRefresh: () => Promise<Playback | null>;
}) {
  const [current, setCurrent] = useState<Playback>(playback);
  const [muted, setMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);
  const busy = useRef(false);
  const currentRef = useRef(current);
  currentRef.current = current;

  const src = videoUrl(current);
  const poster = current.base + current.files.poster;

  useEffect(() => {
    let alive = true;
    const id = window.setInterval(async () => {
      if (busy.current || !needsRefresh(currentRef.current.expiresAt, Date.now())) return;
      busy.current = true;
      try {
        const next = await onRefresh();
        const v = videoRef.current;
        if (!alive || !next || !v) return;
        const nextSrc = videoUrl(next);
        if (!nextSrc || nextSrc === videoUrl(currentRef.current)) {
          setCurrent((c) => ({ ...c, expiresAt: next.expiresAt }));
          return;
        }
        resume.current = { time: v.currentTime, playing: !v.paused };
        setCurrent(next);
      } catch {
        // يُعاد الفحص بعد المهلة التالية.
      } finally {
        busy.current = false;
      }
    }, CHECK_EVERY_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [onRefresh]);

  const onLoadedMetadata = useCallback(() => {
    const v = videoRef.current;
    const r = resume.current;
    if (!v || !r) return;
    resume.current = null;
    v.currentTime = r.time;
    if (r.playing) void v.play().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted]);

  return (
    <div className="relative mx-auto aspect-[9/16] max-h-[80vh] w-full overflow-hidden rounded-2xl bg-black">
      {src && (
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          playsInline
          muted
          autoPlay
          loop
          onLoadedMetadata={onLoadedMetadata}
          className="h-full w-full object-contain"
        />
      )}
      <button
        type="button"
        onClick={() => setMuted((m) => !m)}
        className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-white"
      >
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        {muted ? "تشغيل الصوت" : "كتم الصوت"}
      </button>
    </div>
  );
}
