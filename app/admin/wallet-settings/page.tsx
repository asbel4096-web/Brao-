"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, CreditCard, Eye, EyeOff, Loader2, Lock, Plus, Save, Settings, Trash2, Wallet } from "lucide-react";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useWalletEnabled } from "@/hooks/use-wallet-enabled";
import { AdminPageSkeleton } from "@/components/admin/ui/admin-loading";
import { FinanceGate } from "@/components/admin/modules/finance/finance-gate";
import { useFinanceError } from "@/components/admin/modules/finance/use-finance-error";
import { walletGetConfig, walletSaveConfig } from "@/lib/wallet/admin-callables";
import {
  CONFIG_BOUNDS,
  SUPER_ADMIN_ONLY,
  canEditWalletConfig,
  type TopupMethod,
  type WalletConfig,
  configError,
  configPatch,
} from "@/lib/wallet/admin-finance";

/**
 * إعدادات المحفظة (Wallet Task 10b, 2026-12-18). The page is for money staff; the config editor
 * below is super_admin only (walletGetConfig / walletSaveConfig refuse admin).
 *
 * Loads walletGetConfig (including the receiving accounts, which live in the server-only
 * walletPrivate/topupMethods) and saves through walletSaveConfig: top-up methods (max 20), top-up
 * limits, second-approval threshold, recent sign-in window and the P2P limits. The draft is
 * checked with the same bounds as the server before sending. Card payments are locked (Q3): shown,
 * never sent.
 *
 * The older «إظهار المحفظة» switch (config/app.walletEnabled) stays for super_admin and admin as
 * before (its route allows finance.manage): useWalletVisible still reads it for the header wallet
 * button and the /wallet page. It does not depend on the config editor loading.
 */

export default function WalletSettingsPage() {
  return (
    <FinanceGate>
      <WalletSettings />
    </FinanceGate>
  );
}

function WalletSettings() {
  const { profile } = useAuth();
  return (
    <section className="max-w-3xl space-y-5" dir="rtl">
      <header className="flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <Settings size={20} />
        </div>
        <div>
          <h1 className="text-lg font-black text-slate-900 dark:text-white">إعدادات المحفظة</h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">طرق الشحن، الحدود، والتحويل بين المستخدمين</p>
        </div>
      </header>
      {canEditWalletConfig(profile) ? (
        <ConfigEditor />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center text-xs font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
          طرق الشحن والحدود: {SUPER_ADMIN_ONLY}
        </div>
      )}
      <WalletVisibilityCard />
    </section>
  );
}

const toNum = (s: string): number => (s.trim() === "" ? NaN : Number(s));
const showNum = (n: number): string => (Number.isFinite(n) ? String(n) : "");

const input =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900";

