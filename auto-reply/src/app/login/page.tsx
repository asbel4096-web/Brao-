"use client";
import { FirebaseError } from "firebase/app";
import { createUserWithEmailAndPassword, GoogleAuthProvider, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, type User } from "firebase/auth";
import Link from "next/link";
import { useState } from "react";
import { Button, Field, Notice, ToastProvider, useErrorText } from "@/components/ui";
import { Mark } from "@/components/shell";
import { auth } from "@/lib/firebase/client";
import { useI18n } from "@/lib/i18n/client";
import { ApiError, api } from "@/lib/ui/api";

type View = "in" | "up" | "reset";
export default function LoginPage() { return <ToastProvider><Login /></ToastProvider>; }

function Login() {
  const { t, lang, setLang } = useI18n(), errText = useErrorText();
  const [view, setView] = useState<View>("in"), [email, setEmail] = useState(""), [pass, setPass] = useState(""), [busy, setBusy] = useState(""), [bad, setBad] = useState(""), [good, setGood] = useState("");
  const say = (e: unknown) => {
    if (e instanceof ApiError) return errText(e);
    const code = e instanceof FirebaseError ? e.code : "";
    if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(code)) return t("البريد أو كلمة السر غير صحيحة.", "The email or password is not correct.");
    if (code === "auth/email-already-in-use") return t("هذا البريد لديه حساب. اختر تسجيل الدخول.", "This email already has an account. Choose sign in.");
    if (code === "auth/weak-password") return t("اختر كلمة سر من 8 أحرف على الأقل.", "Choose a password of at least 8 characters.");
    if (code === "auth/too-many-requests") return t("محاولات كثيرة. انتظر قليلاً ثم حاول.", "Too many attempts. Wait a little, then try again.");
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "";
    if (code === "auth/popup-blocked") return t("المتصفح منع نافذة جوجل. اسمح بالنوافذ ثم حاول.", "The browser blocked Google's window. Allow pop-ups, then try again.");
    if (code === "auth/multi-factor-auth-required") return t("حسابك يستخدم التحقق بخطوتين، وهو غير مدعوم هنا بعد.", "Your account uses two-step verification, which is not supported here yet.");
    if (code === "auth/operation-not-allowed") return t("هذه الطريقة غير مفعّلة بعد. استخدم البريد وكلمة السر.", "This method is not turned on yet. Use your email and a password.");
    if (code === "auth/network-request-failed") return t("تعذر الاتصال. تأكد من الانترنت ثم حاول.", "Could not connect. Check your internet, then try again.");
    return view === "up" ? t("لم يكتمل إنشاء الحساب. حاول مرة أخرى.", "Your account was not created. Try again.") : t("لم يكتمل تسجيل الدخول. حاول مرة أخرى.", "Signing in did not complete. Try again.");
  };
  const enter = async (u: User) => { await api("/api/auth/session", { method: "POST", body: { idToken: await u.getIdToken(true) } }); location.assign("/dashboard"); };
  const run = async (id: string, f: () => Promise<void>) => { setBusy(id); setBad(""); setGood(""); try { await f(); } catch (e) { setBad(say(e)); } finally { setBusy(""); } };
  const go = (v: View) => { setView(v); setBad(""); setGood(""); };
  const submit = () => run("form", async () => {
    if (view === "in") return enter((await signInWithEmailAndPassword(auth, email, pass)).user);
    if (view === "up") { const { user } = await createUserWithEmailAndPassword(auth, email, pass); await sendEmailVerification(user); go("in"); return setGood(t("أنشأنا الحساب. افتح رسالة التأكيد في بريدك، ثم سجل الدخول.", "Your account is ready. Open the confirmation message in your inbox, then sign in.")); }
    // The same answer whether or not the address has an account.
    await sendPasswordResetEmail(auth, email).catch((e) => { if (!(e instanceof FirebaseError && e.code === "auth/user-not-found")) throw e; });
    setGood(t("إذا كان لهذا البريد حساب فستصله رسالة لتغيير كلمة السر.", "If this email has an account, a message to change the password is on its way."));
  });
  const title = { in: t("تسجيل الدخول", "Sign in"), up: t("إنشاء حساب", "Create an account"), reset: t("تغيير كلمة السر", "Reset your password") }[view];
  const link = "rounded font-medium text-royal-700 underline-offset-4 hover:underline";
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="on-blue flex flex-col justify-between bg-royal-600 p-6 text-white lg:p-12">
        <Link href="/" className="flex items-center gap-3 font-semibold"><Mark />{t("براتشو للرد التلقائي", "Bratsho Auto Reply")}</Link>
        <div className="mt-6 hidden max-w-md lg:block"><p dir="auto" className="w-fit rounded-xl bg-white px-5 py-3 text-xl text-black">{t("مازالت موجودة؟ وكم آخر سعر؟", "Is it still available? What is the last price?")}</p><div className="thread-reply mt-3"><p dir="auto" className="w-fit rounded-xl bg-black px-5 py-3 text-xl">{t("أهلاً بك، ما زالت متوفرة، والسعر مذكور في الإعلان.", "Hello, it is still available, and the price is in the listing.")}</p></div></div>
        <span />
      </div>
      <div className="mx-auto w-full max-w-md px-5 py-10 lg:self-center">
        <h1 className="mb-6">{title}</h1>
        {bad && <Notice tone="bad">{bad}</Notice>}{good && <Notice tone="ok">{good}</Notice>}
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Field label={t("البريد الإلكتروني", "Email")}>{(p) => <input {...p} type="email" required dir="ltr" autoComplete="email" className="control" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          {view !== "reset" && <Field label={t("كلمة السر", "Password")} hint={view === "up" ? t("8 أحرف على الأقل.", "At least 8 characters.") : undefined}>{(p) => <input {...p} type="password" required minLength={view === "up" ? 8 : undefined} dir="ltr" autoComplete={view === "up" ? "new-password" : "current-password"} className="control" value={pass} onChange={(e) => setPass(e.target.value)} />}</Field>}
          <Button type="submit" kind="primary" className="w-full" busy={busy === "form"} disabled={!!busy}>{view === "reset" ? t("أرسل رسالة التغيير", "Send reset message") : title}</Button>
        </form>
        {view !== "reset" && <Button className="mt-3 w-full" busy={busy === "google"} disabled={!!busy} onClick={() => run("google", async () => enter((await signInWithPopup(auth, new GoogleAuthProvider())).user))}><svg viewBox="0 0 24 24" className="size-5" aria-hidden><path fill="#4285f4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.200a5.300 5.300 0 0 1-2.300 3.500v2.900h3.700c2.200-2 3.400-5 3.400-8.600z" /><path fill="#34a853" d="M12 23.500c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3A11.500 11.500 0 0 0 12 23.500z" /><path fill="#fbbc05" d="M5.600 14.200a6.900 6.900 0 0 1 0-4.400v-3H1.800a11.500 11.500 0 0 0 0 10.400z" /><path fill="#ea4335" d="M12 5.100c1.700 0 3.200.6 4.400 1.700l3.300-3.300A11.500 11.500 0 0 0 1.800 6.800l3.800 3C6.500 7.100 9 5.100 12 5.100z" /></svg>{t("المتابعة بحساب جوجل", "Continue with Google")}</Button>}
        <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">{view !== "in" && <button type="button" className={link} onClick={() => go("in")}>{t("لدي حساب", "I have an account")}</button>}{view !== "up" && <button type="button" className={link} onClick={() => go("up")}>{t("إنشاء حساب", "Create an account")}</button>}{view !== "reset" && <button type="button" className={link} onClick={() => go("reset")}>{t("نسيت كلمة السر", "Forgot password")}</button>}<button type="button" className={`${link} ms-auto`} lang={lang === "ar" ? "en" : "ar"} onClick={() => setLang(lang === "ar" ? "en" : "ar")}>{lang === "ar" ? "English" : "العربية"}</button></p>
      </div>
    </main>
  );
}
