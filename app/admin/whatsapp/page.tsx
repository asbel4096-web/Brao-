"use client";

import { useCallback, useEffect, useState } from "react";
import { Tajawal } from "next/font/google";
import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { WhatsappDashboard, type DashboardActions } from "@/components/admin/modules/whatsapp/dashboard";
import { useConfirm } from "@/components/confirm-dialog";
import { useToast } from "@/contexts/ToastContext";
import { campaignIdFor, usd, type Overview } from "@/lib/whatsapp/core";
import {
  whatsappCampaign, whatsappOverview, whatsappSaveSettings, whatsappSubmitTemplates, whatsappTest,
} from "@/lib/whatsapp/callables";

const tajawal = Tajawal({ subsets: ["arabic", "latin"], weight: ["400", "500", "700", "900"], display: "swap" });

const TEST_RESULT: Record<string, string> = {
  failed: "رفضت Meta الرسالة. السبب في «رسائل لم تصل».",
  retry: "Meta مشغولة الآن. جرّب بعد قليل.",
  unknown: "لم يصل رد من Meta. راقب هاتفك قبل إعادة المحاولة.",
};

function WhatsappAdmin() {
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<Overview | null>(null);
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState<string | null>("refresh");
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (d: number) => {
    setBusy("refresh");
    try {
      setData(await whatsappOverview({ days: d }));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }, []);
  useEffect(() => { void load(days); }, [load, days]);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try {
      await fn();
    } catch (e: any) {
      toast.error(e?.message || "تعذّر التنفيذ.");
    } finally {
      setBusy(null);
    }
  };

  const actions: DashboardActions = {
    refresh: () => void load(days),
    setDays,
    save: async (s) => {
      if (s.enabled && !s.testMode && (!data?.settings.enabled || data.settings.testMode)) {
        const ok = await confirm({
          title: "بدء الإرسال للعملاء؟",
          message: "ستصل الإشعارات والعروض لمن وافق عليها، ورمز الدخول لمن يطلبه إن كان مفعّلاً. تُحتسب تكلفتها على حسابك في Meta.",
          confirmLabel: "بدء الإرسال",
          tone: "warning",
        });
        if (!ok) return;
      }
      await run("save", async () => {
        const { settings } = await whatsappSaveSettings(s);
        setData((d) => (d ? { ...d, settings } : d));
        toast.success("حُفظت الإعدادات.");
      });
    },
    test: (kind, testPhone) => run(`test:${kind}`, async () => {
      const r = await whatsappTest(testPhone ? { kind, testPhone } : { kind });
      if (r.status === "accepted") toast.success(`قبلت Meta الرسالة إلى ${r.phone}. تأكّد من وصولها.`);
      else toast.error(TEST_RESULT[r.status] ?? "تعذّر الإرسال.");
    }),
    submitTemplates: () => run("templates", async () => {
      const { results } = await whatsappSubmitTemplates({});
      const bad = results.filter((r) => r.result.startsWith("error")).length;
      if (bad) toast.error(`لم تقبل Meta ${bad} من القوالب.`);
      else toast.success("أُرسلت القوالب لمراجعة Meta.");
      await load(days);
    }),
    campaign: (text) => run("campaign", async () => {
      const campaignId = campaignIdFor(text);
      const { size, maxCostUsd = 0 } = await whatsappCampaign({ campaignId, text, dryRun: true });
      if (size === 0) { toast.error("لا يوجد من وافق على العروض بعد."); return; }
      const ok = await confirm({
        title: `إرسال العرض إلى ${size.toLocaleString("ar-LY")} شخص؟`,
        message: `التكلفة حتى ${usd(maxCostUsd)}. لا يمكن سحب الرسائل بعد إرسالها.`,
        confirmLabel: "إرسال العرض",
        tone: "warning",
      });
      if (!ok) return;
      let cursor: string | undefined;
      let sent = 0;
      let earlier = 0;
      do {
        const r = await whatsappCampaign({ campaignId, text, dryRun: false, confirmCount: size, cursor });
        sent += r.outcomes?.accepted ?? 0;
        earlier += r.outcomes?.duplicate ?? 0;
        cursor = r.nextCursor ?? undefined;
      } while (cursor);
      const n = (v: number) => v.toLocaleString("ar-LY");
      const skipped = Math.max(0, size - sent - earlier);
      const summary = `أُرسل العرض إلى ${n(sent)} من ${n(size)}.${earlier ? ` سبق إرساله إلى ${n(earlier)}.` : ""}${skipped ? ` لم يُرسل إلى ${n(skipped)} بسبب الحدود أو التفضيلات أو خطأ.` : ""}`;
      if (sent || earlier) toast.success(summary);
      else toast.error(summary);
      await load(days);
    }),
  };

  if (!data) {
    return failed && !busy ? (
      <div className="card p-6 text-center">
        <p className="font-bold">تعذّر تحميل حالة واتساب.</p>
        <p className="mt-1 text-sm text-slate-500">تأكّد من نشر دوال واتساب على الخادم، ثم أعد المحاولة.</p>
        <button type="button" className="btn-primary mt-4" onClick={actions.refresh}>إعادة المحاولة</button>
      </div>
    ) : (
      <div className="space-y-4" aria-busy="true"><div className="skeleton h-12 w-48" /><div className="skeleton h-64" /><div className="skeleton h-48" /></div>
    );
  }
  return <WhatsappDashboard data={data} busy={busy} actions={actions} />;
}

export default function WhatsappAdminPage() {
  return (
    <AdminPermissionGate permission="settings.edit" label="إدارة واتساب">
      <div dir="rtl" className={tajawal.className}><WhatsappAdmin /></div>
    </AdminPermissionGate>
  );
}
