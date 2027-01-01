"use client";

/** نص وملصقات وموقع على صورة القصة: سحب، تكبير، تدوير، تراجع. يُرسم بنفس دالة الملف المنشور. */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { Loader2, MapPin, Redo2, Smile, Trash2, Type, Undo2, X } from "lucide-react";
import { libyaCities } from "@/lib/categories";
import { loadPhoto, releasePhoto, type PhotoSource } from "@/lib/listing-image/process";
import { endGesture, pushHistory, redo, startHistory, undo } from "@/lib/media/geometry";
import {
  MAX_ITEM_SCALE, MIN_ITEM_SCALE, STORY_COLORS, STORY_COLOR_NAMES, STORY_EMOJI, STORY_LABELS, STORY_TEXT_MAX,
  changeItem, drawItems, hitItem, isLabel, measureWith, newItem, type StoryItem,
} from "@/lib/media/story-items";

const tool =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-bold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";
const glass = "grid h-11 w-11 place-items-center rounded-full text-white disabled:opacity-35";

type Panel = "text" | "sticker" | "place" | null;

export function StoryDecorator({
  photo,
  initial,
  city,
  onSave,
  onClose,
}: {
  photo: File;
  initial: StoryItem[];
  city?: string;
  onSave: (items: StoryItem[]) => Promise<void>;
  onClose: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [source, setSource] = useState<PhotoSource | null>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const [history, setHistory] = useState(() => startHistory(initial));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const nextId = useRef(Math.max(0, ...initial.map((i) => i.id)) + 1);

  const items = history.now;
  const selected = items.find((i) => i.id === selectedId) ?? null;

  useEffect(() => {
    let alive = true;
    let loaded: PhotoSource | null = null;
    loadPhoto(photo)
      .then((s) => {
        if (!alive) return releasePhoto(s);
        loaded = s;
        setSource(s);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
      if (loaded) releasePhoto(loaded);
    };
  }, [photo]);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const ratio = source ? source.width / source.height : 9 / 16;
  const w = Math.max(1, Math.min(room.w - 16, (room.h - 16) * ratio));
  const h = w / ratio;

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !source) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, c.width, c.height);
    drawItems(ctx, c.width, c.height, items, selectedId);
  }, [source, w, h, items, selectedId]);

  const change = (id: number, next: (i: StoryItem) => Partial<StoryItem>, gesture?: string) =>
    setHistory((p) =>
      pushHistory(p, p.now.map((i) => (i.id === id ? changeItem(i, next(i)) : i)), gesture ? `${gesture}-${id}` : null)
    );
  const end = () => setHistory(endGesture);
  const add = (item: StoryItem) => {
    // موقع واحد في الصورة.
    setHistory((p) => pushHistory(p, [...p.now.filter((i) => item.kind !== "place" || i.kind !== "place"), item]));
    setSelectedId(item.id);
    setPanel(null);
  };
  const remove = (id: number) => {
    setHistory((p) => pushHistory(p, p.now.filter((i) => i.id !== id)));
    setSelectedId(null);
    setPanel(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      const typing = (e.target as HTMLElement)?.closest?.("input,textarea,select");
      if (typing) return;
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId !== null) {
        e.preventDefault();
        return remove(selectedId);
      }
      const k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (k !== "z" && k !== "y")) return;
      e.preventDefault();
      setHistory(k === "y" || e.shiftKey ? redo : undo);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const held = useRef<number | null>(null);
  const point = (e: PointerEvent) => {
    const at = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - at.left, y: e.clientY - at.top };
  };
  const span = () => {
    const [a, b] = Array.from(fingers.current.values());
    return b ? { length: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x) } : null;
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    fingers.current.set(e.pointerId, p);
    if (fingers.current.size > 1) return;
    ctx.save();
    const hit = hitItem(items, p.x, p.y, w, h, measureWith(ctx));
    ctx.restore();
    held.current = hit?.id ?? null;
    setSelectedId(hit?.id ?? null);
    if (!hit || hit.id !== selectedId) setPanel(null);
  };
  const onMove = (e: PointerEvent) => {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const before = span();
    const p = point(e);
    fingers.current.set(e.pointerId, p);
    const id = held.current ?? selectedId;
    if (id === null) return;
    const after = span();
    if (before && after) {
      if (before.length < 1) return;
      const factor = after.length / before.length;
      let turn = after.angle - before.angle;
      if (turn > Math.PI) turn -= 2 * Math.PI;
      if (turn < -Math.PI) turn += 2 * Math.PI;
      change(id, (i) => ({ scale: i.scale * factor, turn: i.turn + turn }), "touch");
    } else if (held.current !== null) {
      change(id, (i) => ({ x: i.x + (p.x - was.x) / w, y: i.y + (p.y - was.y) / h }), "touch");
    }
  };
  const onUp = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size) return;
    held.current = null;
    end();
  };

  const writeText = () => {
    const text = draft.trim();
    if (!text) return;
    if (selected?.kind === "text") {
      change(selected.id, () => ({ text }));
      setPanel(null);
    } else {
      add(newItem(nextId.current++, "text", text, { y: 0.35 }));
    }
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await onSave(items);
    } catch (e) {
      console.error("story items failed", e);
      setError("تعذّر حفظ التعديل. حاول مرة أخرى.");
      setSaving(false);
    }
  };

  const degrees = selected ? Math.round((((selected.turn * 180) / Math.PI + 540) % 360) - 180) : 0;

  return (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label="نص وملصقات" className="fixed inset-0 z-[300] flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
      <div className="flex h-[100dvh] w-full max-w-5xl flex-col overflow-hidden bg-white dark:bg-slate-900 sm:h-[92dvh] sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2 bg-gradient-to-l from-brand-800 to-brand-600 px-3 py-2 text-white">
          <button type="button" onClick={onClose} aria-label="إغلاق" className={glass}><X size={20} /></button>
          <h2 className="truncate text-base font-black">نص وملصقات</h2>
          <div className="flex">
            <button type="button" aria-label="تراجع" disabled={!history.past.length} onClick={() => setHistory(undo)} className={glass}><Undo2 size={19} /></button>
            <button type="button" aria-label="إعادة" disabled={!history.future.length} onClick={() => setHistory(redo)} className={glass}><Redo2 size={19} /></button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div ref={stage} className="grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden bg-slate-950">
            <canvas
              ref={canvas}
              aria-label="صورة القصة"
              data-testid="story-stage"
              className="touch-none rounded-lg"
              style={{ width: w, height: h }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            />
          </div>

          <div className="max-h-[42dvh] shrink-0 space-y-3 overflow-y-auto p-4 md:max-h-none md:w-[340px]">
            <div className="grid grid-cols-3 gap-2">
              <button type="button" disabled={!source} className={tool} onClick={() => { setSelectedId(null); setDraft(""); setPanel("text"); }}>
                <Type size={16} /> نص
              </button>
              <button type="button" disabled={!source} className={tool} onClick={() => { setSelectedId(null); setPanel("sticker"); }}>
                <Smile size={16} /> ملصق
              </button>
              <button
                type="button"
                disabled={!source}
                className={tool}
                onClick={() => (city && !items.some((i) => i.kind === "place") ? add(newItem(nextId.current++, "place", city, { y: 0.75 })) : setPanel("place"))}
              >
                <MapPin size={16} /> موقع
              </button>
            </div>

            {panel === "text" && (
              <div className="space-y-2">
                <textarea
                  autoFocus
                  rows={2}
                  maxLength={STORY_TEXT_MAX}
                  aria-label="النص"
                  placeholder="اكتب النص هنا"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="input resize-none"
                />
                <button type="button" disabled={!draft.trim()} onClick={writeText} className={`${tool} w-full`}>تم</button>
              </div>
            )}
            {panel === "sticker" && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="اختر ملصقاً">
                {STORY_LABELS.map((t) => (
                  <button key={t} type="button" className={tool} onClick={() => add(newItem(nextId.current++, "sticker", t, { color: 3 }))}>{t}</button>
                ))}
                {STORY_EMOJI.map((t) => (
                  <button key={t} type="button" className={`${tool} text-xl`} onClick={() => add(newItem(nextId.current++, "sticker", t))}>{t}</button>
                ))}
              </div>
            )}
            {panel === "place" && (
              <select
                aria-label="المدينة"
                className="input"
                value=""
                onChange={(e) => e.target.value && add(newItem(nextId.current++, "place", e.target.value, { y: 0.75 }))}
              >
                <option value="">اختر مدينة</option>
                {libyaCities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}

            {selected ? (
              <div className="space-y-3">
                {(selected.kind === "text" || isLabel(selected)) && (
                  <div className="flex flex-wrap gap-2" role="group" aria-label="اللون">
                    {STORY_COLORS.map((c, i) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={STORY_COLOR_NAMES[i]}
                        aria-pressed={selected.color === i}
                        onClick={() => change(selected.id, () => ({ color: i }))}
                        className={`h-9 w-9 rounded-full border border-slate-300 ${selected.color === i ? "ring-2 ring-brand-600 ring-offset-2" : ""}`}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                )}
                <label className="block text-[12px] font-bold text-slate-600 dark:text-slate-300">
                  الحجم
                  <input
                    type="range"
                    min={MIN_ITEM_SCALE}
                    max={MAX_ITEM_SCALE}
                    step={0.05}
                    value={selected.scale}
                    onChange={(e) => { const scale = Number(e.target.value); change(selected.id, () => ({ scale }), "size"); }}
                    onPointerUp={end}
                    className="w-full accent-orange-500"
                  />
                </label>
                <label className="block text-[12px] font-bold text-slate-600 dark:text-slate-300">
                  الدوران
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={degrees}
                    onChange={(e) => { const turn = (Number(e.target.value) * Math.PI) / 180; change(selected.id, () => ({ turn }), "turn"); }}
                    onPointerUp={end}
                    className="w-full accent-orange-500"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {selected.kind === "text" && (
                    <>
                      <button type="button" className={tool} onClick={() => { setDraft(selected.text); setPanel("text"); }}>تعديل النص</button>
                      <button type="button" aria-pressed={selected.boxed} className={`${tool} ${selected.boxed ? "!border-orange-500" : ""}`} onClick={() => change(selected.id, (i) => ({ boxed: !i.boxed }))}>خلفية</button>
                    </>
                  )}
                  <button type="button" className={`${tool} !text-rose-600`} onClick={() => remove(selected.id)}><Trash2 size={15} /> حذف</button>
                </div>
              </div>
            ) : (
              !panel && (
                <p className="text-[12px] font-bold leading-6 text-slate-600 dark:text-slate-300">
                  اسحب العنصر لتحريكه، وبإصبعين لتكبيره وتدويره. اضغط عليه لتغيير لونه أو حذفه. بعد النشر لا يمكن تعديله.
                </p>
              )
            )}
          </div>
        </div>

        {error && <p role="alert" className="px-4 pt-2 text-center text-sm font-bold text-rose-700 dark:text-rose-300">{error}</p>}
        <div className="flex gap-2 border-t border-slate-200 p-3 dark:border-slate-800" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          <button type="button" className={`${tool} flex-1`} onClick={onClose}>إلغاء</button>
          <button type="button" disabled={!source || saving} onClick={save} className="flex min-h-[44px] flex-[2] items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-brand-800 to-brand-600 px-4 text-sm font-black text-white disabled:opacity-50">
            {saving && <Loader2 size={16} className="animate-spin" />} حفظ
          </button>
        </div>
      </div>
    </div>
  );
}
