"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CircleCheck, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { errorMessage, isFinal } from "@/lib/electronics/client";
import { LIMITS, countLabel } from "@/lib/parts-stores/core";
import {
  badRowsFile, checkRows, countsOf, exportTable, fileId, readTable, runImport, templateSheets, titleOf, toRows, unreadTitles, type Answer, type CellError, type Progress, type Row,
} from "@/lib/parts-stores/import";
import { readStock, sendRows } from "@/lib/parts-stores/my-client";
import { SheetError } from "@/lib/parts-stores/table";
import { writeXlsx, type Sheet } from "@/lib/parts-stores/xlsx";
import { DESK, MyShop, NeedsShop, useLeaveWarning } from "./shared";

export const ExcelPage = () => <MyShop title="قطع المحل من ملف Excel">{(uid, s) => <NeedsShop shop={s}><Excel uid={uid} /></NeedsShop>}</MyShop>;

async function download(name: string, sheets: Sheet[]) {
  const url = URL.createObjectURL(new Blob([(await writeXlsx(sheets)) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name}.xlsx` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
const today = () => new Date().toLocaleDateString("en-CA");

/** One chosen file. `checked` and `saved` are by row; `wrong`: what is not saved, and why. */
interface Work { name: string; id: string; rows: Row[]; unread: string[]; wrong: Map<number, CellError[]>; checked: Map<number, Answer>; saved: Map<number, Answer> }
const put = (into: Map<number, Answer>, answers: Answer[]) => new Map([...into, ...answers.map((a) => [a.row, a] as const)]);
const problems = (wrong: Work["wrong"], answers: Answer[]) =>
  new Map([...wrong, ...answers.filter((a) => a.kind === "error").map((a) => [a.row, a.errors ?? []] as const)]);

function Excel({ uid }: { uid: string }) {
  const toast = useToast();
  const [work, setWork] = useState<Work | null>(null);
  const [step, setStep] = useState<"idle" | "reading" | "checking" | "saving" | "exporting">("idle");
  const [progress, setProgress] = useState<Progress>({ done: 0, total: 0 });
  const [exported, setExported] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [stock, setStock] = useState<"keep" | "file">("keep");
  const stop = useRef(false);
  useLeaveWarning(step === "saving");
  const busy = step !== "idle";

  const check = async (w: Work) => {
    setStep("checking");
    setProblem(null);
    const rows = w.rows.filter((r) => !w.wrong.has(r.row) && !w.checked.has(r.row));
    const r = await runImport(rows, sendRows, setProgress, { importId: w.id, mode: "check", stock: "keep", final: isFinal });
    setWork({ ...w, checked: put(w.checked, r.answers), wrong: problems(w.wrong, r.answers) });
    if (r.error) setProblem(errorMessage(r.error));
    setStep("idle");
  };
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setWork(null);
    setProblem(null);
    setStock("keep");
    setStep("reading");
    try {
      if (file.size > LIMITS.fileBytes) throw new SheetError("الملف أكبر من 5 ميغابايت. قسّمه إلى ملفين.");
      const data = await file.arrayBuffer(), table = await readTable(data), rows = toRows(table);
      const w: Work = { name: file.name, id: await fileId(data), rows, unread: unreadTitles(table), wrong: checkRows(rows), checked: new Map(), saved: new Map() };
      setWork(w);
      await check(w);
    } catch (e) {
      setProblem(e instanceof SheetError ? e.message : "تعذّرت قراءة الملف. اختره من جديد.");
      setStep("idle");
    }
  };
  /** New and changed parts, and those whose count is taken from the file by choice. */
  const toSave = (w: Work) => w.rows.filter((r) => {
    const a = w.checked.get(r.row);
    return a && !w.saved.has(r.row) && !w.wrong.has(r.row) && (a.kind === "create" || a.kind === "update" || (a.stockKept && stock === "file"));
  });
  const save = async (w: Work) => {
    setStep("saving");
    setProblem(null);
    stop.current = false;
    const r = await runImport(toSave(w), sendRows, setProgress, { importId: w.id, mode: "save", stock, final: isFinal, stopped: () => stop.current });
    setWork({ ...w, saved: put(w.saved, r.answers), wrong: problems(w.wrong, r.answers) });
    if (r.error) setProblem(`${errorMessage(r.error)} ما حُفظ بقي محفوظاً، ولن يتكرر.`);
    setStep("idle");
  };
  const exportStock = async () => {
    setStep("exporting");
    setExported(0);
    try {
      const all = await readStock(uid, setExported);
      if (all.length) await download(`قطع-المحل-${today()}`, [exportTable(all)]);
      else toast.info("لا توجد قطع في محلك بعد");
    } catch (e) {
      console.error("[parts] export failed:", (e as { code?: string })?.code ?? "offline");
      toast.error("تعذّر تنزيل القطع. تحقّق من اتصالك ثم حاول مجدداً.");
    }
    setStep("idle");
  };
  const left = work ? work.rows.filter((r) => !work.wrong.has(r.row) && !work.checked.has(r.row)).length : 0;
  return (
    <div className="space-y-5">
      <section className="card space-y-3 p-4 sm:p-5">
        <ol className="list-inside list-decimal space-y-1.5 text-sm leading-7 text-slate-700 dark:text-slate-200">
          <li>نزّل النموذج وانسخ قطعك إليه، أو نزّل قطعك الحالية وعدّلها.</li>
          <li>اختر الملف. نعرض لك ما سيتغيّر قبل أن نحفظ شيئاً.</li>
          <li>الخانة الفارغة لا تمسح القيمة القديمة، ولا تُحذف قطعة غائبة عن الملف.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void download("نموذج-القطع", templateSheets())} className="btn-secondary"><Download size={17} /> نزّل النموذج</button>
          <button type="button" disabled={busy} onClick={() => void exportStock()} className="btn-secondary">
            {step === "exporting" ? <><Loader2 size={17} className="animate-spin" /> {exported || ""} جارٍ التجهيز…</> : <><FileSpreadsheet size={17} /> نزّل قطعي</>}
          </button>
        </div>
        <label className={`btn-primary w-full cursor-pointer focus-within:ring-4 focus-within:ring-brand-200 ${busy ? "pointer-events-none opacity-60" : ""}`}>
          <Upload size={18} aria-hidden="true" /> {work ? "اختر ملفاً آخر" : "اختر ملف Excel أو CSV"}
          <input type="file" disabled={busy} className="sr-only" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => (void choose(e.target.files?.[0]), (e.target.value = ""))} />
        </label>
        <p className="text-xs text-slate-600 dark:text-slate-300">حتى {LIMITS.fileRows} قطعة و5 ميغابايت. الصور تُضاف بعد ذلك من صفحة كل قطعة.</p>
      </section>
      {step === "reading" && <p role="status" className="flex items-center gap-2 text-sm font-bold"><Loader2 size={18} className="animate-spin" /> نقرأ الملف…</p>}
      {(step === "checking" || step === "saving") && (
        <div className="card space-y-3 p-4">
          <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">{step === "checking" ? "نراجع القطع" : "نحفظ القطع. لا تغلق الصفحة"}: {progress.done} من {progress.total}
            <progress className="mt-2 block h-2.5 w-full accent-brand-600" max={progress.total || 1} value={progress.done} />
          </label>
          {step === "saving" && <button type="button" onClick={() => void (stop.current = true)} className="btn-ghost">إيقاف</button>}
        </div>
      )}
      {problem && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold leading-7 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{problem}</p>}
      {work && step === "idle" && (left ? <button type="button" onClick={() => void check(work)} className="btn-primary w-full">أكمل المراجعة</button>
        : <Preview work={work} stock={stock} setStock={setStock} waiting={toSave(work).length} onSave={() => void save(work)} />)}
    </div>
  );
}

const Fact = ({ n, children }: { n: number; children: ReactNode }) => (
  <div className="flex flex-col-reverse justify-end"><dt className="text-xs text-slate-600 dark:text-slate-300">{children}</dt><dd className="text-xl font-black text-slate-950 dark:text-white">{n}</dd></div>
);
const SHOWN = 100;

/** What the file would change, then what it changed. */
function Preview({ work: w, stock, setStock, waiting, onSave }: { work: Work; stock: "keep" | "file"; setStock: (s: "keep" | "file") => void; waiting: number; onSave: () => void }) {
  const checked = countsOf([...w.checked.values()]), saved = countsOf([...w.saved.values()]), kept = [...w.checked.values()].filter((a) => a.stockKept);
  const before = w.saved.size === 0, names = new Map(w.rows.map((r) => [r.row, r.cells.name ?? r.cells.sku ?? ""]));
  const wrong = [...w.wrong].sort((a, b) => a[0] - b[0]), warnings = [...w.checked.values()].filter((a) => a.warnings?.length && !w.wrong.has(a.row));
  const done = saved.create + saved.update + saved.same + saved.done;
  const box = "max-h-96 overflow-auto rounded-2xl border border-slate-200 dark:border-slate-700";
  return (
    <section aria-label={w.name} className="card space-y-5 p-4 sm:p-5">
      <h2 className="break-words font-black text-slate-950 dark:text-white"><bdi>{w.name}</bdi></h2>
      {done > 0 && <p role="status" className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300"><CircleCheck size={20} aria-hidden="true" /> حُفظ: {countLabel(done)}</p>}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-5 text-center sm:grid-cols-4">
        <Fact n={checked.create}>جديدة</Fact>
        <Fact n={checked.update}>تتغيّر</Fact>
        <Fact n={checked.same + checked.done}>كما هي</Fact>
        <Fact n={w.wrong.size}>فيها خطأ</Fact>
      </dl>
      {w.unread.length > 0 && before && (
        <p role="note" className="break-words rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-bold leading-7 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          أعمدة لم نتعرّف عليها ولن تُحفظ: {w.unread.slice(0, 20).map((t) => `«${t.slice(0, 40)}»`).join("، ")}. إن كان فيها سعر أو رقم قطعة، فاكتب عنوان العمود كما في النموذج قبل الحفظ.
        </p>
      )}
      {checked.done > 0 && <p className="text-sm text-slate-600 dark:text-slate-300">حفظنا {countLabel(checked.done)} من هذا الملف من قبل، ولن نكررها.</p>}
      {kept.length > 0 && before && (
        <fieldset className="space-y-2">
          <legend className="label">تغيّرت كمية {countLabel(kept.length)} بعد تنزيل هذا الملف</legend>
          {([["keep", "أبقِ الكمية الحالية"], ["file", "اكتب كمية الملف"]] as const).map(([v, label]) => (
            <label key={v} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-bold text-slate-800 dark:text-slate-100">
              <input type="radio" name="stock" className="h-5 w-5 accent-brand-600" checked={stock === v} onChange={() => setStock(v)} /> {label}
            </label>
          ))}
          <ul className={`${box} divide-y divide-slate-100 text-sm dark:divide-slate-800`}>
            {kept.slice(0, SHOWN).map((a) => (
              <li key={a.row} className="flex justify-between gap-3 px-3 py-2"><bdi className="min-w-0 truncate">{names.get(a.row)}</bdi>
                <span className="shrink-0 text-slate-600 dark:text-slate-300">الآن {a.quantity}، في الملف {w.rows.find((r) => r.row === a.row)?.cells.quantity}</span></li>
            ))}
          </ul>
        </fieldset>
      )}
      {wrong.length > 0 && (
        <div className="space-y-3">
          <h3 className="label mb-0">صفوف لن تُحفظ</h3>
          <div className={box}>
            <table className="w-full text-right text-sm">
              <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800"><tr><th scope="col" className="px-3 py-2">الصف</th><th scope="col" className="px-3 py-2">الخانة</th><th scope="col" className="px-3 py-2">السبب</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {wrong.slice(0, SHOWN).flatMap(([row, errors]) => errors.map((e, i) => (
                  <tr key={`${row} ${i}`} className="align-top"><td className="px-3 py-2 font-bold">{row}</td><td className="whitespace-nowrap px-3 py-2">{titleOf(e.column)}</td><td className="break-words px-3 py-2">{e.message}</td></tr>
                )))}
              </tbody>
            </table>
          </div>
          {wrong.length > SHOWN && <p className="text-xs text-slate-600 dark:text-slate-300">يظهر هنا أول {SHOWN}، وكلها في الملف.</p>}
          <button type="button" onClick={() => void download("صفوف-للتصحيح", [badRowsFile(w.rows, w.wrong)])} className="btn-secondary"><Download size={17} /> نزّل هذه الصفوف لتصحيحها</button>
        </div>
      )}
      {warnings.length > 0 && before && (
        <div className="space-y-2">
          <h3 className="label mb-0">راجع هذه قبل الحفظ. إن حفظت تبقى كما كتبتها</h3>
          <ul className={`${box} divide-y divide-slate-100 text-sm dark:divide-slate-800`}>
            {warnings.slice(0, SHOWN).map((a) => <li key={a.row} className="break-words px-3 py-2"><b>الصف {a.row}:</b> {a.warnings?.join("؛ ")}</li>)}
          </ul>
        </div>
      )}
      {waiting > 0 ? <button type="button" onClick={onSave} className="btn-primary w-full">{before ? (w.wrong.size ? "احفظ الصحيح" : "احفظ القطع") : "أكمل الحفظ"}: {countLabel(waiting)}</button>
        : done ? <Link href={DESK} className="btn-primary w-full">إلى محلي</Link>
        : <p className="text-sm font-bold text-slate-700 dark:text-slate-200">لا شيء يحتاج إلى حفظ.</p>}
    </section>
  );
}
