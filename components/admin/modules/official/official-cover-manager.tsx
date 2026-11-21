"use client";

import { useEffect, useRef, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { OfficialCover } from "@/components/trader/official-cover";
import { CoverCropEditor } from "@/components/admin/modules/official/cover-crop-editor";
import {
  OFFICIAL_UID,
  coverErrorText,
  publishOfficialCover,
  removeOfficialCover,
} from "@/lib/official/cover";

/**
 * 2026-11-21: «غلاف الحساب الرسمي» في لوحة الموقع — مطابق لبطاقة الغلاف في مركز الحساب الرسمي
 * بالتطبيق: معاينة الغلاف الحالي (أو التصميم الافتراضي)، رفع من الجهاز أو الكاميرا، محرّر القصّ،
 * النشر، والإزالة للعودة إلى التصميم الافتراضي. الصلاحية الفعلية على الخادم (المدير العام/الأدمن).
 */
export function OfficialCoverManager() {
  const { user } = useAuth();
  const toast = useToast();
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(
    () =>
      onSnapshot(
        doc(db, "publicProfiles", OFFICIAL_UID),
        (s) => {
          const v = s.data()?.coverURL;
          setCoverUrl(typeof v === "string" && v ? v : null);
          setLoaded(true);
        },
        () => setLoaded(true)
      ),
    []
  );

  const choose = (f: File | undefined | null) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast.error("اختر ملف صورة.");
      return;
    }
    setFile(f);
  };

  const publish = async (blob: Blob) => {
    if (!user) return;
    setBusy(true);
    try {
      await publishOfficialCover(user.uid, blob);
      toast.success("تم نشر الغلاف");
      setFile(null);
    } catch (e) {
      toast.error(coverErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("سيُحذف الغلاف الحالي ويعود التصميم الافتراضي لصفحة الحساب الرسمي.")) return;
    setBusy(true);
    try {
      await removeOfficialCover();
      toast.success("عاد التصميم الافتراضي للغلاف");
    } catch (e) {
      toast.error(coverErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6" dir="rtl">
      <div>
        <h1 className="text-xl font-black text-slate-900 dark:text-white">غلاف الحساب الرسمي</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          يظهر أعلى صفحة «براتشو الرسمي» في التطبيق والموقع. بلا غلاف يظهر التصميم الافتراضي.
        </p>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">صورة الغلاف</h2>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            {coverUrl ? "غلاف مخصّص" : "التصميم الافتراضي"}
          </span>
        </div>

        {file ? (
          <CoverCropEditor file={file} busy={busy} onCancel={() => setFile(null)} onPublish={publish} />
        ) : (
          <>
            <div className="relative aspect-[2/1] w-full overflow-hidden rounded-2xl bg-slate-900">
              {loaded && <OfficialCover coverUrl={coverUrl} bottomClass="bottom-4" />}
              {busy && (
                <div className="absolute inset-0 grid place-items-center bg-black/40">
                  <span className="h-6 w-6 animate-spin rounded-full border-2 border-white border-t-transparent" />
                </div>
              )}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => galleryRef.current?.click()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-black text-slate-800 disabled:opacity-50 dark:border-slate-700 dark:text-slate-100"
              >
                <ImagePlus size={17} className="text-blue-700" />
                من المعرض
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => cameraRef.current?.click()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-black text-slate-800 disabled:opacity-50 dark:border-slate-700 dark:text-slate-100"
              >
                <Camera size={17} className="text-blue-700" />
                بالكاميرا
              </button>
            </div>
            {coverUrl && (
              <button
                type="button"
                disabled={busy}
                onClick={remove}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 py-2 text-sm font-bold text-rose-600 disabled:opacity-50"
              >
                <Trash2 size={16} />
                إزالة الغلاف والعودة للتصميم الافتراضي
              </button>
            )}
          </>
        )}
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </section>
    </div>
  );
}
