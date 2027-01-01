"use client";

import { Suspense, ChangeEvent, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { updateProfile, signOut } from "firebase/auth";
import { Camera, Eye, EyeOff, Check, X, AtSign, Lock } from "lucide-react";
import { db, storage, auth } from "@/lib/firebase";
import { editPhoto } from "@/lib/media/edit-photo";
import { tracked } from "@/lib/media/report";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useFeatureFlag } from "@/hooks/features/use-feature-flag";
import { AuthLayout } from "@/components/auth/auth-layout";
import {
  LOGIN_EMAIL_DOMAIN,
  normalizeUsername,
  validateUsername,
  validatePassword,
  saveUsernamePassword,
} from "@/lib/auth-credentials";
import { safeRedirect } from "@/lib/safe-redirect";

type Step = "name" | "credentials" | "photo" | "contact" | "review";

const STEPS: Step[] = ["name", "credentials", "photo", "contact", "review"];

/**
 * وضع التعديل (?mode=edit) — زر "تعديل البيانات" في صفحة الملف الشخصي.
 * نفس شاشات المعالج لكن بدون خطوة اسم المستخدم/كلمة المرور: تلك تُدار
 * من الإعدادات (CredentialsManager) مع إعادة التحقق من الهوية.
 */
const EDIT_STEPS: Step[] = STEPS.filter((s) => s !== "credentials");

/**
 * هل أكمل المستخدم الـonboarding؟ (نفس منطق LoginClient): العلامة الصريحة
 * profileCompleted، و fallback للحسابات القديمة قبل إضافة الـflag: وجود name.
 */
function isOnboardingComplete(
  profile: { profileCompleted?: boolean; name?: string } | null | undefined
): boolean {
  return (
    profile?.profileCompleted === true ||
    (profile?.profileCompleted === undefined && Boolean(profile?.name?.trim()))
  );
}

/**
 * أول بريد صالح للعرض. البريد الداخلي لاسم المستخدم (@login.bratsho-car.app)
 * لا يُعرض للمستخدم ولا يُحفظ كبريد تواصل.
 */
function visibleEmail(...candidates: (string | null | undefined)[]): string {
  for (const c of candidates) {
    const e = (c || "").trim();
    if (e && !e.toLowerCase().endsWith(`@${LOGIN_EMAIL_DOMAIN}`)) return e;
  }
  return "";
}

/** يرفع الصورة الشخصية إلى users/{uid}/… ويُعيد رابط التنزيل. */
async function uploadProfilePhoto(uid: string, file: File): Promise<string> {
  const safeName = file.name.replace(/\s+/g, "-");
  const fileRef = ref(storage, `users/${uid}/${Date.now()}-${safeName}`);
  await tracked("avatar", "image", file, () => uploadBytes(fileRef, file, { contentType: file.type }));
  return getDownloadURL(fileRef);
}

/**
 * صفحة إكمال الحساب - تجربة onboarding متدرّجة.
 *
 * بعد التسجيل الأول، المستخدم يمرّ بـ 4 خطوات صغيرة:
 *  1. الاسم
 *  2. الصورة الشخصية (اختياري - يمكن تجاوزه)
 *  3. بيانات التواصل (إيميل + هاتف بديل)
 *  4. مراجعة قبل الحفظ
 *
 * مبدأ: شاشة واحدة = هدف واحد. CTA كبير + خطوة واضحة.
 */
export default function CompleteProfilePage() {
  return (
    <Suspense
      fallback={
        <AuthLayout title="جارٍ التحميل..." showLegalFooter={false}>
          <div className="space-y-3">
            <div className="skeleton h-12 w-full" />
            <div className="skeleton h-12 w-full" />
          </div>
        </AuthLayout>
      }
    >
      <CompleteProfilePageInner />
    </Suspense>
  );
}

function CompleteProfilePageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, profile, loading: authLoading, refreshProfile } = useAuth();
  const toast = useToast();
  const registrationOn = useFeatureFlag("registration");

  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<
    "idle" | "checking" | "available" | "taken" | "invalid"
  >("idle");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoURL, setPhotoURL] = useState("");
  const [saving, setSaving] = useState(false);
  // يُحدَّد مرة واحدة عند أول تحميل للملف: "edit" أو "onboarding".
  const [mode, setMode] = useState<"edit" | "onboarding" | null>(null);
  const editMode = mode === "edit";

  // W0: only same-site relative paths (shared guard in lib/safe-redirect.ts)
  const redirectTo = safeRedirect(params.get("redirect"), "/profile");
  const wantsEdit = params.get("mode") === "edit";

  /* ----------------------------------------------------------
   * تهيئة من profile (لو موجود) + redirect لو مكتمل
   * ---------------------------------------------------------- */
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?redirect=/profile/complete");
      return;
    }

    // وضع التعديل متاح فقط لحساب أكمل الـonboarding؛ غير المكتمل يمرّ
    // بالمعالج كاملاً (مع اسم المستخدم وكلمة المرور) كما هو.
    if (mode === null) {
      const next =
        wantsEdit && isOnboardingComplete(profile) ? "edit" : "onboarding";
      setMode(next);
      if (next === "edit") {
        // pre-fill مرة واحدة فقط: مستمع الملف الحي (ونبضة الحضور كل
        // دقيقتين) يجب ألا يمسح ما يكتبه المستخدم أثناء التعديل.
        setName(profile?.name || user.displayName || "");
        setEmail(visibleEmail(profile?.email, user.email));
        setPhone(profile?.phone || user.phoneNumber || "");
        setBio(profile?.bio || "");
        setPhotoURL(profile?.photoURL || user.photoURL || "");
        return;
      }
    }
    if (mode === "edit") return;

    // لو المستخدم أكمل الـonboarding سابقاً، لا تعرض الصفحة - وجّهه
    // مباشرة. fallback للحسابات القديمة (قبل إضافة الـflag): اعتبر
    // وجود name كافياً للاكتمال حتى لا نعطّل أحداً.
    if (isOnboardingComplete(profile)) {
      router.replace(redirectTo);
      return;
    }

    // pre-fill من profile
    setName(profile?.name || user.displayName || "");
    setEmail(profile?.email || user.email || "");
    setPhone(profile?.phone || user.phoneNumber || "");
    setBio(profile?.bio || "");
    setPhotoURL(profile?.photoURL || user.photoURL || "");
  }, [user, profile, authLoading, router, redirectTo, wantsEdit, mode]);

  /* ----------------------------------------------------------
   * Image preview
   * ---------------------------------------------------------- */
  const previewPhoto = photoFile ? URL.createObjectURL(photoFile) : photoURL;

  useEffect(() => {
    return () => {
      if (photoFile && previewPhoto) URL.revokeObjectURL(previewPhoto);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoFile]);

  // فحص توفّر اسم المستخدم (debounced) عبر قراءة usernames/{username}.
  useEffect(() => {
    const u = normalizeUsername(username);
    if (!u) {
      setUsernameStatus("idle");
      return;
    }
    if (!validateUsername(u).ok) {
      setUsernameStatus("invalid");
      return;
    }
    setUsernameStatus("checking");
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const snap = await getDoc(doc(db, "usernames", u));
        if (cancelled) return;
        const ownedByMe = snap.exists() && snap.data()?.uid === user?.uid;
        setUsernameStatus(snap.exists() && !ownedByMe ? "taken" : "available");
      } catch {
        if (!cancelled) setUsernameStatus("idle");
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [username, user?.uid]);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = ""; // يسمح باختيار الصورة نفسها مرة أخرى
    if (!picked) return;
    if (!picked.type.startsWith("image/") || picked.size > 25 * 1024 * 1024) {
      toast.error("اختر صورة أقل من 25 ميجابايت.");
      return;
    }
    const file = await editPhoto(picked, "avatar");
    if (!file) return;
    setPhotoFile(file);
  };

  /* ----------------------------------------------------------
   * التنقل بين الخطوات
   * ---------------------------------------------------------- */
  const steps = editMode ? EDIT_STEPS : STEPS;
  const stepIndex = Math.max(0, steps.indexOf(step));
  const isLast = stepIndex === steps.length - 1;
  const isFirst = stepIndex === 0;

  const goNext = () => {
    if (step === "name" && !name.trim()) {
      toast.warning("اكتب اسمك للمتابعة.");
      return;
    }
    if (step === "credentials") {
      const uVal = validateUsername(username);
      if (!uVal.ok) {
        toast.warning(uVal.error!);
        return;
      }
      if (usernameStatus === "taken") {
        toast.warning("اسم المستخدم محجوز. اختر اسماً آخر.");
        return;
      }
      const pVal = validatePassword(password);
      if (!pVal.ok) {
        toast.warning(pVal.error!);
        return;
      }
      if (password !== confirmPassword) {
        toast.warning("كلمتا المرور غير متطابقتين.");
        return;
      }
    }
    const next = steps[stepIndex + 1];
    if (next) setStep(next);
  };

  const goPrev = () => {
    const prev = steps[stepIndex - 1];
    if (prev) setStep(prev);
  };

  /* ----------------------------------------------------------
   * حفظ التعديلات (وضع التعديل لحساب مكتمل)
   * - وثيقة المستخدم الحالي فقط: users/{auth.uid} عبر updateDoc
   *   (لا يُنشئ وثيقة أبداً).
   * - كل الحقول ضمن قائمة الحقول التي تسمح القواعد للمالك بتعديلها.
   * - لا يلمس اسم المستخدم/كلمة المرور ولا علم إغلاق التسجيل.
   * ---------------------------------------------------------- */
  const saveProfileEdits = async () => {
    if (!user) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("الاسم مطلوب.");
      setStep("name");
      return;
    }

    setSaving(true);
    try {
      const finalPhotoURL = photoFile
        ? await uploadProfilePhoto(user.uid, photoFile)
        : photoURL;

      await updateDoc(doc(db, "users", user.uid), {
        name: trimmedName,
        email: visibleEmail(email),
        phone: phone.trim(),
        bio: bio.trim(),
        photoURL: finalPhotoURL,
        updatedAt: serverTimestamp(),
      });

      try {
        await updateProfile(user, {
          displayName: trimmedName,
          photoURL: finalPhotoURL || null,
        });
      } catch {
        /* non-fatal */
      }

      await refreshProfile();
      toast.success("تم حفظ التغييرات.");
      router.replace(redirectTo);
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error("[EditProfile] save failed:", err?.code, err?.message);
      toast.error(err?.message || "حدث خطأ أثناء الحفظ.");
    } finally {
      setSaving(false);
    }
  };

  /* ----------------------------------------------------------
   * الحفظ النهائي
   * ---------------------------------------------------------- */
  const handleSave = async () => {
    if (!user) return;
    if (editMode) {
      await saveProfileEdits();
      return;
    }
    // التسجيل الجديد مغلق من لوحة الأدمن → نمنع إكمال إنشاء الحساب.
    if (!registrationOn) {
      toast.error("التسجيل الجديد مغلق مؤقتاً. نعتذر، حاول لاحقاً.");
      try {
        await signOut(auth);
      } catch {
        /* تجاهل */
      }
      router.replace("/login");
      return;
    }
    if (!name.trim()) {
      toast.error("الاسم مطلوب.");
      setStep("name");
      return;
    }
    if (!validateUsername(username).ok || !validatePassword(password).ok) {
      toast.error("أكمل اسم المستخدم وكلمة المرور.");
      setStep("credentials");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("كلمتا المرور غير متطابقتين.");
      setStep("credentials");
      return;
    }

    setSaving(true);
    try {
      // 0) ضبط اسم المستخدم وكلمة المرور (server-side) قبل إكمال الحساب.
      //    لو فشلت، نوقف ولا نُعلّم الحساب مكتملاً.
      const credRes = await saveUsernamePassword(username, password);
      if (!credRes.ok) {
        toast.error(credRes.error || "تعذّر حفظ اسم المستخدم وكلمة المرور.");
        setStep("credentials");
        setSaving(false);
        return;
      }

      // رفع الصورة لو موجودة
      let finalPhotoURL = photoURL;
      if (photoFile) {
        finalPhotoURL = await uploadProfilePhoto(user.uid, photoFile);
      }

      const userRef = doc(db, "users", user.uid);

      // نفحص أولاً وجود الوثيقة عبر قراءة users/{uid}.
      // القاعدة المنشورة: allow read: if true; فلن تفشل بـpermission-denied
      // إلا إذا كان الـprojectId خاطئاً أو القواعد لم تُنشَر بعد.
      let existed = false;
      try {
        const snap = await getDoc(userRef);
        existed = snap.exists();
      } catch (err: any) {
        // eslint-disable-next-line no-console
        console.error(
          "[CompleteProfile] pre-check getDoc failed:",
          err?.code,
          err?.message
        );
        // نُكمل كأنها غير موجودة - الـcreate path سيُعطي خطأً واضحاً
        // إن كان فعلاً موجود (already exists / unauthorized).
      }

      // نبني الحمولة بدون undefined نهائياً. القواعد لا تتقبّل قيم
      // غير معروفة على create، وindex على undefined يُلقى تلقائياً
      // من Firestore SDK لكن نتحاشى ذلك صراحةً.
      const trimmedName = name.trim();
      const trimmedEmail = email.trim() || user.email || "";
      const trimmedPhone = phone.trim() || user.phoneNumber || "";
      const trimmedBio = bio.trim();
      const safePhoto = finalPhotoURL || user.photoURL || "";

      if (!existed) {
        // ----------------------------------------------------------
        // مسار الإنشاء: القاعدة allow create تتطلب:
        //   - isMe(userId)
        //   - request.resource.data.uid == request.auth.uid
        //   - isAdmin إما غير موجود، أو false، أو true عند bootstrap.
        // لذلك نُرسل uid + isAdmin صراحةً هنا (ليس في الـupdate).
        // ----------------------------------------------------------
        // W0: a new profile is never admin. Admins are granted from /admin/users (server side);
        // the old e-mail bootstrap ran in the browser and shipped the admin e-mails in the bundle.
        const shouldBootstrapAdmin = false;

        await setDoc(
          userRef,
          {
            uid: user.uid,
            name: trimmedName,
            username: normalizeUsername(username),
            usernameSet: true,
            email: trimmedEmail,
            phone: trimmedPhone,
            bio: trimmedBio,
            photoURL: safePhoto,
            isAdmin: shouldBootstrapAdmin,
            isOnline: true,
            lastSeenAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            lastLoginAt: serverTimestamp(),
            profileCompleted: true,
          },
          { merge: true }
        );
      } else {
        // ----------------------------------------------------------
        // مسار التحديث: لا نُرسل uid/isAdmin/createdAt — محميّة بـunchanged().
        // كل الحقول هنا مدرجة في hasOnly في القواعد.
        // ----------------------------------------------------------
        await setDoc(
          userRef,
          {
            name: trimmedName,
            username: normalizeUsername(username),
            usernameSet: true,
            email: trimmedEmail,
            phone: trimmedPhone,
            bio: trimmedBio,
            photoURL: safePhoto,
            profileCompleted: true,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      // تحديث displayName
      try {
        await updateProfile(user, {
          displayName: trimmedName,
          photoURL: safePhoto,
        });
      } catch {
        /* non-fatal */
      }

      await refreshProfile();
      toast.success("تم إكمال حسابك بنجاح!");
      router.replace(redirectTo);
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error(
        "[CompleteProfile] save failed:",
        err?.code,
        err?.message
      );
      toast.error(err?.message || "حدث خطأ أثناء الحفظ.");
    } finally {
      setSaving(false);
    }
  };

  /* ----------------------------------------------------------
   * Loading
   * ---------------------------------------------------------- */
  if (authLoading || !user || mode === null) {
    return (
      <AuthLayout title="جارٍ التحميل..." showLegalFooter={false}>
        <div className="space-y-3">
          <div className="skeleton h-12 w-full" />
          <div className="skeleton h-12 w-full" />
        </div>
      </AuthLayout>
    );
  }

  /* ============================================================
   * Render
   * ============================================================ */
  return (
    <AuthLayout
      title={getStepTitle(step)}
      description={getStepDescription(step, editMode)}
      onBack={isFirst ? () => router.push(redirectTo) : goPrev}
      backType={isFirst ? "close" : "back"}
    >
      <div className="space-y-5">
        <StepProgress current={stepIndex + 1} total={steps.length} />

        {step === "name" && <StepName name={name} onChange={setName} />}

        {step === "credentials" && (
          <StepCredentials
            username={username}
            setUsername={setUsername}
            password={password}
            setPassword={setPassword}
            confirmPassword={confirmPassword}
            setConfirmPassword={setConfirmPassword}
            showPassword={showPassword}
            setShowPassword={setShowPassword}
            usernameStatus={usernameStatus}
          />
        )}

        {step === "photo" && (
          <StepPhoto
            preview={previewPhoto}
            initial={name.charAt(0).toUpperCase() || "U"}
            onPick={handlePhotoChange}
            onRemove={() => {
              setPhotoFile(null);
              setPhotoURL("");
            }}
          />
        )}

        {step === "contact" && (
          <StepContact
            email={email}
            setEmail={setEmail}
            phone={phone}
            setPhone={setPhone}
            bio={bio}
            setBio={setBio}
          />
        )}

        {step === "review" && (
          <StepReview
            name={name}
            email={email}
            phone={phone}
            bio={bio}
            preview={previewPhoto}
            initial={name.charAt(0).toUpperCase() || "U"}
          />
        )}

        <div className="pt-2">
          {isLast ? (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="
                w-full rounded-2xl bg-brand-700 py-4 text-base font-black
                text-white shadow-blue transition active:scale-[0.99]
                hover:bg-brand-800 disabled:cursor-not-allowed
                disabled:opacity-60
              "
            >
              {saving
                ? "جارٍ الحفظ..."
                : editMode
                  ? "حفظ التغييرات"
                  : "حفظ وإكمال"}
            </button>
          ) : (
            <button
              type="button"
              onClick={goNext}
              className="
                w-full rounded-2xl bg-brand-700 py-4 text-base font-black
                text-white shadow-blue transition active:scale-[0.99]
                hover:bg-brand-800
              "
            >
              التالي
            </button>
          )}

          {step === "photo" && (
            <button
              type="button"
              onClick={goNext}
              className="
                mt-3 block w-full text-center text-sm font-bold
                text-slate-500 hover:text-slate-700 hover:underline
                dark:text-slate-400 dark:hover:text-slate-200
              "
            >
              تخطّي هذه الخطوة
            </button>
          )}
        </div>
      </div>
    </AuthLayout>
  );
}

/* ============================================================
 * Step content components
 * ============================================================ */

function StepName({
  name,
  onChange,
}: {
  name: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-black text-slate-900 dark:text-white">
        الاسم الكامل
      </label>
      <input
        type="text"
        value={name}
        onChange={(e) => onChange(e.target.value)}
        placeholder="مثال: محمد الفقيه"
        autoFocus
        maxLength={60}
        className="
          w-full rounded-2xl border-2 border-slate-200 bg-white
          px-4 py-3.5 text-base outline-none transition
          focus:border-brand-400 focus:ring-4 focus:ring-brand-100
          dark:border-slate-700 dark:bg-slate-900 dark:text-white
          dark:focus:ring-brand-900/40
        "
      />
      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        يظهر للمشترين على إعلاناتك. يمكنك استخدام اسم نشاطك التجاري.
      </p>
    </div>
  );
}

function StepCredentials({
  username,
  setUsername,
  password,
  setPassword,
  confirmPassword,
  setConfirmPassword,
  showPassword,
  setShowPassword,
  usernameStatus,
}: {
  username: string;
  setUsername: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  confirmPassword: string;
  setConfirmPassword: (v: string) => void;
  showPassword: boolean;
  setShowPassword: (v: boolean) => void;
  usernameStatus: "idle" | "checking" | "available" | "taken" | "invalid";
}) {
  const inputBase =
    "w-full rounded-2xl border-2 border-slate-200 bg-white px-4 py-3.5 text-base outline-none transition focus:border-brand-400 focus:ring-4 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-brand-900/40";

  const pwMatch = confirmPassword.length > 0 && password === confirmPassword;
  const pwMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="space-y-4">
      {/* اسم المستخدم */}
      <div>
        <label className="mb-2 block text-sm font-black text-slate-900 dark:text-white">
          اسم المستخدم
        </label>
        <div className="relative">
          <AtSign
            size={18}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            placeholder="bratsho_user"
            dir="ltr"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
            className={`${inputBase} pr-10 pl-10 text-left`}
          />
          <span className="absolute left-3 top-1/2 -translate-y-1/2">
            {usernameStatus === "checking" && (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-500 block" />
            )}
            {usernameStatus === "available" && (
              <Check size={18} className="text-emerald-500" />
            )}
            {(usernameStatus === "taken" || usernameStatus === "invalid") && (
              <X size={18} className="text-rose-500" />
            )}
          </span>
        </div>
        <p
          className={`mt-1.5 text-[11px] ${
            usernameStatus === "taken" || usernameStatus === "invalid"
              ? "text-rose-500"
              : usernameStatus === "available"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-slate-500 dark:text-slate-400"
          }`}
        >
          {usernameStatus === "taken"
            ? "هذا الاسم محجوز — جرّب اسماً آخر."
            : usernameStatus === "available"
              ? "الاسم متاح ✓"
              : usernameStatus === "invalid"
                ? "أحرف إنجليزية صغيرة وأرقام و( _ . ) فقط، 3–20 حرفاً."
                : "أحرف إنجليزية صغيرة وأرقام و( _ . )، 3–20 حرفاً."}
        </p>
      </div>

      {/* كلمة المرور */}
      <div>
        <label className="mb-2 block text-sm font-black text-slate-900 dark:text-white">
          كلمة المرور
        </label>
        <div className="relative">
          <Lock
            size={18}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="********"
            dir="ltr"
            autoComplete="new-password"
            className={`${inputBase} pr-10 pl-10 text-left`}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "إخفاء" : "إظهار"}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          8 أحرف على الأقل، وتحوي حروفاً وأرقاماً.
        </p>
      </div>

      {/* تأكيد كلمة المرور */}
      <div>
        <label className="mb-2 block text-sm font-black text-slate-900 dark:text-white">
          تأكيد كلمة المرور
        </label>
        <div className="relative">
          <Lock
            size={18}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type={showPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="********"
            dir="ltr"
            autoComplete="new-password"
            className={`${inputBase} pr-10 pl-10 text-left ${
              pwMismatch ? "!border-rose-300 dark:!border-rose-800" : ""
            } ${pwMatch ? "!border-emerald-300 dark:!border-emerald-800" : ""}`}
          />
        </div>
        {pwMismatch && (
          <p className="mt-1.5 text-[11px] text-rose-500">
            كلمتا المرور غير متطابقتين.
          </p>
        )}
        {pwMatch && (
          <p className="mt-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
            متطابقتان ✓
          </p>
        )}
      </div>

      <p className="rounded-2xl bg-brand-50 p-3 text-[11px] leading-relaxed text-brand-700 dark:bg-brand-950/40 dark:text-brand-300">
        💡 ستتمكّن من الدخول من أي جهاز باستخدام اسم المستخدم وكلمة المرور، إضافةً
        إلى Google والهاتف.
      </p>
    </div>
  );
}

function StepPhoto({
  preview,
  initial,
  onPick,
  onRemove,
}: {
  preview: string;
  initial: string;
  onPick: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="صورة الحساب"
            className="
              h-32 w-32 rounded-full object-cover ring-4 ring-brand-100
              dark:ring-brand-900/40
            "
          />
        ) : (
          <div
            className="
              flex h-32 w-32 items-center justify-center rounded-full
              bg-gradient-to-br from-brand-700 to-brand-500
              text-5xl font-black text-white shadow-blue
            "
          >
            {initial}
          </div>
        )}

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          aria-label="تغيير الصورة"
          className="
            absolute bottom-0 left-0 inline-flex h-10 w-10
            items-center justify-center rounded-full bg-brand-700
            text-white shadow-blue transition active:scale-95
            hover:bg-brand-800
          "
        >
          <Camera size={18} />
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={onPick}
        className="hidden"
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="
          mt-5 inline-flex items-center gap-2 rounded-2xl
          border-2 border-brand-200 bg-brand-50 px-4 py-2.5
          text-sm font-black text-brand-700 transition
          hover:bg-brand-100 active:scale-95
          dark:border-brand-800 dark:bg-brand-950/40 dark:text-brand-300
        "
      >
        <Camera size={16} />
        {preview ? "تغيير الصورة" : "اختر صورة"}
      </button>

      {preview && (
        <button
          type="button"
          onClick={onRemove}
          className="
            mt-2 text-xs font-bold text-rose-600 hover:underline
            dark:text-rose-400
          "
        >
          إزالة الصورة
        </button>
      )}

      <p className="mt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
        صورة واضحة تبني الثقة مع المشترين. حد أقصى 5 ميجابايت.
      </p>
    </div>
  );
}

