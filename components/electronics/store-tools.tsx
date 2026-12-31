"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useToast } from "@/contexts/ToastContext";
import type { StoreChange } from "@/lib/electronics/client";
import type { Store } from "@/lib/electronics/core";
import { qrMatrix, qrPath } from "@/lib/electronics/qr";
import { storeLink } from "@/lib/electronics/text";
import { Strip } from "./owner-tools";

const LABELS: Record<string, string> = { pending: "قيد المراجعة", approved: "منشور", rejected: "مرفوض", suspended: "أوقفته الإدارة" };
const DOTS: Record<string, string> = { pending: "bg-amber-500", approved: "bg-emerald-500" };

/** Where a store stands, and the new name or pictures that wait for a reviewer. */
export function StoreStrip({ store: s, mine = true, change = null }: { store: Store; mine?: boolean; change?: StoreChange | null }) {
  const notes: Record<string, string> = {
    pending: "نراجع متجرك قبل أن يظهر للآخرين", rejected: "عدّل بيانات المتجر ليعود إلى المراجعة", suspended: "راسل الدعم إن أردت الاعتراض",
  };
  const refused = change?.rejected === true && !s.needsRecheck;
  const wanted = s.status === "approved" && s.needsRecheck && change && change.name !== s.name ? `الاسم الجديد: ${change.name}` : null;
  const note = !mine ? null
    : s.status !== "approved" ? notes[s.status]
    : refused ? "لم نقبل الاسم أو الصور الجديدة، وما زالت السابقة ظاهرة."
    : s.needsRecheck ? "نراجع الاسم أو الصور الجديدة. يرى الزبائن السابقة حتى نوافق." : null;
  const why = s.status === "rejected" || s.status === "suspended" ? s.reviewReason : refused ? change?.reviewReason : null;
  return <Strip dot={DOTS[s.status]} title={LABELS[s.status] ?? s.status} why={why ?? wanted} note={note} />;
}

/** The code with the name and the link, on white, as a picture to print. */
async function qrPicture(name: string, link: string, matrix: boolean[][]): Promise<Blob> {
  const font = getComputedStyle(document.body).fontFamily;
  await document.fonts?.load(`800 64px ${font}`, name).catch(() => {});
  const size = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = 1480;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("no canvas");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#0b1220";
  g.textAlign = "center";
  // Long names and links get smaller rather than cut.
  const line = (text: string, y: number, px: number, weight: number, dir: CanvasDirection) => {
    g.direction = dir;
    for (let s = px; s >= 20; s -= 2) {
      g.font = `${weight} ${s}px ${font}`;
      if (g.measureText(text).width <= size - 120) break;
    }
    g.fillText(text, size / 2, y);
  };
  line(name, 140, 72, 800, "rtl");
  const cell = Math.floor(1000 / matrix.length);
  const start = Math.round((size - cell * matrix.length) / 2);
  g.imageSmoothingEnabled = false;
  matrix.forEach((row, y) => row.forEach((dark, x) => dark && g.fillRect(start + x * cell, 230 + y * cell, cell, cell)));
  line(link, 1400, 44, 500, "ltr");
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"));
}

export const StoreQrSheet = ({ store: s, open, onClose }: { store: Store; open: boolean; onClose: () => void }) =>
  <QrSheet name={s.name} link={storeLink(s)} file={s.slug ?? "store"} open={open} onClose={onClose} />;

export function QrSheet({ name, link, file, open, onClose }: { name: string; link: string; file: string; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const matrix = useMemo(() => qrMatrix(link), [link]);
  const shown = link.replace(/^https:\/\//, "");
  const save = async () => {
    setBusy(true);
    try {
      const url = URL.createObjectURL(await qrPicture(name, shown, matrix));
      const a = document.createElement("a");
      a.href = url;
      a.download = `bratsho-${file}-qr.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error("تعذّر تجهيز الصورة. حاول مرة أخرى.");
    }
    setBusy(false);
  };
  return (
    <Sheet open={open} title="رمز QR للمتجر" onClose={onClose}>
      <div className="space-y-4 text-center">
        {/* Fixed colours: the dark theme repaints bg-white, and phones cannot read a dark code on a dark card. */}
        <div className="mx-auto max-w-xs rounded-3xl p-5" style={{ backgroundColor: "#ffffff", color: "#0b1220" }}>
          <p className="break-words text-lg font-black">{name}</p>
          <svg viewBox={`0 0 ${matrix.length + 8} ${matrix.length + 8}`} role="img" aria-label={`رمز QR يفتح ${shown}`} shapeRendering="crispEdges" className="mx-auto w-full">
            <path d={qrPath(matrix)} fill="#0b1220" />
          </svg>
          <p dir="ltr" className="break-all text-xs font-bold">{shown}</p>
        </div>
        <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">يفتح هذا الرمز صفحة المتجر. اطبعه وضعه في المحل أو على الأكياس.</p>
        <button type="button" className="btn-primary w-full" disabled={busy} onClick={save}><Download size={17} /> حفظ الصورة</button>
      </div>
    </Sheet>
  );
}
