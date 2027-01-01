/**
 * النص والملصقات والموقع على صورة القصة — مطابق لـ lib/core/media/story_items.dart في التطبيق:
 * أبقِ الأرقام نفسها في الملفين. الرسم نفسه للمعاينة وللملف المنشور.
 */
export type StoryItemKind = "text" | "sticker" | "place";

export interface StoryItem {
  id: number;
  kind: StoryItemKind;
  /** النص، أو الرمز أو العبارة، أو المدينة. */
  text: string;
  /** رقم اللون في STORY_COLORS. */
  color: number;
  /** خلفية بلون النص. */
  boxed: boolean;
  /** المركز كجزء (0..1) من الصورة. */
  x: number;
  y: number;
  scale: number;
  /** مع عقارب الساعة، بالراديان. */
  turn: number;
}

/** أبيض، أسود، أزرق ملكي، برتقالي، أصفر، أحمر، أخضر. */
export const STORY_COLORS = ["#FFFFFF", "#0B1220", "#1D4ED8", "#F97316", "#FACC15", "#DC2626", "#16A34A"];
export const STORY_COLOR_NAMES = ["أبيض", "أسود", "أزرق", "برتقالي", "أصفر", "أحمر", "أخضر"];

export const STORY_LABELS = ["للبيع", "تم البيع", "عرض خاص", "وصل حديثاً", "السعر قابل للتفاوض", "فرصة لا تتكرر", "اتصل الآن"];
export const STORY_EMOJI = ["🔥", "⭐", "✅", "🚗", "🔧", "💯", "👍", "⚡", "🎉", "❤️", "👇", "📞"];

export const STORY_TEXT_MAX = 120;
export const MIN_ITEM_SCALE = 0.4;
export const MAX_ITEM_SCALE = 4;
/** يبقى المركز بعيداً عن الحواف: الهاتف الطويل يقص جانبي صورة 9:16. */
export const ITEM_EDGE = 0.12;

const UNIT = 1000;
const TEXT_WIDTH = 760;
const LINE = 1.35;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const newItem = (id: number, kind: StoryItemKind, text: string, more: Partial<StoryItem> = {}): StoryItem =>
  changeItem({ id, kind, text, color: 0, boxed: false, x: 0.5, y: 0.5, scale: 1, turn: 0 }, more);

export function changeItem(item: StoryItem, more: Partial<StoryItem>): StoryItem {
  const next = { ...item, ...more };
  return {
    ...next,
    x: clamp(next.x, ITEM_EDGE, 1 - ITEM_EDGE),
    y: clamp(next.y, ITEM_EDGE, 1 - ITEM_EDGE),
    scale: clamp(next.scale, MIN_ITEM_SCALE, MAX_ITEM_SCALE),
  };
}

export const isLabel = (item: StoryItem) => item.kind === "sticker" && STORY_LABELS.includes(item.text);

/** عرض نص بحجم معيّن. */
export type Measure = (text: string, size: number) => number;

function isLight(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4;
}

