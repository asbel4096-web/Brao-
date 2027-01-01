"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Package, Send } from "lucide-react";
import { LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { PickImages, Picture, Thumb, useFormState } from "@/components/parts-stores/my/shared";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useRead } from "@/hooks/electronics/use-electronics";
import { createOrder, readDraft } from "@/lib/delivery/client";
import { CATEGORIES, CATEGORY_HINTS, LIMITS, PAYMENTS, emptyForm, errorText, formErrors, orderPath, type Draft, type Form, type FormPlace } from "@/lib/delivery/core";
import { CITIES } from "@/lib/electronics/core";
import { CallError, errorMessage } from "@/lib/electronics/client";
import { Choices, Problem, TextField, Tick } from "./fields";
import { PlacePicker } from "./place-picker";
import { Card, Head } from "./ui";

/** A new order; `?listing=` or `?part=` fills it from what is being bought. */
export function NewOrder() {
  const { user } = useAuth();
  const q = useSearchParams();
  const part = q.get("part"), id = part ?? q.get("listing"), kind = part ? "partsItem" : "listing";
  const draft = useRead<Draft | null>(user && id ? `delivery draft ${kind} ${id} ${user.uid}` : null, () => readDraft(kind, id as string, user?.uid as string));
  if (!user) return <Loading />;
  if (id && draft.failed) return <Message icon={Package} text={LOAD_FAILED} action={<Retry onClick={draft.retry} />} />;
  if (id && draft.loading) return <Loading />;
  return (
    <>
      <Head title="طلب توصيل" />
      {id && !draft.value && <p role="alert" className="mb-4 rounded-2xl bg-action-50 p-4 text-sm font-bold text-action-700 dark:bg-action-700/25 dark:text-action-100">{errorText("listingId", "unavailable")}. يمكنك طلب توصيل عادي.</p>}
      <OrderForm key={id ?? ""} uid={user.uid} draft={id ? draft.value : null} />
    </>
  );
}

