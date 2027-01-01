"use client";

/** ترتيب الصور بالسحب من المقبض (إصبع أو فأرة) أو بأسهم لوحة المفاتيح، وزر التعديل. */
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { GripVertical, Loader2, Wand2 } from "lucide-react";

export function moved<T>(list: T[], from: number, to: number): T[] {
  if (from === to || to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

export function usePhotoOrder(move: (from: number, to: number) => void) {
  const from = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const at = (e: PointerEvent) => {
    const tile = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-photo-index]");
    return tile ? Number(tile.dataset.photoIndex) : null;
  };
  const stop = () => {
    from.current = null;
    setOver(null);
  };
  return {
    over,
    handle: (i: number) => ({
      onPointerDown: (e: PointerEvent) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = i;
        setOver(i);
      },
      onPointerMove: (e: PointerEvent) => from.current !== null && setOver(at(e)),
      onPointerUp: (e: PointerEvent) => {
        const to = at(e);
        if (from.current !== null && to !== null && to !== from.current) move(from.current, to);
        stop();
      },
      onPointerCancel: stop,
      onKeyDown: (e: KeyboardEvent) => {
        const step = { ArrowRight: -1, ArrowUp: -1, ArrowLeft: 1, ArrowDown: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        move(i, i + step);
      },
    }),
  };
}

const round = "grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white disabled:opacity-40";

/** أزرار فوق مصغّرة الصورة: تعديل وسحب. */
export function PhotoTools({
  label,
  busy,
  onEdit,
  handle,
}: {
  label: string;
  busy?: boolean;
  onEdit: () => void;
  handle?: ReturnType<ReturnType<typeof usePhotoOrder>["handle"]>;
}) {
  return (
    <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between">
      {handle ? (
        <button type="button" aria-label={`اسحب لترتيب ${label}`} className={`${round} cursor-grab touch-none active:cursor-grabbing`} {...handle}>
          <GripVertical size={15} />
        </button>
      ) : (
        <span />
      )}
      <button type="button" aria-label={`تعديل ${label}`} disabled={busy} onClick={onEdit} className={round}>
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />}
      </button>
    </div>
  );
}
