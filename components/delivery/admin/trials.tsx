"use client";

import { useState } from "react";
import { CircleCheck, Truck, X } from "lucide-react";
import { LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { useToast } from "@/contexts/ToastContext";
import { useRead } from "@/hooks/electronics/use-electronics";
import { readTrials, setTrial } from "@/lib/delivery/staff-client";
import { errorMessage, readAccount } from "@/lib/electronics/client";

/** Accounts that use the section before it opens. */
export function Trials() {
  const toast = useToast();
  const read = useRead("staff delivery trials", readTrials);
  const [uid, setUid] = useState("");
  const [busy, setBusy] = useState(false);
  const change = async (id: string, on: boolean) => {
    setBusy(true);
    try {
      await setTrial(id, on);
      toast.success(on ? "أُضيف الحساب إلى التجربة" : "أُزيل الحساب من التجربة");
      if (on) setUid("");
      read.retry();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <div className="max-w-xl space-y-4">
      <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">تطلب هذه الحسابات توصيلاً وتسجّل سائقين والقسم مغلق. انسخ UID الحساب من شاشة المستخدمين.</p>
      <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), void change(uid.trim(), true))}>
        <label className="block"><span className="label">معرّف الحساب UID</span><input className="input" dir="ltr" maxLength={128} value={uid} onChange={(e) => setUid(e.target.value)} /></label>
        <button type="submit" disabled={busy || !uid.trim()} className="btn-primary">أضف الحساب</button>
      </form>
      {read.failed ? <Message icon={Truck} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} /> : read.loading ? <Loading />
        : !read.value?.length ? <Message icon={CircleCheck} text="لا توجد حسابات تجربة" /> : (
          <ul className="card divide-y divide-slate-100 px-4 dark:divide-slate-800">
            {read.value.map((id) => <Trial key={id} uid={id} busy={busy} onRemove={() => void change(id, false)} />)}
          </ul>
        )}
    </div>
  );
}
function Trial({ uid, busy, onRemove }: { uid: string; busy: boolean; onRemove: () => void }) {
  const name = useRead(`account ${uid}`, () => readAccount(uid)).value?.name;
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">{name && <bdi className="block break-words font-black">{name}</bdi>}<bdi dir="ltr" className="block break-all text-xs text-slate-600 dark:text-slate-300">{uid}</bdi></span>
      <button type="button" disabled={busy} onClick={onRemove} aria-label={`إزالة ${name || uid}`} className="grid h-11 w-11 shrink-0 place-items-center text-slate-500"><X size={18} /></button>
    </li>
  );
}
