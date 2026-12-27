"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { useToast } from "@/contexts/ToastContext";
import { rechargeStatus, type RechargeStatus } from "@/lib/wallet/recharge";
import { switchButtons } from "@/lib/wallet/recharge-admin";
import { rechargeCardsSetEnabled, rechargeCardsStatus } from "@/lib/wallet/recharge-callables";
import { cardClass, ConfirmDialog, dangerButton, plainButton, primaryButton, useAction, type Report } from "./ui";

/**
 * Whether customers can recharge by card now. All money staff see it; only a super_admin changes it.
 * The server answers "off" also while the wallet itself is off, and does not say which: then both
 * buttons are offered, because the switch may be on or off.
 */
export function RechargeSwitchCard({ report }: { report: Report }) {
  const toast = useToast();
  const { isSuperAdmin } = useAdminRole();
  const { flags, loaded } = useAllFeatureFlags();
  const walletOff = loaded && flags.get("wallet")?.enabled !== true;
  const [status, setStatus] = useState<RechargeStatus | null>(null);
  const [asking, setAsking] = useState<boolean | null>(null);
  const { busy, run } = useAction(report);

  const turn = useRef(0);
  const load = useCallback(() => {
    const mine = ++turn.current;
    setStatus(null);
    void rechargeStatus(() => rechargeCardsStatus({})).then((s) => {
      if (mine === turn.current) setStatus(s);
    });
  }, []);
  useEffect(() => load(), [load, walletOff]);

  const change = (enabled: boolean) =>
    run(async () => {
      try {
        await rechargeCardsSetEnabled({ enabled });
      } finally {
        load();
      }
      setAsking(null);
      toast.success(enabled ? "تم تشغيل الشحن بالبطاقات" : "تم إيقاف الشحن بالبطاقات");
    });

  const text =
    status === null ? "جارٍ التحقق..."
    : status === "unknown" ? "تعذّر التحقق من حالة الشحن"
    : status === "on" ? "الشحن بالبطاقات يعمل"
    : walletOff ? "المحفظة متوقفة، فالشحن بالبطاقات متوقف معها"
    : "الشحن بالبطاقات متوقف";
  const buttons = switchButtons(status, { isSuperAdmin, walletOff });
  const dot = status === "on" ? "bg-emerald-500" : status === "off" ? "bg-rose-500" : "bg-slate-400";

  return (
    <section aria-label="تشغيل الشحن بالبطاقات" className={`${cardClass} flex flex-wrap items-center gap-3 p-3.5`}>
      <div role="status" className="min-w-0 flex-1 basis-48">
        <p className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
          <span aria-hidden className={`h-3 w-3 shrink-0 rounded-full ${dot}`} />
          {text}
        </p>
        {status === "off" && walletOff && (
          <p className="mt-1 text-[13px] leading-6 text-slate-600 dark:text-slate-300">
            لا تظهر هنا حالة مفتاح البطاقات نفسه ما دامت المحفظة متوقفة.
          </p>
        )}
      </div>
      <div className="flex gap-2">
        {status === "unknown" && (
          <button type="button" onClick={load} className={plainButton}>إعادة المحاولة</button>
        )}
        {buttons.on && (
          <button type="button" onClick={() => setAsking(true)} className={primaryButton}>تشغيل</button>
        )}
        {buttons.off && (
          <button type="button" onClick={() => setAsking(false)} className={dangerButton}>إيقاف</button>
        )}
      </div>
      {asking !== null && (
        <ConfirmDialog
          title={asking ? "تشغيل الشحن بالبطاقات؟" : "إيقاف الشحن بالبطاقات؟"}
          confirmLabel={asking ? "تشغيل" : "إيقاف"}
          busyLabel="جارٍ الحفظ..."
          danger={!asking}
          busy={busy}
          onConfirm={() => void change(asking)}
          onClose={() => setAsking(null)}
        >
          <p className="text-sm leading-7 text-slate-700 dark:text-slate-200">
            {asking
              ? "سيظهر «شحن ببطاقة» لكل العملاء، ويمكنهم شحن محافظهم بالبطاقات المفعّلة."
              : "سيختفي «شحن ببطاقة» عن كل العملاء، ولن تُقبل أي بطاقة حتى تعيد التشغيل. الأرصدة والبطاقات لا تتغير."}
          </p>
          {asking && walletOff && (
            <p className="text-sm font-bold leading-7 text-amber-800 dark:text-amber-300">
              المحفظة نفسها متوقفة الآن، فلن يظهر الشحن حتى تُشغَّل.
            </p>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}
