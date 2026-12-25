"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { Switch } from "@/components/admin/modules/whatsapp/switch";
import { useToast } from "@/contexts/ToastContext";
import { whatsappPreferences, type Preferences } from "@/lib/whatsapp/callables";

/** Both choices start off. Hidden when the account has no verified phone or the server part is not live yet. */
export function WhatsappConsent({ title }: { title: string }) {
  const toast = useToast();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    whatsappPreferences({}).then((p) => { if (alive) setPrefs(p); }, () => {});
    return () => { alive = false; };
  }, []);
  if (!prefs?.phone) return null;

  const save = async (next: { service: boolean; marketing: boolean }) => {
    setBusy(true);
    try {
      setPrefs(await whatsappPreferences(next));
      toast.success("حُفظ اختيارك.");
    } catch (e: any) {
      toast.error(e?.message || "تعذّر حفظ اختيارك.");
    } finally {
      setBusy(false);
    }
  };

  const rows = [
    { key: "service", title: "إشعارات حسابي", desc: "حالة إعلاناتي والرسائل الجديدة والمحفظة" },
    { key: "marketing", title: "العروض", desc: "عرضان كل أسبوع على الأكثر" },
  ] as const;
  return (
    <div>
      <h2 className="mb-2 px-2 text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">{title}</h2>
      <div className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"><MessageCircle size={18} /></span>
          <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
            أوافق على استقبال ما أختاره هنا من براتشو كار عبر واتساب على الرقم المنتهي بـ <span dir="ltr">{prefs.phone.replace(/\D/g, "")}</span>. يمكنني الإيقاف في أي وقت من هنا أو بكتابة «إيقاف» في واتساب.
          </p>
        </div>
        {rows.map((r) => (
          <div key={r.key} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="text-sm font-black text-slate-900 dark:text-white">{r.title}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{r.desc}</div>
            </div>
            <Switch label={r.title} on={prefs[r.key]} disabled={busy}
              onChange={(v) => save({ service: prefs.service, marketing: prefs.marketing, [r.key]: v })} />
          </div>
        ))}
      </div>
    </div>
  );
}