function OrderForm({ uid, draft }: { uid: string; draft: Draft | null }) {
  const router = useRouter(), toast = useToast();
  // One number for this form: sending it again never makes a second order.
  const [f, setForm] = useState<Form>(() => emptyForm(crypto.randomUUID(), draft, CITIES));
  const s = useFormState();
  const problems = formErrors(f);
  const code = (field: string) => s.codeOf(problems, field);
  const set = <K extends keyof Form>(field: K, v: Form[K]) => (s.touched(field), setForm((x) => ({ ...x, [field]: v })));
  const text = (field: "description" | "pickupName" | "pickupPhone" | "recipientName" | "recipientPhone" | "priceLYD") => ({ field, value: f[field], code: code(field), onChange: (v: string) => set(field, v) });

  const send = async () => {
    s.tried();
    if (Object.keys(problems).length) {
      toast.warning("أكمل الحقول المطلوبة");
      return setTimeout(() => document.querySelector("[data-order-form] [role=alert]")?.scrollIntoView({ block: "center", behavior: "smooth" }));
    }
    s.setBusy(true);
    try {
      await createOrder(uid, f, s.files, s.uploaded);
      s.setDirty(false);
      router.replace(orderPath(f.id));
    } catch (e) {
      if (e instanceof CallError) s.setRefused(e.fields);
      toast.error(errorMessage(e));
      s.setBusy(false);
    }
  };
  const place = (field: "pickup" | "dropoff", title: string, who: string, name: "pickupName" | "recipientName", phone: "pickupPhone" | "recipientPhone") => (
    <Card title={title}>
      <Place field={field} title={title} value={f[field]} near={field === "dropoff" ? f.pickup.point : f.dropoff.point} code={code(field)} onChange={(v) => set(field, v)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={who} max={LIMITS.name} {...text(name)} />
        <TextField label="هاتفه" hint="0912345678" mode="tel" max={20} {...text(phone)} />
      </div>
    </Card>
  );
  return (
    <form data-order-form className="space-y-4" onSubmit={(e) => (e.preventDefault(), void send())}>
      {f.draft && (
        <Card title="توصيل من إعلان">
          <p className="break-words font-bold text-slate-800 dark:text-slate-100"><bdi>{f.draft.title}</bdi></p>
          <Problem field="listingId" code={code("listingId")} />
          <Tick on={f.sellerAgreed} onChange={(on) => set("sellerAgreed", on)} label="اتفقت مع البائع على الشراء وعلى تسليم الغرض للسائق" />
          <Problem field="sellerAgreed" code={code("sellerAgreed")} />
        </Card>
      )}
      <Card title="ماذا ننقل؟">
        <Choices field="category" label="النوع" all={CATEGORIES} value={f.category} code={code("category")} onPick={(c) => set("category", c)} />
        {f.category && <p className="text-xs text-slate-600 dark:text-slate-300">{CATEGORY_HINTS[f.category]}</p>}
        <TextField label="وصف الغرض" hint="ما هو، وحجمه، وهل هو قابل للكسر" help="يراه السائقون. لا تكتب فيه رقم هاتف أو عنواناً." lines={3} max={LIMITS.description} {...text("description")} />
        <div>
          <div className="flex flex-wrap gap-3">
            {f.images.map((at, i) => (
              <Thumb key={at} label={`إزالة الصورة ${i + 1}`} onRemove={() => set("images", f.images.filter((x) => x !== at))}><Picture at={at} files={s.files} alt={`صورة الغرض ${i + 1}`} /></Thumb>
            ))}
          </div>
          {f.images.length < LIMITS.images && (
            <div className="mt-3"><PickImages multiple label={`أضف صوراً (حتى ${LIMITS.images})`} onPick={(l) => {
              const more = s.take(l, LIMITS.images - f.images.length);
              if (more.length) set("images", [...f.images, ...more]);
            }} /></div>
          )}
          <Problem field="images" code={code("images")} />
        </div>
      </Card>
      {place("pickup", "مكان الاستلام", "من يسلّم الغرض للسائق؟", "pickupName", "pickupPhone")}
      {place("dropoff", "مكان التسليم", "من يستلم الغرض؟", "recipientName", "recipientPhone")}
      <Card title="أجرة التوصيل">
        <TextField label="كم تدفع للسائق؟ (د.ل)" help="أجرة التوصيل فقط، لا ثمن البضاعة." mode="decimal" max={10} {...text("priceLYD")} />
        <Tick on={f.acceptsOffers} onChange={(on) => set("acceptsOffers", on)} label="أقبل عروضاً بسعر آخر" note="يقترح السائقون أسعارهم وتختار منها" />
        <Choices field="paymentMethod" label="كيف تدفع للسائق؟" all={PAYMENTS} value={f.paymentMethod} code={code("paymentMethod")} onPick={(p) => set("paymentMethod", p)} />
        <p className="text-xs text-slate-600 dark:text-slate-300">الدفع بينك وبين السائق مباشرة. لا تدفع داخل التطبيق.</p>
      </Card>
      <Card title="خيارات">
        <Tick on={f.inspectOnDelivery} onChange={(on) => set("inspectOnDelivery", on)} label="المعاينة عند التسليم" note="يفحص المستلم الغرض قبل إعطاء الرمز" />
        <Tick on={f.shareTracking} onChange={(on) => set("shareTracking", on)} label="رابط متابعة" note="رابط ترسله لمن ينتظر الغرض ليرى مكان السائق" />
      </Card>
      <button type="submit" disabled={s.busy} className="btn-action min-h-12 w-full !bg-action-700 hover:!bg-action-600">
        {s.busy ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} aria-hidden="true" />} {s.busy ? "جارٍ الإرسال…" : "أرسل الطلب إلى السائقين"}
      </button>
    </form>
  );
}

function Place({ field, title, value, near, code, onChange }: {
  field: "pickup" | "dropoff"; title: string; value: FormPlace; near: FormPlace["point"]; code?: string; onChange: (v: FormPlace) => void;
}) {
  return (
    <div className="space-y-4">
      <PlacePicker label={title} point={value.point} near={near} problem={!!code && !value.point} onPick={(point) => onChange({ ...value, point })} />
      <label className="block">
        <span className="label">المدينة</span>
        <select className="input" value={value.city} aria-invalid={code === "city"} onChange={(e) => onChange({ ...value, city: e.target.value })}>
          <option value="">اختر المدينة</option>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="label">العنوان</span>
        <input className="input" maxLength={LIMITS.address} placeholder="الحي والشارع وأقرب نقطة دالة" value={value.address} aria-invalid={code === "address"} onChange={(e) => onChange({ ...value, address: e.target.value })} />
      </label>
      <Problem field={field} code={code} />
    </div>
  );
}
