"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, DoorClosed, DoorOpen, Eye, FileSpreadsheet, Plus, Store as StoreIcon, Trash2, type LucideIcon } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { Message } from "@/components/electronics/ui";
import { useToast } from "@/contexts/ToastContext";
import { useRead } from "@/hooks/electronics/use-electronics";
import { errorMessage } from "@/lib/electronics/client";
import { LIMITS, countLabel, shopPath, type PartsShop } from "@/lib/parts-stores/core";
import { deskNote, type PartsReview } from "@/lib/parts-stores/desk";
import { closeShop, deleteShop, readCounts, readFigures } from "@/lib/parts-stores/my-client";
import { DESK, MyShop } from "./shared";
import { StockList } from "./stock";

/** The desk of the shop: where it stands, its figures, its stock. */
export const MyShopPage = () => (
  <MyShop title="محلي" back={false}>
    {(uid, s, r) => s ? <Desk uid={uid} shop={s} review={r} /> : (
      <Message icon={StoreIcon} text="اعرض قطع محلك كلها: أضفها واحدة واحدة أو من ملف Excel. نراجع أوراق المحل قبل أن يظهر للزبائن."
        action={<Link href={`${DESK}/edit`} className="btn-primary">افتح محل قطع غيار</Link>} />
    )}
  </MyShop>
);

const DOTS: Record<string, string> = { pending: "bg-amber-500", approved: "bg-emerald-500", rejected: "bg-rose-500", suspended: "bg-rose-500" };
function State({ shop: s, review }: { shop: PartsShop; review: PartsReview | null }) {
  const { status, why, note } = deskNote(s, review);
  const wanted = s.status === "approved" ? review?.waiting?.name : null;
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="break-words text-xl font-black text-slate-950 dark:text-white"><bdi>{s.name}</bdi></h2>
      <p className="mt-1.5 flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${DOTS[s.status]}`} /> {status}</p>
      {why && <p className="mt-2 break-words text-sm text-slate-800 dark:text-slate-100">{why}</p>}
      {note && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{note}</p>}
      {wanted && wanted !== s.name && <p className="mt-2 font-black text-slate-900 dark:text-white"><bdi>{wanted}</bdi></p>}
    </section>
  );
}

function LinkRow({ href, icon: Icon, title, note }: { href: string; icon: LucideIcon; title: string; note: string }) {
  return (
    <Link href={href} className="card flex items-center gap-3 p-4 transition hover:border-brand-300">
      <Icon size={21} aria-hidden="true" className="shrink-0 text-brand-700 dark:text-brand-300" />
      <span className="min-w-0 flex-1">
        <span className="block font-black text-slate-900 dark:text-white">{title}</span>
        <span className="block text-xs text-slate-600 dark:text-slate-300">{note}</span>
      </span>
      <ChevronLeft size={18} aria-hidden="true" className="shrink-0 text-slate-400" />
    </Link>
  );
}

function Desk({ uid, shop: s, review }: { uid: string; shop: PartsShop; review: PartsReview | null }) {
  const [round, setRound] = useState(0);
  const counts = useRead(`parts counts ${uid} ${round}`, () => readCounts(uid)).value;
  const figures = useRead(`parts figures ${uid}`, () => readFigures(uid)).value;
  const works = s.status !== "suspended", total = review?.itemsTotal ?? 0, limit = review?.itemsLimit ?? LIMITS.items;
  const facts: [string, number | undefined][] = [
    ["كل القطع", total], ["نفدت", counts?.out], ["آخر القطع", counts?.low], ["زيارات الصفحة في 30 يوماً", figures?.visits], ["ضغطات الاتصال في 30 يوماً", figures?.contacts],
  ];
  return (
    <div className="space-y-4">
      <State shop={s} review={review} />
      <dl className="card grid grid-cols-2 gap-x-3 gap-y-5 p-4 text-center sm:grid-cols-5">
        {facts.map(([label, n]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-xs text-slate-600 dark:text-slate-300">{label}</dt>
            <dd className="text-xl font-black text-slate-950 dark:text-white">{n ?? "—"}</dd>
          </div>
        ))}
      </dl>
      {total * 10 >= limit * 9 && <p className="text-sm text-slate-600 dark:text-slate-300">الحد الأعلى لمحلك: {countLabel(limit)}. راسلنا لزيادته.</p>}
      {works && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href={`${DESK}/item`} className="btn-primary min-h-16"><Plus size={19} /> أضف قطعة</Link>
          <LinkRow href={`${DESK}/import`} icon={FileSpreadsheet} title="ملف Excel" note="أضف قطعك كلها مرة واحدة، أو نزّل مخزونك" />
          <LinkRow href={`${DESK}/edit`} icon={StoreIcon} title="بيانات المحل" note="الاسم والصور والعنوان والأرقام" />
          {s.visible && <LinkRow href={shopPath(uid)} icon={Eye} title="صفحة المحل" note="كما يراها الزبائن" />}
        </div>
      )}
      {!!figures?.top.length && (
        <section className="card p-4">
          <h2 className="font-black text-slate-950 dark:text-white">الأكثر مشاهدة</h2>
          <ol className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
            {figures.top.map((t) => (
              <li key={t.item.id} className="flex items-center gap-3 py-2.5 text-sm">
                <bdi className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100">{t.item.name}</bdi>
                <span className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300"><Eye size={15} aria-label="مشاهدات" /> {t.views}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <StockList uid={uid} canEdit={works} onChanged={() => setRound((n) => n + 1)} />
      {works && <Danger shop={s} total={total} />}
    </div>
  );
}

/** Closing for a while, and deleting. */
function Danger({ shop: s, total }: { shop: PartsShop; total: number }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const remove = async () => {
    const n = countLabel(total);
    const ok = await confirm({
      title: "حذف المحل؟", confirmLabel: "حذف", tone: "danger",
      message: n ? `تُحذف صفحة المحل وقطعه كلها (${n}). لا يمكن التراجع عن الحذف.` : "تُحذف صفحة المحل وبياناته. لا يمكن التراجع عن الحذف.",
    });
    if (ok) await run(deleteShop, "حُذف المحل");
  };
  const Door = s.closed ? DoorOpen : DoorClosed;
  return (
    <div className="flex flex-wrap justify-center gap-2 pt-4">
      <button type="button" disabled={busy} onClick={() => void run(() => closeShop(!s.closed), s.closed ? "فُتح المحل للزبائن" : "أُغلق المحل مؤقتاً")} className="btn-ghost"><Door size={17} /> {s.closed ? "فتح المحل" : "إغلاق مؤقت"}</button>
      <button type="button" disabled={busy} onClick={() => void remove()} className="btn-ghost text-rose-700 dark:text-rose-300"><Trash2 size={17} /> حذف المحل</button>
    </div>
  );
}
