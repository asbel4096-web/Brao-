"use client";

/** اختيار بداية الفيديو ونهايته مع معاينة. القص نفسه في المتصفح (lib/video-compress). */
import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, Redo2, Undo2, X } from "lucide-react";
import { endGesture, pushHistory, redo, startHistory, undo } from "@/lib/media/geometry";
import { coversAll, firstRange, moveRange, rangeLength, videoTime, type VideoRange } from "@/lib/media/video-range";
import { openOverlay } from "@/lib/media/overlay";
import { reportMedia } from "@/lib/media/report";
import { videoLimits } from "@/lib/media/settings";
import { trimVideo } from "@/lib/video-compress";

export interface TrimmedVideo {
  file: File;
  range: VideoRange;
}

/** null عند الإلغاء. */
export const openTrimmer = (file: File, totalMs: number, maxMs: number, initial?: VideoRange) =>
  openOverlay<TrimmedVideo>((close) => (
    <VideoTrimmer file={file} total={totalMs} max={maxMs} initial={initial} onClose={() => close(null)} onSave={close} />
  ));

const MIN_MS = 1000;
const FRAMES = 8;
const tool =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-bold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";
const glass = "grid h-11 w-11 place-items-center rounded-full text-white disabled:opacity-35";
const thumb =
  "pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-16 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-md [&::-webkit-slider-thumb]:bg-orange-500 [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-16 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-md [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-orange-500";

