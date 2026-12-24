/**
 * Bratsho Car — Image watermark (client-side, canvas).
 *
 * ترسم شعار براتشو كار (كبسولة قاتمة + نقطة برتقالية + نص) أسفل يمين الصورة،
 * فيُحفظ داخل ملف الصورة نفسه. الهندسة مطابقة لـ lib/core/media/watermark.dart
 * في التطبيق — لا تغيّرها دون تغييرها هناك.
 */

const PADDING_RATIO = 0.025;

export function drawBratshoWatermark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
    // ====== رسم الشعار ======
    // حجم متجاوب بحسب عرض الصورة.
    const baseFont = Math.max(14, Math.round(w * 0.022));
    const padding = Math.max(8, Math.round(w * PADDING_RATIO));
    const text = "BRATSHO CAR";

    ctx.font = `900 ${baseFont}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
    ctx.textBaseline = "middle";
    const textWidth = ctx.measureText(text).width;
    const dotSize = Math.round(baseFont * 0.45);
    const innerGap = Math.round(baseFont * 0.5);
    const pillPadX = Math.round(baseFont * 0.85);
    const pillPadY = Math.round(baseFont * 0.55);
    const pillWidth = pillPadX * 2 + dotSize + innerGap + textWidth;
    const pillHeight = pillPadY * 2 + baseFont;

    // الموضع: الزاوية السفلى اليمنى (OpenSooq-style).
    const x = w - padding - pillWidth;
    const y = h - padding - pillHeight;

    // كبسولة شفافة قاتمة.
    const radius = pillHeight / 2;
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    roundRect(ctx, x, y, pillWidth, pillHeight, radius);
    ctx.fill();
    // حدّ ناعم.
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = Math.max(1, baseFont * 0.06);
    roundRect(ctx, x, y, pillWidth, pillHeight, radius);
    ctx.stroke();
    ctx.restore();

    // النقطة البرتقالية (هوية براتشو).
    const dotX = x + pillPadX + dotSize / 2;
    const dotY = y + pillHeight / 2;
    ctx.save();
    ctx.fillStyle = "#f97316"; // action-500
    ctx.beginPath();
    ctx.arc(dotX, dotY, dotSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // النص.
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
    ctx.shadowBlur = Math.max(2, baseFont * 0.12);
    const textX = x + pillPadX + dotSize + innerGap;
    const textY = y + pillHeight / 2;
    ctx.fillText(text, textX, textY);
    ctx.restore();
}

/** Helper: roundRect (Safari قديم لا يدعم ctx.roundRect مباشرة). */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
