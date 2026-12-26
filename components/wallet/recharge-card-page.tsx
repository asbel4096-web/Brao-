"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, CircleAlert, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useWalletVisible } from "@/hooks/use-wallet-enabled";
import { useRechargeStatus } from "@/hooks/wallet/use-recharge-status";
import {
  createRechargeFlow,
  normalizePin,
  RECHARGE_CHECK_WALLET,
  RECHARGE_OFF,
  rechargePageView,
  type RechargeState,
} from "@/lib/wallet/recharge";
import { rechargeCardPreview, rechargeCardRedeem } from "@/lib/wallet/recharge-callables";
import { walletPrimaryButtonClass } from "./wallet-sheet-frame";

/**
 * «شحن المحفظة» by a printed card: PIN → amount → new balance. The rules are in lib/wallet/recharge.ts.
 * The PIN stays in this page's memory: never in the URL, storage, a log or an analytics event.
 */
export function RechargeCardPage() {
  const { user } = useAuth();
  const { enabled: walletEnabled } = useWalletVisible();
  const status = useRechargeStatus();
  /** The account whose form is on the page. */
  const [formUid, setFormUid] = useState<string | null>(null);
  const uid = user?.uid ?? null;
  const view = rechargePageView({ formShown: uid !== null && formUid === uid, signedIn: uid !== null, walletEnabled, status });
  useEffect(() => {
    if (view === "form") setFormUid(uid);
  }, [view, uid]);

  let content: ReactNode;
  if (view === "wallet-off") {
    content = <Notice title="نظام المحفظة غير مفعَّل حالياً" text="سيكون متاحاً قريباً" href="/" link="الصفحة الرئيسية" />;
  } else if (view === "loading") {
    content = (
      <div role="status" aria-label="جارٍ التحميل" className="flex h-48 items-center justify-center">
        <Loader2 size={28} className="animate-spin text-brand-500" />
      </div>
    );
  } else if (view === "off") {
    content = <Notice title={RECHARGE_OFF} text="احتفظ ببطاقتك وحاول لاحقاً." href="/wallet" link="المحفظة" />;
  } else {
    // One flow per account.
    content = <RechargeForm key={uid} />;
  }

  return (
    <section className="container pb-28 pt-3 sm:pt-5" dir="rtl">
      <div className="mx-auto max-w-md">
        <div className="mb-4 flex items-center gap-2">
          <Link
            href="/wallet"
            aria-label="رجوع إلى المحفظة"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowRight size={20} />
          </Link>
          <h1 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">شحن المحفظة</h1>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          {content}
        </div>
      </div>
    </section>
  );
}

function Notice({ title, text, href, link }: { title: string; text: string; href: string; link: string }) {
  return (
    <div className="py-6 text-center">
      <p className="text-base font-black text-slate-900 dark:text-white">{title}</p>
      <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-300">{text}</p>
      <Link href={href} className={`${walletPrimaryButtonClass} mt-5`}>
        {link}
      </Link>
    </div>
  );
}

const money = (n: number) => `${n.toLocaleString("en-US")} د.ل`;

const secondaryButtonClass =
  "inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl text-sm font-black transition";

