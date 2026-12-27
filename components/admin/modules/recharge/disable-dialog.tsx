"use client";

import { useState, type ReactNode } from "react";
import { reasonError } from "@/lib/wallet/admin-finance";
import { ConfirmDialog, inputClass, labelClass, Note, useAction, type Report } from "./ui";

/** Disables a batch or a card, for good, with a reason of 3 to 300 characters. */
export function DisableDialog({
  title,
  subtitle,
  text,
  onSubmit,
  onClose,
  report,
}: {
  title: string;
  subtitle: ReactNode;
  text: string;
  /** Rejects when it failed: the dialog then stays open with the reason. */
  onSubmit: (reason: string) => Promise<void>;
  onClose: () => void;
  report: Report;
}) {
  const [reason, setReason] = useState("");
  const { busy, run } = useAction(report);
  const problem = reasonError(reason);

  return (
    <ConfirmDialog
      title={title}
      subtitle={subtitle}
      confirmLabel="إيقاف نهائي"
      busyLabel="جارٍ الإيقاف..."
      danger
      ready={problem === null}
      busy={busy}
      onConfirm={() => void run(() => onSubmit(reason.trim()))}
      onClose={onClose}
    >
      <Note tone="rose">{text}</Note>
      <label className={labelClass}>
        سبب الإيقاف
        <textarea
          rows={3}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={busy}
          aria-describedby="disable-reason-hint"
          className={`${inputClass} mt-1.5 resize-none font-normal`}
        />
      </label>
      <p id="disable-reason-hint" className="flex justify-between gap-2 text-[12px] text-slate-600 dark:text-slate-300">
        <span>{problem ?? "لا تكتب رمز البطاقة السري هنا."}</span>
        <span className="tabular-nums" dir="ltr">{reason.trim().length}/300</span>
      </p>
    </ConfirmDialog>
  );
}