function VideoTrimmer({
  file,
  total,
  max,
  initial,
  onSave,
  onClose,
}: {
  file: File;
  total: number;
  max: number;
  initial?: VideoRange;
  onSave: (result: TrimmedVideo) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const strip = useRef<HTMLCanvasElement>(null);
  const [url, setUrl] = useState("");
  const [history, setHistory] = useState(() => startHistory(initial ?? firstRange(total, max)));
  const [playing, setPlaying] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState("");
  const stop = useRef<AbortController | null>(null);
  const range = history.now;

  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  useEffect(() => () => stop.current?.abort(), []);

  // شريط اللقطات: للزينة فقط، وفشله لا يمنع القص.
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    const ctx = strip.current?.getContext("2d");
    let i = 0;
    const seek = () => {
      v.currentTime = ((i + 0.5) / FRAMES) * (total / 1000);
    };
    v.onloadeddata = seek;
    v.onseeked = () => {
      if (!alive || !ctx) return;
      const { width, height } = ctx.canvas;
      const cell = width / FRAMES;
      const k = Math.max(cell / v.videoWidth, height / v.videoHeight);
      const sw = cell / k;
      const sh = height / k;
      ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, i * cell, 0, cell, height);
      if (++i < FRAMES) seek();
    };
    return () => {
      alive = false;
      v.removeAttribute("src");
      v.load();
    };
  }, [url, total]);

  const show = (ms: number) => {
    if (!video.current) return;
    video.current.pause();
    video.current.currentTime = ms / 1000;
  };
  const move = (start: number, end: number, gesture?: string) => {
    const next = moveRange(range, start, end, { min: MIN_MS, max, total });
    setError("");
    setHistory((h) => pushHistory(h, next, gesture));
    show(start !== range.start ? next.start : next.end);
  };
  const end = () => setHistory(endGesture);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (!v.paused) return v.pause();
    const at = v.currentTime * 1000;
    if (at < range.start - 50 || at >= range.end - 100) v.currentTime = range.start / 1000;
    void v.play().catch(() => undefined);
  };

  const save = async () => {
    if (coversAll(range, total)) return onSave({ file, range });
    video.current?.pause();
    const control = new AbortController();
    stop.current = control;
    setError("");
    setPercent(0);
    try {
      const out = await trimVideo(file, range, (await videoLimits("story")).height, { signal: control.signal, onProgress: (r) => setPercent(Math.round(r * 100)) });
      if (!control.signal.aborted) onSave({ file: out, range });
    } catch (e) {
      if (!control.signal.aborted) {
        console.error("video trim failed", e);
        reportMedia("story", "video", "process", "compress", file);
        setError((e as Error).message);
      }
    } finally {
      setPercent(null);
    }
  };

  const busy = percent !== null;
  const at = (ms: number) => `${(ms / total) * 100}%`;
  const edge = (name: string, ms: number, by: (d: number) => void) => (
    <div className="flex items-center gap-1">
      <button type="button" disabled={busy} aria-label={`${name} أبكر بنصف ثانية`} onClick={() => by(-500)} className={tool}>−</button>
      <span className="min-w-[74px] text-center text-[12px] font-bold text-slate-600 dark:text-slate-300">
        {name}
        <bdi dir="ltr" className="block text-sm font-black tabular-nums text-slate-900 dark:text-white">{videoTime(ms)}</bdi>
      </span>
      <button type="button" disabled={busy} aria-label={`${name} أبعد بنصف ثانية`} onClick={() => by(500)} className={tool}>+</button>
    </div>
  );

  return (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label="قص الفيديو" className="fixed inset-0 z-[300] flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
      <div className="flex h-[100dvh] w-full max-w-2xl flex-col overflow-hidden bg-white dark:bg-slate-900 sm:h-[92dvh] sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2 bg-gradient-to-l from-brand-800 to-brand-600 px-3 py-2 text-white">
          <button type="button" onClick={onClose} aria-label="إغلاق" className={glass}><X size={20} /></button>
          <h2 className="truncate text-base font-black">قص الفيديو</h2>
          <div className="flex">
            <button type="button" aria-label="تراجع" disabled={busy || !history.past.length} onClick={() => setHistory(undo)} className={glass}><Undo2 size={19} /></button>
            <button type="button" aria-label="إعادة" disabled={busy || !history.future.length} onClick={() => setHistory(redo)} className={glass}><Redo2 size={19} /></button>
          </div>
        </div>

        <button type="button" onClick={toggle} disabled={busy} aria-label={playing ? "إيقاف" : "تشغيل"} className="relative min-h-0 flex-1 bg-black">
          {url && (
            <video
              ref={video}
              src={url}
              playsInline
              preload="auto"
              className="h-full w-full object-contain"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onTimeUpdate={(e) => e.currentTarget.currentTime * 1000 >= range.end && !e.currentTarget.paused && e.currentTarget.pause()}
            />
          )}
          <span className={`absolute inset-0 m-auto grid h-16 w-16 place-items-center rounded-full bg-black/55 text-white ${playing ? "opacity-0" : ""}`}>
            {playing ? <Pause size={28} /> : <Play size={28} />}
          </span>
        </button>

        <div className="space-y-3 p-4">
          <div dir="ltr" className="relative h-16 overflow-hidden rounded-xl bg-slate-800">
            <canvas ref={strip} width={640} height={64} aria-hidden className="absolute inset-0 h-full w-full" />
            <div className="absolute inset-y-0 left-0 bg-black/65" style={{ width: at(range.start) }} />
            <div className="absolute inset-y-0 right-0 bg-black/65" style={{ width: at(total - range.end) }} />
            <div className="absolute inset-y-0 border-y-4 border-orange-500" style={{ left: at(range.start), right: at(total - range.end) }} />
            <input type="range" aria-label="بداية الفيديو" min={0} max={total} step={100} value={range.start} disabled={busy} onChange={(e) => move(Number(e.target.value), range.end, "start")} onPointerUp={end} className={thumb} />
            <input type="range" aria-label="نهاية الفيديو" min={0} max={total} step={100} value={range.end} disabled={busy} onChange={(e) => move(range.start, Number(e.target.value), "end")} onPointerUp={end} className={thumb} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {edge("البداية", range.start, (d) => move(range.start + d, range.end))}
            {edge("النهاية", range.end, (d) => move(range.start, range.end + d))}
          </div>
          <p className="text-center text-[12px] font-bold text-slate-600 dark:text-slate-300">
            المدة <bdi dir="ltr" data-testid="trim-length" className="tabular-nums">{videoTime(rangeLength(range))}</bdi> · أقصى مدة {Math.round(max / 1000)} ثانية
          </p>
          {busy && (
            <p role="status" className="text-center text-[12px] font-bold text-slate-600 dark:text-slate-300">
              جارٍ قص الفيديو… {percent}%. أبقِ هذه الصفحة مفتوحة أمامك.
            </p>
          )}
          {error && <p role="alert" className="text-center text-sm font-bold text-rose-700 dark:text-rose-300">{error}</p>}
        </div>

        <div className="flex gap-2 border-t border-slate-200 p-3 dark:border-slate-800" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          <button type="button" className={`${tool} flex-1`} onClick={() => (busy ? stop.current?.abort() : onClose())}>إلغاء</button>
          <button type="button" disabled={busy || !url} onClick={save} className="flex min-h-[44px] flex-[2] items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-brand-800 to-brand-600 px-4 text-sm font-black text-white disabled:opacity-50">
            {busy && <Loader2 size={16} className="animate-spin" />} حفظ
          </button>
        </div>
      </div>
    </div>
  );
}
