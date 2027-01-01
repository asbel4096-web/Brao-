"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, Eye, EyeOff, Loader2, Minus, PackageOpen, Percent, Plus, Search, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { Chip, LOAD_FAILED, Message, Retry } from "@/components/electronics/ui";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useToast } from "@/contexts/ToastContext";
import { errorMessage } from "@/lib/electronics/client";
import { AVAILABILITY, LIMITS, countLabel, itemPath, priceLabel, type PartsItem } from "@/lib/parts-stores/core";
import { Counter } from "@/lib/parts-stores/desk";
import { latinDigits } from "@/lib/parts-stores/fit";
import { changeMany, changeStock, readMine, readPrivates, type BulkAction, type StockFilter } from "@/lib/parts-stores/my-client";
import { matchesText } from "@/lib/parts-stores/search";
import { cn } from "@/lib/utils";
import { PartPhoto } from "../card";
import { stockColor } from "../ui";
import { DESK } from "./shared";

const FILTERS: Record<StockFilter, string> = { all: "الكل", out: "نفدت", hidden: "مخفية", noPhoto: "بلا صورة", noPrice: "بلا سعر" };
/** The server answers one condition at a time; the others are checked here. */
const wanted = (i: PartsItem, filter: StockFilter, text: string) => (!text.trim() || matchesText(i.words, text))
  && ({ all: true, out: i.availability === "out", hidden: i.hidden, noPhoto: !i.images.length, noPrice: i.price === null })[filter];

interface List { items: PartsItem[]; more: boolean; loading: boolean; failed: boolean }
const EMPTY: List = { items: [], more: true, loading: false, failed: false };