function StepContact({
  email,
  setEmail,
  phone,
  setPhone,
  bio,
  setBio,
}: {
  email: string;
  setEmail: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  bio: string;
  setBio: (v: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <label className="mb-2 block text-sm font-black text-slate-900 dark:text-white">
          البريد الإلكتروني{" "}
          <span className="text-xs font-normal text-slate-400">(اختياري)</span>
        </label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="example@email.com"
          dir="ltr"
          inputMode="email"
          autoComplete="email"
          className="
            w-full rounded-2xl border-2 border-slate-200 bg-white
            px-4 py-3 text-base outline-none transition
            focus:border-brand-400 focus:ring-4 focus:ring-brand-100
            dark:border-slate-700 dark:bg-slate-900 dark:text-white
            dark:focus:ring-brand-900/40
          "
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-black text-slate-900 dark:text-white">
          رقم هاتف بديل{" "}
          <span className="text-xs font-normal text-slate-400">(اختياري)</span>
        </label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="0912345678"
          dir="ltr"
          inputMode="tel"
          autoComplete="tel"
          className="
            w-full rounded-2xl border-2 border-slate-200 bg-white
            px-4 py-3 text-base outline-none transition
            focus:border-brand-400 focus:ring-4 focus:ring-brand-100
            dark:border-slate-700 dark:bg-slate-900 dark:text-white
            dark:focus:ring-brand-900/40
          "
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-black text-slate-900 dark:text-white">
          نبذة قصيرة{" "}
          <span className="text-xs font-normal text-slate-400">(اختياري)</span>
        </label>
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="مثال: معرض سيارات في طرابلس - 10 سنوات خبرة"
          rows={3}
          maxLength={200}
          className="
            w-full resize-none rounded-2xl border-2 border-slate-200 bg-white
            px-4 py-3 text-base outline-none transition
            focus:border-brand-400 focus:ring-4 focus:ring-brand-100
            dark:border-slate-700 dark:bg-slate-900 dark:text-white
            dark:focus:ring-brand-900/40
          "
        />
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
          {bio.length}/200
        </p>
      </div>
    </div>
  );
}

function StepReview({
  name,
  email,
  phone,
  bio,
  preview,
  initial,
}: {
  name: string;
  email: string;
  phone: string;
  bio: string;
  preview: string;
  initial: string;
}) {
  return (
    <div
      className="
        rounded-3xl border-2 border-slate-200 bg-white p-5
        dark:border-slate-700 dark:bg-slate-900
      "
    >
      <div className="flex items-center gap-3">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt={name}
            className="h-14 w-14 rounded-full object-cover ring-2 ring-brand-100 dark:ring-brand-900/40"
          />
        ) : (
          <div
            className="
              flex h-14 w-14 items-center justify-center rounded-full
              bg-gradient-to-br from-brand-700 to-brand-500
              text-xl font-black text-white
            "
          >
            {initial}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-black text-slate-950 dark:text-white">
            {name || "—"}
          </h3>
        </div>
      </div>

      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
        <ReviewRow label="البريد الإلكتروني" value={email} />
        <ReviewRow label="رقم هاتف بديل" value={phone} dir="ltr" />
        <ReviewRow label="نبذة" value={bio} multiline />
      </div>

      <p className="mt-4 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-950/40 dark:text-slate-300">
        💡 يمكنك تعديل هذه البيانات لاحقاً من صفحة "ملفي الشخصي".
      </p>
    </div>
  );
}

function ReviewRow({
  label,
  value,
  dir,
  multiline,
}: {
  label: string;
  value: string;
  dir?: "ltr" | "rtl";
  multiline?: boolean;
}) {
  return (
    <div>
      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
        {label}
      </div>
      <div
        dir={dir}
        className={`mt-0.5 text-sm text-slate-900 dark:text-white ${
          multiline ? "whitespace-pre-wrap" : "truncate"
        }`}
      >
        {value || <span className="text-slate-400">— غير محدد</span>}
      </div>
    </div>
  );
}

function StepProgress({ current, total }: { current: number; total: number }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-black text-brand-700 dark:text-brand-300">
          الخطوة {current} من {total}
        </span>
        <span className="text-slate-500 dark:text-slate-400">
          {Math.round((current / total) * 100)}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className="
            h-full rounded-full bg-gradient-to-l from-brand-700 to-brand-500
            transition-all duration-500
          "
          style={{ width: `${(current / total) * 100}%` }}
        />
      </div>
    </div>
  );
}

function getStepTitle(step: Step): string {
  switch (step) {
    case "name":
      return "ما اسمك؟";
    case "credentials":
      return "اسم المستخدم وكلمة المرور";
    case "photo":
      return "أضف صورة لحسابك";
    case "contact":
      return "بيانات التواصل";
    case "review":
      return "تأكيد البيانات";
  }
}

function getStepDescription(step: Step, editMode = false): string {
  switch (step) {
    case "name":
      return "هذا الاسم سيظهر على إعلاناتك للمشترين.";
    case "credentials":
      return "تتيح لك الدخول من أي جهاز باسم المستخدم وكلمة المرور.";
    case "photo":
      return "اختياري — لكن الصورة تساعد على بناء الثقة.";
    case "contact":
      return "كل هذه الحقول اختيارية. يمكنك إكمالها لاحقاً.";
    case "review":
      return editMode
        ? "راجع بياناتك ثم اضغط حفظ التغييرات."
        : "راجع بياناتك ثم اضغط حفظ لإكمال التسجيل.";
  }
}