/** أسطر لا يتجاوز عرضها `max`؛ الكلمة الأطول من السطر تُقسم. */
export function wrapText(text: string, size: number, max: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const part of text.split("\n")) {
    let line = "";
    for (const word of part.split(/\s+/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word;
      if (measure(joined, size) <= max) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const ch of Array.from(word)) {
        if (line && measure(line + ch, size) > max) {
          lines.push(line);
          line = "";
        }
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

export interface LaidItem {
  lines: string[];
  size: number;
  ink: string;
  box: string | null;
  pin: boolean;
  textWidth: number;
  /** عرض وارتفاع العنصر حول مركزه، على صورة عرضها 1000. */
  width: number;
  height: number;
}

export function layItem(item: StoryItem, measure: Measure): LaidItem {
  const color = STORY_COLORS[clamp(item.color, 0, STORY_COLORS.length - 1)];
  const onColor = isLight(color) ? STORY_COLORS[1] : STORY_COLORS[0];
  let size = 70;
  let ink = item.boxed ? onColor : color;
  let box = item.boxed ? color : null;
  let pin = false;
  if (item.kind === "place") {
    size = 52;
    ink = STORY_COLORS[1];
    box = STORY_COLORS[0];
    pin = true;
  } else if (isLabel(item)) {
    size = 64;
    ink = onColor;
    box = color;
  } else if (item.kind === "sticker") {
    size = 170;
    ink = STORY_COLORS[0];
    box = null;
  }
  const lines = wrapText(item.text, size, TEXT_WIDTH, measure);
  const textWidth = Math.max(...lines.map((l) => measure(l, size)));
  return {
    lines, size, ink, box, pin, textWidth,
    width: textWidth + (box ? 30 : 12) * 2 + (pin ? 50 : 0),
    height: lines.length * size * LINE + (box ? 20 : 0),
  };
}

/** أعلى عنصر تحت النقطة (x, y) على صورة w × h، مع هامش للإصبع. */
export function hitItem(items: StoryItem[], x: number, y: number, w: number, h: number, measure: Measure): StoryItem | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    const laid = layItem(item, measure);
    const k = (w / UNIT) * item.scale;
    const dx = x - item.x * w;
    const dy = y - item.y * h;
    const c = Math.cos(-item.turn);
    const s = Math.sin(-item.turn);
    const lx = (dx * c - dy * s) / k;
    const ly = (dx * s + dy * c) / k;
    if (Math.abs(lx) <= laid.width / 2 + 12 / k && Math.abs(ly) <= laid.height / 2 + 12 / k) return item;
  }
  return null;
}

const font = (size: number) => `800 ${size}px Inter, Tajawal, "Segoe UI", Tahoma, Arial, sans-serif`;

export const measureWith =
  (ctx: CanvasRenderingContext2D): Measure =>
  (text, size) => {
    ctx.font = font(size);
    return ctx.measureText(text).width;
  };

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPin(ctx: CanvasRenderingContext2D, x: number) {
  const r = 17;
  ctx.fillStyle = STORY_COLORS[3];
  ctx.beginPath();
  ctx.moveTo(x, 25);
  ctx.lineTo(x - r * 0.86, -7 + r * 0.5);
  ctx.arc(x, -7, r, Math.PI - Math.PI / 6, Math.PI / 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = STORY_COLORS[0];
  ctx.beginPath();
  ctx.arc(x, -7, 6.5, 0, Math.PI * 2);
  ctx.fill();
}

/** يرسم العناصر فوق صورة w × h؛ الأخير في الأعلى. */
export function drawItems(ctx: CanvasRenderingContext2D, w: number, h: number, items: StoryItem[], selected?: number | null) {
  const measure = measureWith(ctx);
  for (const item of items) {
    ctx.save();
    const laid = layItem(item, measure);
    const k = (w / UNIT) * item.scale;
    ctx.translate(item.x * w, item.y * h);
    ctx.rotate(item.turn);
    ctx.scale(k, k);
    if (laid.box) {
      ctx.fillStyle = laid.box;
      roundRect(ctx, -laid.width / 2, -laid.height / 2, laid.width, laid.height, 26);
      ctx.fill();
    }
    ctx.font = font(laid.size);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = /[\u0590-\u08FF\uFB1D-\uFEFC]/.test(item.text) ? "rtl" : "ltr";
    ctx.fillStyle = laid.ink;
    if (!laid.box && item.kind === "text") {
      ctx.shadowColor = isLight(laid.ink) ? "rgba(0,0,0,0.6)" : "rgba(255,255,255,0.6)";
      ctx.shadowBlur = 10 * k;
    }
    const step = laid.size * LINE;
    laid.lines.forEach((line, i) =>
      ctx.fillText(line, laid.pin ? -25 : 0, (i - (laid.lines.length - 1) / 2) * step)
    );
    ctx.shadowColor = "transparent";
    if (laid.pin) drawPin(ctx, laid.width / 2 - 46);
    if (item.id === selected) {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2 / k;
      roundRect(ctx, -laid.width / 2 - 14, -laid.height / 2 - 14, laid.width + 28, laid.height + 28, 30);
      ctx.stroke();
    }
    ctx.restore();
  }
}