function ConfigEditor() {
  const toast = useToast();
  const { report, dialog } = useFinanceError();
  const [draft, setDraft] = useState<WalletConfig | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setLoadFailed(false);
    setAttempt((n) => n + 1);
  };

  useEffect(() => {
    walletGetConfig({}).then(
      (r) => setDraft(r.config),
      (e) => {
        setLoadFailed(true);
        report(e);
      }
    );
  }, [report, attempt]);

  if (loadFailed) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
        تعذّر تحميل إعدادات المحفظة.
        <button
          type="button"
          onClick={retry}
          className="ms-2 rounded-xl bg-white px-3 py-1 text-[11px] font-black text-rose-700 shadow-sm dark:bg-slate-900 dark:text-rose-300"
        >
          إعادة المحاولة
        </button>
        {dialog}
      </div>
    );
  }
  if (!draft) return <AdminPageSkeleton variant="form" />;

  const set = (patch: Partial<WalletConfig>) => setDraft({ ...draft, ...patch });
  const setP2p = (patch: Partial<WalletConfig["p2p"]>) => setDraft({ ...draft, p2p: { ...draft.p2p, ...patch } });
  const setMethod = (i: number, patch: Partial<TopupMethod>) =>
    set({ topupMethods: draft.topupMethods.map((m, j) => (j === i ? { ...m, ...patch } : m)) });

  const save = async () => {
    const err = configError(draft);
    if (err) {
      toast.warning(err.message);
      return;
    }
    setSaving(true);
    try {
      const r = await walletSaveConfig({ config: configPatch(draft) });
      setDraft(r.config);
      toast.success("تم حفظ إعدادات المحفظة");
    } catch (e) {
      report(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top-up methods */}
      <Card title={`طرق الشحن (${draft.topupMethods.length}/${CONFIG_BOUNDS.maxMethods})`}>
        <p className="mb-3 text-[11px] text-slate-500 dark:text-slate-400">
          يرى المستخدم الطرق المفعّلة فقط مع الحساب والتعليمات. بدون طريقة مفعّلة يتوقف الشحن.
        </p>
        <div className="space-y-3">
          {draft.topupMethods.map((m, i) => (
            <div key={i} className="rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-[11px] font-black text-slate-600 dark:text-slate-300">
                  المعرّف (لاتيني صغير)
                  <input value={m.id} onChange={(e) => setMethod(i, { id: e.target.value })} dir="ltr" maxLength={30} className={`${input} font-mono`} />
                </label>
                <label className="text-[11px] font-black text-slate-600 dark:text-slate-300">
                  الاسم
                  <input value={m.label} onChange={(e) => setMethod(i, { label: e.target.value })} maxLength={40} className={input} />
                </label>
                <label className="text-[11px] font-black text-slate-600 dark:text-slate-300 sm:col-span-2">
                  حساب الاستلام
                  <input value={m.account} onChange={(e) => setMethod(i, { account: e.target.value })} dir="ltr" maxLength={80} className={`${input} font-mono`} />
                </label>
                <label className="text-[11px] font-black text-slate-600 dark:text-slate-300 sm:col-span-2">
                  التعليمات
                  <textarea
                    rows={2}
                    value={m.instructions}
                    onChange={(e) => setMethod(i, { instructions: e.target.value })}
                    maxLength={500}
                    className={`${input} resize-none`}
                  />
                </label>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-[12px] font-black text-slate-700 dark:text-slate-200">
                  <input type="checkbox" checked={m.enabled} onChange={(e) => setMethod(i, { enabled: e.target.checked })} />
                  مفعّلة
                </label>
                <button
                  type="button"
                  onClick={() => set({ topupMethods: draft.topupMethods.filter((_, j) => j !== i) })}
                  className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-black text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                >
                  <Trash2 size={12} />
                  حذف
                </button>
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          disabled={draft.topupMethods.length >= CONFIG_BOUNDS.maxMethods}
          onClick={() =>
            set({ topupMethods: [...draft.topupMethods, { id: "", label: "", account: "", instructions: "", enabled: true }] })
          }
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-[12px] font-black text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Plus size={13} />
          إضافة طريقة
        </button>
      </Card>

      {/* Limits */}
      <Card title="حدود الشحن والموافقات">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label="أقل مبلغ شحن (د.ل)" value={draft.minTopup} onChange={(v) => set({ minTopup: v })} />
          <NumField label="أعلى مبلغ شحن (د.ل)" value={draft.maxTopup} onChange={(v) => set({ maxTopup: v })} />
          <NumField
            label="الموافقة الثانية من (د.ل)"
            hint="لا يتجاوز أعلى مبلغ شحن"
            value={draft.secondApprovalAt}
            onChange={(v) => set({ secondApprovalAt: v })}
          />
          <NumField
            label="تسجيل الدخول الحديث (ثانية)"
            hint="من 60 إلى 3600"
            value={draft.recentLoginSec}
            onChange={(v) => set({ recentLoginSec: v })}
          />
        </div>
      </Card>

      {/* P2P */}
      <Card title="التحويل بين المستخدمين">
        <label className="mb-3 inline-flex items-center gap-2 text-[12px] font-black text-slate-700 dark:text-slate-200">
          <input type="checkbox" checked={draft.p2p.enabled} onChange={(e) => setP2p({ enabled: e.target.checked })} />
          التحويل مفعّل
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <NumField label="عدد التحويلات يومياً" hint="من 1 إلى 50" value={draft.p2p.maxPerDay} onChange={(v) => setP2p({ maxPerDay: v })} />
          <NumField
            label="مجموع التحويل يومياً (د.ل)"
            hint="حتى 100000"
            value={draft.p2p.maxAmountPerDay}
            onChange={(v) => setP2p({ maxAmountPerDay: v })}
          />
          <NumField
            label="حد التحويل الواحد (د.ل)"
            hint="حتى 100000"
            value={draft.p2p.maxAmountPerTransfer}
            onChange={(v) => setP2p({ maxAmountPerTransfer: v })}
          />
        </div>
      </Card>

      {/* Cards: locked (Q3) */}
      <div className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="grid h-10 w-10 place-items-center rounded-2xl bg-slate-200 text-slate-500 dark:bg-slate-800">
          <CreditCard size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-black text-slate-700 dark:text-slate-200">الدفع بالبطاقات</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">مقفل: لا يوجد مزوّد بطاقات بعد.</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-1 text-[10px] font-black text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <Lock size={11} />
          مقفل
        </span>
      </div>

      <button
        type="button"
        onClick={save}
        disabled={saving}
        className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-brand-600 text-sm font-black text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
      >
        {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
        حفظ الإعدادات
      </button>
      {dialog}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-2 text-sm font-black text-slate-900 dark:text-white">{title}</h2>
      {children}
    </div>
  );
}

function NumField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="text-[11px] font-black text-slate-600 dark:text-slate-300">
      {label}
      <input
        inputMode="numeric"
        value={showNum(value)}
        onChange={(e) => onChange(toNum(e.target.value))}
        dir="ltr"
        className={`${input} tabular-nums`}
      />
      {hint && <span className="mt-0.5 block text-[10px] font-bold text-slate-400">{hint}</span>}
    </label>
  );
}

// ============================================================
// «إظهار المحفظة» (config/app.walletEnabled, read by useWalletVisible)
// ============================================================
function WalletVisibilityCard() {
  const toast = useToast();
  const { enabled, loading } = useWalletEnabled();
  const [local, setLocal] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading && local === null) setLocal(enabled);
  }, [enabled, loading, local]);

  const toggle = async (next: boolean) => {
    setSaving(true);
    setLocal(next);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/admin/wallet-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ walletEnabled: next }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "فشل الحفظ");
      toast.success(next ? "تم إظهار المحفظة للجميع" : "تم إخفاء المحفظة عن الجميع");
    } catch (err: any) {
      toast.error(err?.message || "فشل الحفظ");
      setLocal(!next);
    } finally {
      setSaving(false);
    }
  };

  if (local === null) return null;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-4">
        <div
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${
            local ? "bg-blue-50 text-blue-600 dark:bg-blue-900/30" : "bg-slate-100 text-slate-400 dark:bg-slate-800"
          }`}
        >
          <Wallet size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">إظهار المحفظة في الموقع</h2>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {local ? "زر المحفظة وصفحتها ظاهران للمستخدمين" : "زر المحفظة وصفحتها مخفيان"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => toggle(!local)}
          disabled={saving}
          aria-label="تبديل إظهار المحفظة"
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
            local ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700"
          }`}
        >
          <motion.span
            layout
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
            className={`absolute top-1 grid h-6 w-6 place-items-center rounded-full bg-white shadow ${local ? "right-1" : "right-7"}`}
          >
            {saving ? (
              <Loader2 size={12} className="animate-spin text-blue-600" />
            ) : local ? (
              <Check size={12} className="text-blue-600" />
            ) : null}
          </motion.span>
        </button>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-400">
        {local ? <Eye size={12} /> : <EyeOff size={12} />}
        الأرصدة تبقى محفوظة؛ هذا يخفي الواجهة فقط.
      </p>
    </div>
  );
}
