"use client";

import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from "firebase/firestore";
import { ArrowDown, ArrowUp, Eye, EyeOff, Globe, Smartphone } from "lucide-react";
import { db } from "@/lib/firebase";
import { useToast } from "@/contexts/ToastContext";
import { useHomepageConfig } from "@/hooks/admin/use-homepage-config";
import {
  ALWAYS_SHOWN,
  WEB_SECTIONS,
  appSections,
  moveKey,
  toggleKey,
  webLayout,
  type AppSection,
  type WebSectionKey,
} from "@/lib/home-layout";

const LISTS = [
  { key: "web", label: "الموقع", Icon: Globe },
  { key: "app", label: "التطبيق", Icon: Smartphone },
] as const;

/** ترتيب أقسام الرئيسية: قائمة للموقع وقائمة للتطبيق (أقسامهما مختلفة). */
export function HomeOrderTab() {
  const [list, setList] = useState<(typeof LISTS)[number]["key"]>("web");
  return (
    <div className="space-y-3">
      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
        {LISTS.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={list === key}
            onClick={() => setList(key)}
            className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-black transition ${
              list === key
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      {list === "web" ? <WebOrder /> : <AppOrder />}
    </div>
  );
}

function WebOrder() {
  const { config, loading, saving, save } = useHomepageConfig();
  const toast = useToast();
  const { order, hidden } = webLayout(config);

  const store = async (nextOrder: WebSectionKey[], nextHidden: WebSectionKey[]) => {
    try {
      await save({ webOrder: nextOrder, webHidden: nextHidden });
    } catch {
      toast.error("لم يُحفظ التغيير. تحقّق من الاتصال وحاول مرة أخرى.");
    }
  };

  if (loading) return <Loading />;
  return (
    <OrderList
      note="يظهر التغيير لزوّار الموقع خلال دقيقتين تقريباً. أسفل الصفحة ثابت."
      busy={saving}
      rows={order.map((key) => ({
        id: key,
        label: WEB_SECTIONS.find((s) => s.key === key)!.label,
        visible: !hidden.has(key),
        locked: key === ALWAYS_SHOWN,
      }))}
      onMove={(id, step) => store(moveKey(order, id as WebSectionKey, step), Array.from(hidden))}
      onToggle={(id) => store(order, toggleKey(Array.from(hidden), id as WebSectionKey))}
    />
  );
}

/** عقد taxonomy (kind=home_section) التي يقرأها التطبيق مباشرةً، ويعدّلها أيضاً من لوحته. */
function AppOrder() {
  const toast = useToast();
  const [sections, setSections] = useState<AppSection[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "taxonomy"), where("kind", "==", "home_section")),
        (snap) => {
          setFailed(false);
          setSections(appSections(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
        },
        () => setFailed(true)
      ),
    []
  );

  const run = async (write: () => Promise<void>) => {
    setBusy(true);
    try {
      await write();
    } catch {
      toast.error("لم يُحفظ التغيير. تحقّق من الاتصال وحاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  };

  if (failed) return <Notice text="تعذّر تحميل أقسام التطبيق. أعد فتح الصفحة." />;
  if (!sections) return <Loading />;
  if (sections.length === 0)
    return <Notice text="لم تُهيّأ أقسام التطبيق بعد. افتح «تخطيط الرئيسية» في لوحة التحكم داخل التطبيق مرة واحدة." />;

  const ids = sections.map((s) => s.id);
  return (
    <OrderList
      note="يظهر التغيير في التطبيق مباشرةً."
      busy={busy}
      rows={sections}
      onMove={(id, step) =>
        run(async () => {
          const batch = writeBatch(db);
          moveKey(ids, id, step).forEach((node, order) => batch.update(doc(db, "taxonomy", node), { order }));
          await batch.commit();
        })
      }
      onToggle={(id) =>
        run(() =>
          setDoc(
            doc(db, "taxonomy", id),
            { active: !sections.find((s) => s.id === id)!.visible, updatedAt: serverTimestamp() },
            { merge: true }
          )
        )
      }
    />
  );
}

interface Row {
  id: string;
  label: string;
  visible: boolean;
  locked?: boolean;
}

interface OrderListProps {
  note: string;
  rows: Row[];
  busy: boolean;
  onMove: (id: string, step: 1 | -1) => void;
  onToggle: (id: string) => void;
}

const BUTTON =
  "grid h-10 w-10 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800";

function OrderList({ note, rows, busy, onMove, onToggle }: OrderListProps) {
  return (
    <div className="space-y-2">
      <p className="px-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
      <ol className="space-y-2">
        {rows.map((row, i) => (
          <li
            key={row.id}
            className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 ps-3 dark:border-slate-800 dark:bg-slate-900"
          >
            <span className="w-6 shrink-0 text-center text-xs font-black tabular-nums text-slate-400">{i + 1}</span>
            <p className={`min-w-0 flex-1 text-sm font-black ${row.visible ? "text-slate-900 dark:text-white" : "text-slate-400 dark:text-slate-500"}`}>
              {row.label}
              {!row.visible && <span className="ms-2 text-xs font-bold">مخفي</span>}
            </p>
            {!row.locked && (
              <button type="button" className={BUTTON} disabled={busy} onClick={() => onToggle(row.id)} aria-label={`${row.visible ? "إخفاء" : "إظهار"} ${row.label}`}>
                {row.visible ? <Eye size={18} /> : <EyeOff size={18} />}
              </button>
            )}
            <button type="button" className={BUTTON} disabled={busy || i === 0} onClick={() => onMove(row.id, -1)} aria-label={`رفع ${row.label}`}>
              <ArrowUp size={18} />
            </button>
            <button type="button" className={BUTTON} disabled={busy || i === rows.length - 1} onClick={() => onMove(row.id, 1)} aria-label={`خفض ${row.label}`}>
              <ArrowDown size={18} />
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

const Loading = () => <div aria-label="جارٍ التحميل" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />;

const Notice = ({ text }: { text: string }) => (
  <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">{text}</p>
);