/** The stock of the shop: search, filters, «+» and «−», and changes of many parts at once. */
export function StockList({ uid, canEdit, onChanged }: { uid: string; canEdit: boolean; onChanged: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<StockFilter>("all");
  const [typed, setTyped] = useState("");
  const [text, setText] = useState("");
  const [round, setRound] = useState(0);
  const [list, setList] = useState<List>(EMPTY);
  const [choosing, setChoosing] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(false);
  const [, draw] = useState(0);
  const counters = useRef(new Map<string, Counter>());
  /** Changes with every new question, so a late answer to an old one is dropped. */
  const question = useRef<{ cursor: unknown; loading: boolean }>({ cursor: null, loading: false });
  const changed = useRef(onChanged);
  changed.current = onChanged;
  const say = useRef(toast);
  say.current = toast;

  useEffect(() => {
    const id = setTimeout(() => setText(typed.trim()), 450);
    return () => clearTimeout(id);
  }, [typed]);
  // What was pressed is still sent when the page is left.
  useEffect(() => {
    const all = counters.current, flush = () => all.forEach((c) => c.flush());
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const load = useCallback(async () => {
    const q = question.current;
    if (q.loading) return;
    q.loading = true;
    setList((l) => ({ ...l, loading: true, failed: false }));
    try {
      const found: PartsItem[] = [];
      let more = true;
      // A rare condition would otherwise show an empty list between two full ones.
      for (let n = 0; n < 8 && more && found.length < 12; n++) {
        const page = await readMine(uid, filter, text, q.cursor);
        if (q !== question.current) return;
        found.push(...page.items.filter((i) => wanted(i, filter, text)));
        q.cursor = page.cursor;
        more = page.more;
      }
      const own = await readPrivates(found.map((i) => i.id));
      if (q !== question.current) return;
      for (const [id, p] of own) {
        if (counters.current.get(id)?.busy) continue;
        counters.current.set(id, new Counter(p.quantity, async (delta) => {
          const r = await changeStock(id, delta);
          setList((l) => ({ ...l, items: l.items.map((i) => (i.id === id ? { ...i, availability: r.availability, inStock: r.availability !== "out" } : i)) }));
          changed.current();
          return r.quantity;
        }, () => draw((n) => n + 1), (e) => say.current.error(errorMessage(e))));
      }
      setList((l) => ({ items: [...l.items, ...found.filter((i) => !l.items.some((x) => x.id === i.id))], more, loading: false, failed: false }));
    } catch (e) {
      if (q !== question.current) return;
      console.error("[parts] stock failed:", (e as { code?: string })?.code ?? "offline");
      setList((l) => ({ ...l, loading: false, failed: true }));
    } finally {
      q.loading = false;
    }
  }, [uid, filter, text]);
  useEffect(() => {
    question.current = { cursor: null, loading: false };
    setList(EMPTY);
    setChosen([]);
    void load();
    return () => void (question.current = { cursor: null, loading: true });
  }, [load, round]);

  const many = async (action: BulkAction, by?: number) => {
    const ids = list.items.map((i) => i.id).filter((id) => chosen.includes(id));
    if (!ids.length) return;
    if (action === "delete" && !(await confirm({ title: "حذف القطع المحددة؟", message: `العدد: ${countLabel(ids.length)}. لا يمكن التراجع عن الحذف.`, confirmLabel: "حذف", tone: "danger" }))) return;
    setBusy(true);
    try {
      const n = await changeMany(ids, action, by);
      n ? toast.success(`تم التغيير: ${countLabel(n)}`) : toast.info("لا شيء يحتاج إلى تغيير");
      setChoosing(false);
      setRound((r) => r + 1);
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const toggle = (id: string) => {
    if (chosen.includes(id)) setChosen(chosen.filter((x) => x !== id));
    else if (chosen.length < LIMITS.bulkItems) setChosen([...chosen, id]);
    else toast.warning(`يمكن تحديد ${LIMITS.bulkItems} قطعة في المرة الواحدة`);
  };
  const off = busy || !chosen.length;

  return (
    <section aria-labelledby="my-parts" className="pt-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="my-parts" className="text-xl font-black text-slate-950 dark:text-white">القطع</h2>
        {canEdit && <button type="button" onClick={() => (setChoosing(!choosing), setChosen([]))} className="btn-ghost">{choosing ? "إلغاء التحديد" : "تحديد عدة قطع"}</button>}
      </div>
      <div className="relative">
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
        <input type="search" dir="auto" className="input h-12 pr-11" maxLength={60} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="اسم القطعة أو رقمها" aria-label="ابحث في قطعك" />
      </div>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 [&>*]:shrink-0" role="group" aria-label="ترشيح القطع">
        {(Object.keys(FILTERS) as StockFilter[]).map((f) => <Chip key={f} selected={filter === f} onClick={() => setFilter(f)}>{FILTERS[f]}</Chip>)}
      </div>
      {choosing && (
        <div className="mt-3 space-y-2">
          <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{chosen.length ? `المحدد: ${countLabel(chosen.length)}` : "اضغط القطع التي تريدها"}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={off} onClick={() => void many("show")} className="btn-secondary"><Eye size={16} /> إظهار</button>
            <button type="button" disabled={off} onClick={() => void many("hide")} className="btn-secondary"><EyeOff size={16} /> إخفاء</button>
            <button type="button" disabled={off} onClick={() => setPercent(true)} className="btn-secondary"><Percent size={16} /> تغيير السعر</button>
            <button type="button" disabled={off} onClick={() => void many("delete")} className="btn-secondary text-rose-700 dark:text-rose-300"><Trash2 size={16} /> حذف</button>
          </div>
        </div>
      )}
      <ul className="mt-4 space-y-2.5">
        {list.items.map((i) => (
          <StockRow key={i.id} item={i} counter={counters.current.get(i.id)} canEdit={canEdit} choosing={choosing} chosen={chosen.includes(i.id)} onToggle={() => toggle(i.id)} />
        ))}
      </ul>
      {list.failed ? <Message icon={PackageOpen} text={LOAD_FAILED} action={<Retry onClick={() => void load()} />} />
        : list.loading ? <Loader2 size={26} aria-label="جارٍ التحميل" className="mx-auto my-6 animate-spin text-brand-600" />
        : list.more ? <button type="button" onClick={() => void load()} className="btn-secondary mx-auto mt-4 flex">عرض المزيد</button>
        : !list.items.length && <Message icon={PackageOpen} text={filter === "all" && !text ? "أضف أول قطعة لمحلك" : "لا توجد قطع هنا"} />}
      <PercentSheet open={percent} onClose={() => setPercent(false)} onPick={(n) => (setPercent(false), void many("price", n))} />
    </section>
  );
}

function StockRow({ item: i, counter: c, canEdit, choosing, chosen, onToggle }: {
  item: PartsItem; counter: Counter | undefined; canEdit: boolean; choosing: boolean; chosen: boolean; onToggle: () => void;
}) {
  const about = (
    <>
      <PartPhoto item={i} className="h-16 w-16" />
      <span className="min-w-0 flex-1">
        <bdi className="line-clamp-2 break-words text-sm font-black text-slate-950 dark:text-white">{i.name}</bdi>
        <span className={cn("block text-sm font-bold", i.price === null ? "text-slate-600 dark:text-slate-300" : "text-brand-700 dark:text-brand-300")}>{priceLabel(i)}</span>
        <span className="flex flex-wrap gap-x-3 text-xs font-bold text-slate-600 dark:text-slate-300">
          <span className={stockColor(i)}>{AVAILABILITY[i.availability]}</span>{i.hidden && <span>مخفية</span>}
        </span>
        {i.removed && <span className="mt-0.5 block text-xs font-bold text-rose-700 dark:text-rose-300">أزالتها الإدارة{i.removal && `: ${i.removal}`}</span>}
      </span>
    </>
  );
  const className = "flex w-full items-start gap-3 rounded-2xl text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500";
  const step = "grid h-11 w-11 place-items-center rounded-xl border border-slate-200 text-slate-800 transition hover:border-brand-300 disabled:opacity-40 dark:border-slate-700 dark:text-slate-100";
  return (
    <li className={cn("card p-3", chosen && "border-brand-500 bg-brand-50 dark:border-brand-400 dark:bg-brand-900/30")}>
      {choosing ? (
        <button type="button" aria-pressed={chosen} onClick={onToggle} className={className}>
          {about}
          <span aria-hidden="true" className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border", chosen ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 dark:border-slate-600")}>{chosen && <Check size={15} />}</span>
        </button>
      ) : <Link href={canEdit && !i.removed ? `${DESK}/item?id=${i.id}` : itemPath(i.id)} className={className}>{about}</Link>}
      {!choosing && !i.removed && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1" role="group" aria-label={`كمية ${i.name}`}>
            {canEdit && <button type="button" aria-label="إنقاص الكمية" disabled={!c?.shown} onClick={() => c?.press(-1)} className={step}><Minus size={18} /></button>}
            <output className="min-w-14 text-center text-lg font-black text-slate-950 dark:text-white">{c ? c.shown : "—"}</output>
            {canEdit && <button type="button" aria-label="زيادة الكمية" disabled={!c} onClick={() => c?.press(1)} className={step}><Plus size={18} /></button>}
          </div>
          {canEdit && <Link href={`${DESK}/item?copy=${i.id}`} className="btn-ghost min-h-11"><Copy size={16} /> نسخ قطعة</Link>}
        </div>
      )}
    </li>
  );
}

function PercentSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (n: number) => void }) {
  const [typed, setTyped] = useState("");
  const [wrong, setWrong] = useState(false);
  useEffect(() => { if (open) { setTyped(""); setWrong(false); } }, [open]);
  const ok = () => {
    const s = latinDigits(typed).replace("٫", ".").trim(), n = Number(s);
    if (!s || !Number.isFinite(n) || n === 0 || n < -90 || n > 500) return setWrong(true);
    onPick(n);
  };
  return (
    <Sheet open={open} title="تغيير السعر بنسبة" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), ok())}>
        <label className="block">
          <span className="label">النسبة %</span>
          <input autoFocus dir="ltr" className="input" maxLength={7} value={typed} aria-invalid={wrong} onChange={(e) => (setTyped(e.target.value), setWrong(false))} />
        </label>
        {wrong ? <p role="alert" className="text-sm font-bold text-rose-700 dark:text-rose-300">اكتب نسبة من -90 إلى 500</p>
          : <p className="text-sm text-slate-600 dark:text-slate-300">10 للزيادة، و <bdi dir="ltr">-10</bdi> للتخفيض. القطع بلا سعر لا تتغير.</p>}
        <button type="submit" className="btn-primary w-full">تغيير السعر</button>
      </form>
    </Sheet>
  );
}
