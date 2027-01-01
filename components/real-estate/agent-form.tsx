"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Loader2, Trash2 } from "lucide-react";
import { editPhoto } from "@/lib/media/edit-photo";
import { useConfirm } from "@/components/confirm-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAdvertiser, useMyBusiness } from "@/hooks/real-estate/use-real-estate";
import { libyaCities } from "@/lib/categories";
import { errorMessage, PropertyCallError, saveAgentCard } from "@/lib/real-estate/client";
import { ADVERTISER_TYPES, AGENT_LIMITS, agentPath, businessBlocks, validateAgent, type PropertyAgent } from "@/lib/real-estate/core";
import { cleanPhone, errorText } from "@/lib/real-estate/form";
import { BusinessNotice } from "./business";
import { Avatar } from "./contact";
import { Chip, Loading, Message, Retry, SectionHead } from "./ui";

export function AgentCardPage() {
  const { user } = useAuth();
  const { card, loading, failed } = useAdvertiser(user?.uid ?? "");
  return (
    <>
      <SectionHead title="بطاقة المعلن" />
      {/* Never the empty form after a failed read: saving it would replace the card. */}
      {failed ? <Message icon={Building2} text="تعذّر تحميل بطاقتك. تحقّق من اتصالك." action={<Retry onClick={() => window.location.reload()} />} />
        : loading || !user ? <Loading /> : <AgentForm uid={user.uid} card={card} />}
    </>
  );
}

const FIELDS = ["type", "name", "city", "bio", "phone"] as const;

function AgentForm({ uid, card }: { uid: string; card: PropertyAgent | null }) {
  const { profile } = useAuth();
  const proof = useMyBusiness();
  const router = useRouter(), toast = useToast(), confirm = useConfirm();
  // From the card as it was opened; what is typed is not replaced while it is being edited.
  const [d, setD] = useState<Record<string, string>>(() => Object.fromEntries(FIELDS.map((k) => [k, card?.[k] ?? ""])));
  const [logo, setLogo] = useState<string | null>(card?.logo ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!file) return setPreview("");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const data = { ...Object.fromEntries(FIELDS.filter((k) => d[k].trim()).map((k) => [k, d[k].trim()])), ...(logo && !file && { logo }) };
  const problems = validateAgent(data);
  const set = (k: string, v: string) => {
    setD({ ...d, [k]: v });
    setRefused(({ [k]: _, ...rest }) => rest);
  };
  const problem = (k: string) => {
    const code = refused[k] ?? (tried ? problems[k] : undefined);
    return code && <p role="alert" className="mt-1.5 text-xs font-bold text-rose-600">{code === "too_short" ? "النص قصير جداً" : errorText(k, code)}</p>;
  };
  const run = async (what: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await what();
      toast.success(done);
      router.push(agentPath(uid));
    } catch (e) {
      if (e instanceof PropertyCallError) setRefused(e.fields);
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };
  const save = () => {
    setTried(true);
    if (Object.keys(problems).length) return toast.warning("أكمل البيانات المطلوبة");
    // The card is public at once, so it needs accepted documents. The server checks this again.
    if (!proof.loading && !proof.failed && businessBlocks(d.type, proof.value?.status, true))
      return toast.warning("تُحفظ بطاقة المكتب أو الشركة بعد قبول مستندات النشاط التجاري");
    void run(() => saveAgentCard(uid, data, file), "حُفظت بطاقتك");
  };
  const remove = async () => {
    const ok = await confirm({
      title: "حذف البطاقة؟", tone: "danger", confirmLabel: "حذف",
      message: "يُحذف الاسم والشعار والنبذة والرقم من صفحتك. إعلاناتك تبقى كما هي.",
    });
    if (ok) await run(() => saveAgentCard(uid, null), "حُذفت بطاقتك");
  };
  const picture = preview || logo || "";

  return (
    <form onSubmit={(e) => (e.preventDefault(), save())} className="mx-auto max-w-2xl">
      <fieldset disabled={busy} className="space-y-5">
        <legend className="mb-4 text-sm text-slate-600 dark:text-slate-300">تظهر هذه البيانات لكل من يفتح عقاراتك أو صفحتك.</legend>
        {card?.staffHidden && (
          <p className="rounded-2xl bg-amber-50 p-3 text-sm font-bold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
            أخفت الإدارة هذه البطاقة عن الزوار{card.hiddenReason && `: ${card.hiddenReason}`}
          </p>
        )}
        <div className="flex items-center gap-4">
          <Avatar name={d.name || "معلن"} src={picture} className="h-20 w-20 text-2xl" />
          <label className="btn-secondary cursor-pointer focus-within:ring-4 focus-within:ring-brand-100">
            {picture ? "تغيير الصورة" : "أضف شعاراً أو صورة"}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && f.type.startsWith("image/")) void editPhoto(f, "avatar").then((done) => done && setFile(done));
              e.target.value = "";
            }} />
          </label>
          {picture && <button type="button" className="btn-ghost" onClick={() => (setFile(null), setLogo(null))}>إزالة</button>}
        </div>
        {problem("logo")}
        <div>
          <p className="label">من المعلن؟</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(ADVERTISER_TYPES).map(([id, label]) => <Chip key={id} selected={d.type === id} onClick={() => set("type", id)}>{label}</Chip>)}
          </div>
          {problem("type")}
        </div>
        <BusinessNotice type={d.type} proof={proof} />
        <label className="block">
          <span className="label">الاسم الظاهر</span>
          <input className="input" maxLength={AGENT_LIMITS.nameMax} placeholder="اسمك أو اسم المكتب أو الشركة" value={d.name} onChange={(e) => set("name", e.target.value)} />
          {problem("name")}
        </label>
        <label className="block">
          <span className="label">المدينة</span>
          <select className="input" value={d.city} onChange={(e) => set("city", e.target.value)}>
            <option value="">اختر المدينة</option>
            {d.city && !libyaCities.includes(d.city) && <option>{d.city}</option>}
            {libyaCities.map((c) => <option key={c}>{c}</option>)}
          </select>
          {problem("city")}
        </label>
        <label className="block">
          <span className="label">نبذة (اختياري)</span>
          <textarea className="input" rows={4} maxLength={AGENT_LIMITS.bioMax} placeholder="ماذا تقدّم، وفي أي مناطق تعمل" value={d.bio} onChange={(e) => set("bio", e.target.value)} />
          {problem("bio")}
        </label>
        <div>
          <label className="block">
            <span className="label">رقم للتواصل (اختياري)</span>
            <input className="input" type="tel" dir="ltr" maxLength={16} placeholder="يظهر لكل من يفتح صفحتك" value={d.phone} onChange={(e) => set("phone", cleanPhone(e.target.value))} />
            {problem("phone")}
          </label>
          {profile?.phone && d.phone !== cleanPhone(profile.phone) && (
            <button type="button" className="btn-ghost mt-1" onClick={() => set("phone", cleanPhone(profile.phone))}>استخدم رقم حسابي</button>
          )}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-5 dark:border-slate-800">
          <button type="submit" className="btn-primary flex-1">{busy ? <Loader2 size={18} className="animate-spin" /> : "حفظ البطاقة"}</button>
          <Link href={agentPath(uid)} className="btn-secondary">إلغاء</Link>
          {card && <button type="button" className="btn-ghost text-rose-600" onClick={remove}><Trash2 size={16} /> حذف البطاقة</button>}
        </div>
      </fieldset>
    </form>
  );
}