function RechargeForm() {
  const { refreshProfile } = useAuth();
  const [flow] = useState(() =>
    createRechargeFlow({
      preview: rechargeCardPreview,
      redeem: rechargeCardRedeem,
      // The balance and history listen to Firestore; this covers a profile that did not load at first.
      onBalanceChanged: () => void refreshProfile(),
    }),
  );
  const s = useSyncExternalStore(flow.subscribe, flow.getState, flow.getState);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLParagraphElement>(null);

  // A new step replaces the button that had the focus.
  const shownStep = useRef(s.step);
  useEffect(() => {
    if (shownStep.current === s.step) return;
    shownStep.current = s.step;
    (s.step === "pin" ? input : heading).current?.focus();
  }, [s.step]);

  const onPinChange = (e: ChangeEvent<HTMLInputElement>) => {
    const field = e.currentTarget;
    const caret = flow.edit(field.value, field.selectionStart ?? field.value.length);
    // Written here, before React does it, so that the caret stays where the user is typing.
    field.value = flow.getState().pin;
    if (caret !== null) field.setSelectionRange(caret, caret);
  };

  return (
    <>
      {s.step === "pin" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void flow.submitPin();
          }}
        >
          <label htmlFor="recharge-pin" className="block text-sm font-black text-slate-700 dark:text-slate-200">
            أدخل رمز البطاقة (16 رقماً)
          </label>
          {/* No `name`: the browser neither remembers the PIN nor could put it in an address. */}
          <input
            ref={input}
            id="recharge-pin"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            dir="ltr"
            value={s.pin}
            onChange={onPinChange}
            readOnly={s.busy}
            placeholder="0000 0000 0000 0000"
            aria-invalid={s.pinInvalid}
            aria-describedby={s.error ? "recharge-error" : undefined}
            className="mt-2.5 h-16 w-full rounded-2xl border border-slate-300 bg-slate-50 px-1 text-center font-mono text-[18px] font-bold tabular-nums text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-slate-600 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-700 min-[360px]:text-[22px] sm:text-[26px]"
          />
          <ErrorNote state={s} />
          <PrimaryButton submit busy={s.busy} busyLabel="جارٍ التحقق..." disabled={normalizePin(s.pin) === null}>
            متابعة
          </PrimaryButton>
        </form>
      )}

      {s.step === "confirm" && (
        <div>
          <p ref={heading} tabIndex={-1} className="text-center outline-none">
            <span className="block text-sm font-bold text-slate-600 dark:text-slate-300">قيمة البطاقة</span>{" "}
            <span className="mt-1.5 block text-4xl font-black tabular-nums text-slate-900 dark:text-white">{money(s.amount)}</span>
          </p>
          <ErrorNote state={s} />
          <PrimaryButton busy={s.busy} busyLabel="جارٍ الشحن..." onClick={() => void flow.confirm()}>
            {s.unconfirmed ? "إعادة المحاولة" : "تأكيد الشحن"}
          </PrimaryButton>
          <button
            type="button"
            onClick={flow.backToPin}
            disabled={s.busy}
            className={`${secondaryButtonClass} mt-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800`}
          >
            إلغاء
          </button>
        </div>
      )}

      {/* Always in the page, so that screen readers announce what appears in it. */}
      <div aria-live="polite">
        {s.step === "done" && (
          <div className="text-center">
            <div className="mx-auto grid h-[76px] w-[76px] place-items-center rounded-full bg-emerald-100 dark:bg-emerald-500/15">
              <Check size={40} aria-hidden className="text-emerald-600 dark:text-emerald-300" />
            </div>
            <p ref={heading} tabIndex={-1} className="mt-3.5 text-xl font-black text-slate-900 outline-none dark:text-white">
              تمت إضافة {money(s.amount)}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-950">
              <span className="text-sm font-bold text-slate-600 dark:text-slate-300">الرصيد الجديد</span>
              <span className="text-xl font-black tabular-nums text-slate-900 dark:text-white">{money(s.balance)}</span>
            </div>
            <Link
              href="/wallet/transactions"
              className={`${secondaryButtonClass} mt-4 bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-200 dark:hover:bg-brand-500/25`}
            >
              السجل
            </Link>
          </div>
        )}
      </div>
    </>
  );
}

/** Busy keeps the button focusable; the flow itself ignores a second click. */
function PrimaryButton({
  children,
  busy,
  busyLabel,
  disabled,
  submit,
  onClick,
}: {
  children: ReactNode;
  busy: boolean;
  busyLabel: string;
  disabled?: boolean;
  submit?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type={submit ? "submit" : "button"}
      onClick={onClick}
      disabled={disabled}
      aria-disabled={busy || undefined}
      className={`${walletPrimaryButtonClass} mt-5 min-h-[52px] ${busy ? "opacity-70" : ""}`}
    >
      {busy ? (
        <>
          <Loader2 size={16} className="animate-spin" /> {busyLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

function ErrorNote({ state: { error, unconfirmed } }: { state: RechargeState }) {
  if (!error) return null;
  const tone = unconfirmed
    ? "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200"
    : "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-200";
  return (
    <div id="recharge-error" role="alert" className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-[13px] font-bold leading-6 ${tone}`}>
      <CircleAlert size={18} aria-hidden className="mt-[3px] shrink-0" />
      <div className="min-w-0 space-y-1">
        {error.text && <p>{error.text}</p>}
        {/* No link to the history: leaving the page would lose the PIN and the key of this charge. */}
        {error.checkWallet && <p>{RECHARGE_CHECK_WALLET}</p>}
      </div>
    </div>
  );
}
