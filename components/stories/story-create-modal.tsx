"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { collection, doc, getDocFromServer, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytes, uploadBytesResumable } from "firebase/storage";
import {
  ArrowRight,
  Check,
  Crop,
  GripVertical,
  Loader2,
  RefreshCw,
  Scissors,
  Smile,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { auth, db, storage } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import type {
  CarStoryPayload,
  OfferStoryPayload,
  ServiceStoryPayload,
  StoryMediaItem,
  StoryPayload,
  StoryType,
  StoryUploadDraft,
} from "@/lib/stories/types";
import { moved, usePhotoOrder } from "@/components/media/photo-order";
import { openTrimmer } from "@/components/media/video-trimmer";
import { REPEATED, withoutRepeats } from "@/lib/media/same-photo";
import { decorateStoryPhoto, editStoryPhoto, newStoryPhoto, storyOriginal, type StoryPhoto } from "@/lib/media/story-photo";
import { firstRange, rangeLength, type VideoRange } from "@/lib/media/video-range";
import { StorySession } from "@/lib/stories/upload-session";
import {
  STORY_LIFETIMES,
  STORY_MAX_VIDEO_DURATION_SEC,
  STORY_IMAGE_LIMIT,
  validateStoryFiles,
  captureVideoPoster,
} from "@/lib/stories/helpers";
import { tracked } from "@/lib/media/report";
import { videoLimits } from "@/lib/media/settings";
import { canTrimVideo, compressVideo, storyVideoHeight, videoSize } from "@/lib/video-compress";
import { STORY_TYPE_META } from "@/lib/stories/types";
import { StoryTypePicker } from "./story-type-picker";
import { CarFields } from "./story-fields/car-fields";
import { ServiceFields } from "./story-fields/service-fields";
import { OfferFields } from "./story-fields/offer-fields";

const mediaTool =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-black text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";

type CreateStep = "type" | "media" | "preview";

interface Props {
  open: boolean;
  onClose: () => void;
}

function deepRemoveUndefined(value: any): any {
  if (value === undefined) return undefined;
  if (value === null) return null;

  if (Array.isArray(value)) {
    return value.map(deepRemoveUndefined).filter((v) => v !== undefined);
  }

  if (
    value &&
    typeof value === "object" &&
    typeof value.toMillis === "function"
  ) {
    return value;
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, val]) => [key, deepRemoveUndefined(val)])
        .filter(([, val]) => val !== undefined)
    );
  }

  return value;
}

export function StoryCreateModal({ open, onClose }: Props) {
  const router = useRouter();
  const { user, profile } = useAuth();
  const toast = useToast();

  const [step, setStep] = useState<CreateStep>("type");
  const [type, setType] = useState<StoryType | null>(null);
  const [drafts, setDrafts] = useState<StoryUploadDraft[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [payload, setPayload] = useState<Partial<StoryPayload>>({});
  const [publishing, setPublishing] = useState(false);
  const [statusText, setStatusText] = useState("");

  const [hours, setHours] = useState<number>(24);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const lifetime = STORY_LIFETIMES.find((l) => l.hours === hours)!;

  /** محاولات نشر هذه القصة ورقم وثيقتها، حتى لا تعيد المحاولة ما رُفع. */
  const attempt = useRef<{ session: StorySession<StoryUploadDraft, StoryMediaItem>; id: string } | null>(null);
  const busy = useRef(false);
  const urls = useRef(new Set<string>());
  const replaceIndex = useRef(0);
  const replaceInput = useRef<HTMLInputElement>(null);

  const urlOf = (file: Blob) => {
    const url = URL.createObjectURL(file);
    urls.current.add(url);
    return url;
  };
  const forget = (...gone: StoryUploadDraft[]) =>
    gone.forEach((d) => {
      URL.revokeObjectURL(d.previewUrl);
      urls.current.delete(d.previewUrl);
    });

  const saved = async (id: string) => (await getDocFromServer(doc(db, "stories", id))).exists();

  /** يحذف من التخزين ما لا تستخدمه القصة. */
  const settleAttempt = () => {
    const a = attempt.current;
    attempt.current = null;
    if (!a) return;
    void a.session.discard(
      () => saved(a.id),
      (path) => deleteObject(ref(storage, path))
    );
  };

  useEffect(() => {
    const made = urls.current;
    return () => {
      // النشر الجاري يكمل وينظّف بنفسه.
      if (!busy.current) settleAttempt();
      made.forEach((u) => URL.revokeObjectURL(u));
      made.clear();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const mediaKind = drafts[0]?.kind;
  const activeDraft = drafts[activeIndex] || null;

  const resetState = () => {
    forget(...drafts);
    settleAttempt();
    setHours(24);
    setFailed(false);
    setStep("type");
    setType(null);
    setDrafts([]);
    setActiveIndex(0);
    setPayload({});
    setPublishing(false);
  };

  const handleClose = () => {
    if (publishing || working) return;
    finish();
  };

  const finish = () => {
    resetState();
    onClose();
  };

  const handleSelectType = (nextType: StoryType) => {
    setType(nextType);
    setPayload({ type: nextType } as Partial<StoryPayload>);
    setStep("media");
  };

  const handleBack = () => {
    if (publishing) return;
    if (step === "preview") {
      setStep("media");
      return;
    }

    if (step === "media") {
      if (working) return;
      forget(...drafts);
      setDrafts([]);
      setActiveIndex(0);
      setPayload({});
      setType(null);
      setStep("type");
    }
  };

  /** عملية واحدة على الوسائط في كل مرة، والفشل يُقال. */
  const work = async (task: () => Promise<void>) => {
    if (working) return;
    setWorking(true);
    try {
      await task();
    } catch (e) {
      console.error("story media failed", e);
      toast.error((e as Error)?.message || "تعذّر إتمام العملية. حاول مرة أخرى.");
    } finally {
      setWorking(false);
    }
  };

  const photoDraft = (base: StoryUploadDraft, photo: StoryPhoto): StoryUploadDraft => ({
    ...base,
    file: photo.file,
    photo,
    previewUrl: urlOf(photo.file),
    mimeType: photo.file.type,
    sizeBytes: photo.file.size,
  });

  /** الفيديو كما اختير، أو الجزء الذي يختاره المستخدم منه. null عند الإلغاء. */
  const cutVideo = async (base: StoryUploadDraft, file: File, totalMs: number, now?: VideoRange) => {
    const max = ((await videoLimits("story")).seconds ?? STORY_MAX_VIDEO_DURATION_SEC) * 1000;
    let out = { file, range: now ?? firstRange(totalMs, max) };
    // الهواتف تسجّل 30.02 لمقطع 30 ثانية.
    if (now || totalMs > max + 500) {
      if (!canTrimVideo()) throw new Error(`متصفحك لا يدعم قص الفيديو. اختر مقطعاً لا يتجاوز ${max / 1000} ثانية.`);
      const cut = await openTrimmer(file, totalMs, max, now);
      if (!cut) return null;
      out = cut;
    }
    return {
      ...base,
      file: out.file,
      previewUrl: urlOf(out.file),
      mimeType: out.file.type,
      sizeBytes: out.file.size,
      durationSec: rangeLength(out.range) / 1000,
      source: { file, totalMs, range: out.range },
    } satisfies StoryUploadDraft;
  };

  /** الملفات المختارة جاهزة للقصة: الصور مقصوصة، والفيديو الطويل مقصوص. */
  const prepare = async (files: File[], others: StoryUploadDraft[]): Promise<StoryUploadDraft[]> => {
    const result = await validateStoryFiles(files);
    if (result.error) throw new Error(result.error);
    const picked = result.drafts || [];
    picked.forEach((d) => URL.revokeObjectURL(d.previewUrl));
    if (picked[0]?.kind === "video") {
      const done = await cutVideo(picked[0], picked[0].file, Math.round((picked[0].durationSec || 0) * 1000));
      return done ? [done] : [];
    }
    const have = others.flatMap((d) => (d.photo ? [storyOriginal(d.photo)] : []));
    const fresh = await withoutRepeats(have, picked.map((d) => d.file));
    if (fresh.repeated) toast.warning(REPEATED);
    const ready: StoryUploadDraft[] = [];
    for (const file of fresh.files) {
      ready.push(photoDraft(picked.find((d) => d.file === file)!, await newStoryPhoto(file)));
    }
    return ready;
  };

  const readInput = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    return files;
  };

  const handleMediaChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = readInput(event);
    if (!files.length) return;
    return work(async () => {
      const adding = mediaKind === "image" && files.every((f) => f.type.startsWith("image/"));
      if (adding && drafts.length + files.length > STORY_IMAGE_LIMIT) {
        throw new Error(`الحد الأقصى للصور هو ${STORY_IMAGE_LIMIT} صور.`);
      }
      const ready = await prepare(files, adding ? drafts : []);
      if (!ready.length) return;
      if (!adding) forget(...drafts);
      setDrafts(adding ? [...drafts, ...ready] : ready);
      setActiveIndex(adding ? drafts.length : 0);
    });
  };

  const swap = (index: number, next: StoryUploadDraft) => {
    forget(drafts[index]);
    setDrafts((now) => now.map((d, i) => (i === index ? next : d)));
  };

  const handleReplace = (event: ChangeEvent<HTMLInputElement>) => {
    const files = readInput(event).slice(0, 1);
    const index = replaceIndex.current;
    if (!files.length || !drafts[index]) return;
    return work(async () => {
      if (drafts.length > 1 && !files[0].type.startsWith("image/")) {
        throw new Error("اختر صورًا فقط أو فيديو واحد فقط، ولا يمكن الجمع بينهما.");
      }
      const [next] = await prepare(files, drafts.filter((_, i) => i !== index));
      if (next) swap(index, next);
    });
  };

  const changePhoto = (how: (p: StoryPhoto) => Promise<StoryPhoto | null>) =>
    work(async () => {
      const draft = drafts[activeIndex];
      const next = draft?.photo && (await how(draft.photo));
      if (next) swap(activeIndex, photoDraft(draft, next));
    });

  const trimAgain = () =>
    work(async () => {
      const draft = drafts[activeIndex];
      if (!draft?.source) return;
      const next = await cutVideo(draft, draft.source.file, draft.source.totalMs, draft.source.range);
      if (next) swap(activeIndex, next);
    });

  const removeDraft = (index: number) => {
    forget(drafts[index]);
    const next = drafts.filter((_, i) => i !== index);
    setDrafts(next);
    setActiveIndex(Math.max(0, Math.min(activeIndex, next.length - 1)));
  };

  const order = usePhotoOrder((from, to) => {
    if (working || to < 0 || to >= drafts.length) return;
    setDrafts(moved(drafts, from, to));
    setActiveIndex(to);
  });

  const validatePayload = (): string | null => {
    if (!type) return "اختر نوع القصة أولًا.";
    if (!drafts.length) return "أضف صورًا أو فيديو قبل المتابعة.";

    if (type === "car") {
      const p = payload as Partial<CarStoryPayload>;
      if (!p.title?.trim()) return "أضف عنوانًا قصيرًا للسيارة.";
      if (!p.city?.trim()) return "اختر المدينة.";
    }

    if (type === "service") {
      const p = payload as Partial<ServiceStoryPayload>;
      if (!p.serviceName?.trim()) return "أضف اسم الخدمة.";
      if (!p.description?.trim()) return "أضف وصفًا للخدمة.";
      if (!p.city?.trim()) return "اختر المدينة.";
      if (!p.phone?.trim()) return "أضف رقم الاتصال للخدمة.";
    }

    if (type === "offer") {
      const p = payload as Partial<OfferStoryPayload>;
      if (!p.title?.trim()) return "أضف عنوان العرض.";
      if (!p.discount?.trim()) return "أضف تفاصيل العرض أو الخصم.";
      if (!p.city?.trim()) return "اختر المدينة.";
    }

    return null;
  };

  const goToPreview = () => {
    const error = validatePayload();
    if (error) {
      toast.error(error);
      return;
    }
    setStep("preview");
  };

  const handlePublish = async () => {
    if (!user || !user.uid) {
      toast.error("سجّل الدخول أولًا حتى تتمكن من نشر القصة.");
      router.push("/login?redirect=/");
      return;
    }

    const liveUser = auth.currentUser;
    if (!liveUser || liveUser.uid !== user.uid) {
      toast.error("انتهت جلستك. يُرجى تسجيل الدخول من جديد.");
      router.push("/login?redirect=/");
      return;
    }

    const error = validatePayload();
    if (error || !type || !drafts.length) {
      toast.error(error || "البيانات غير مكتملة.");
      return;
    }

    setPublishing(true);
    busy.current = true;
    setFailed(false);
    attempt.current ??= { session: new StorySession(), id: doc(collection(db, "stories")).id };
    const { session, id } = attempt.current;

    try {
      const uploadedMedia = await session.send(drafts, async (draft, index, track) => {
        // ضغط الفيديو قبل الرفع (حيث يُدعم) — أسرع رفعاً على الشبكات الضعيفة
        let fileToUpload: File = draft.file;
        if (draft.kind === "video") {
          setStatusText("جاري ضغط الفيديو…");
          try {
            fileToUpload = await compressVideo(draft.file, {
              maxHeight: storyVideoHeight(draft.width, draft.height),
              ...(await videoSize(draft.file, (await videoLimits("story")).height)),
              onProgress: (r) =>
                setStatusText(`جاري ضغط الفيديو… ${Math.round(r * 100)}%`),
            });
          } catch {
            fileToUpload = draft.file;
          }
          setStatusText("جاري رفع الفيديو…");
        }

        const safeName = (fileToUpload.name || draft.file.name)
          .replace(/\s+/g, "-")
          .toLowerCase();
        const storagePath = `stories/${user.uid}/${Date.now()}-${index + 1}-${safeName}`;
        const storageRef = ref(storage, storagePath);
        track(storagePath);

        // رفع بتتبّع التقدّم الحقيقي (مثل إنستغرام)
        await tracked("story", draft.kind, fileToUpload, () => new Promise<void>((resolve, reject) => {
          const task = uploadBytesResumable(storageRef, fileToUpload, {
            contentType: fileToUpload.type,
            cacheControl: "public, max-age=31536000",
          });
          task.on(
            "state_changed",
            (snap) => {
              const pct = snap.totalBytes
                ? Math.round((snap.bytesTransferred / snap.totalBytes) * 100)
                : 0;
              setStatusText(
                draft.kind === "video"
                  ? `جاري رفع الفيديو… ${pct}%`
                  : `جاري رفع الصورة ${index + 1} من ${drafts.length}… ${pct}%`
              );
            },
            reject,
            () => resolve()
          );
        }));

        const url = await getDownloadURL(storageRef);

        // للفيديو: التقط صورة مصغّرة حقيقية (poster) وارفعها كغلاف،
        // لأن <img> في الصفحة الرئيسية لا يعرض الفيديو نفسه.
        let thumbnailUrl: string | undefined = undefined;
        if (draft.kind === "video") {
          try {
            const poster = await captureVideoPoster(draft.file);
            if (poster) {
              const posterPath = `${storagePath}-poster.jpg`;
              const posterRef = ref(storage, posterPath);
              track(posterPath);
              await uploadBytes(posterRef, poster, {
                contentType: "image/jpeg",
                cacheControl: "public, max-age=31536000",
              });
              thumbnailUrl = await getDownloadURL(posterRef);
            }
          } catch {
            /* تجاهل فشل المصغّرة — سنترك الغلاف فارغاً بدل كسر الرفع */
          }
        }

        return deepRemoveUndefined({
          id: draft.id,
          kind: draft.kind,
          url,
          storagePath,
          mimeType: fileToUpload.type || draft.mimeType,
          sizeBytes: fileToUpload.size,
          durationSec: draft.durationSec,
          width: draft.width,
          height: draft.height,
          thumbnailUrl,
        }) as StoryMediaItem;
      });

      const coverUrl = uploadedMedia[0]?.thumbnailUrl || uploadedMedia[0]?.url || "";
      const expiresAt = Timestamp.fromMillis(Date.now() + hours * 60 * 60 * 1000);

      // The number goes where the app keeps it, at the top of the document; the server copies it from there.
      const { phone, whatsapp, ...details } = payload as StoryPayload;

      const storyDoc = {
        ownerId: user.uid,
        ownerName:
          profile?.businessName ||
          profile?.name ||
          user.displayName ||
          user.email ||
          user.phoneNumber ||
          "مستخدم",
        ownerPhotoURL: profile?.photoURL || user.photoURL || "",
        ownerRole: type === "service" ? "service_provider" : "trader",
        type,
        coverUrl,
        media: uploadedMedia.map((item) => deepRemoveUndefined(item)),
        payload: deepRemoveUndefined(details),
        ...(phone?.trim() ? { phone: phone.trim() } : {}),
        ...(whatsapp?.trim() ? { whatsapp: whatsapp.trim() } : {}),
        viewsCount: 0,
        createdAt: serverTimestamp(),
        expiresAt,
      };

      setStatusText("جاري حفظ القصة…");
      const tried = session.saving;
      session.saving = true;
      try {
        await setDoc(doc(db, "stories", id), storyDoc);
      } catch (e) {
        // محاولة سابقة ضاع ردّها ربما حفظت القصة، فيُرفض حفظها ثانية.
        if (!tried || !(await saved(id).catch(() => false))) {
          const code = (e as { code?: string })?.code;
          // رفض قاطع من أول محاولة: لم تُحفظ.
          if (!tried && (code === "permission-denied" || code === "invalid-argument")) session.saving = false;
          throw e;
        }
      }
      session.published = true;

      toast.success(`تم نشر القصة بنجاح وتبقى لمدة ${lifetime.label}.`);
      finish();
    } catch (error: any) {
      // ما رُفع يبقى لإعادة المحاولة، ويُحذف عند إغلاق النافذة دون نشر.
      setFailed(true);
      const code: string = error?.code || "";
      let message = error?.message || "تعذّر نشر القصة الآن.";

      if (code === "storage/unauthorized" || code === "permission-denied") {
        message =
          "صلاحية الرفع مرفوضة. تأكّد من تسجيل الدخول وأن قواعد Firebase Storage محدّثة لمسار stories/{userId}.";
      } else if (code === "storage/unauthenticated") {
        message = "انتهت جلستك. يُرجى تسجيل الدخول من جديد.";
      } else if (code === "storage/canceled") {
        message = "تم إلغاء عملية الرفع.";
      } else if (code === "storage/quota-exceeded") {
        message = "تجاوزت سعة التخزين المتاحة. تواصل مع الدعم.";
      }

      toast.error(message);
    } finally {
      busy.current = false;
      setPublishing(false);
      setStatusText("");
    }
  };

  const previewTitle = useMemo(() => {
    if (!type) return "";
    return STORY_TYPE_META[type].label;
  }, [type]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[130] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={handleClose}
    >
      <div
        className="max-h-[94vh] w-full max-w-2xl overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        {step === "type" ? <StoryTypePicker onSelect={handleSelectType} onClose={handleClose} /> : null}

        {step !== "type" && type ? (
          <div
            className="flex max-h-[94vh] flex-col overflow-y-auto"
            style={{
              paddingBottom: "calc(24px + env(safe-area-inset-bottom))",
            }}
          >
            <div className="flex items-center justify-between border-b border-slate-100 p-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  aria-label="رجوع"
                >
                  <ArrowRight size={18} />
                </button>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {step === "media" ? `إنشاء قصة ${previewTitle}` : `معاينة قصة ${previewTitle}`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {step === "media"
                      ? "اختر الوسائط ثم راجع القصة قبل النشر"
                      : "هذه هي المعاينة النهائية قبل النشر"}
                  </p>
                  {/* مؤشّر تقدّم الخطوات */}
                  <div className="mt-2 flex items-center gap-1.5">
                    {[1, 2, 3].map((n) => {
                      const cur = step === "media" ? 2 : 3;
                      return (
                        <span
                          key={n}
                          className={`h-1.5 rounded-full transition-all ${
                            cur >= n
                              ? "w-6 bg-brand-600"
                              : "w-3 bg-slate-200 dark:bg-slate-700"
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="إغلاق"
              >
                <X size={18} />
              </button>
            </div>

            {step === "media" ? (
              <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[0.95fr_1.05fr]">
                <div className="space-y-4">
                  <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">
                          الوسائط
                        </h4>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          حتى {STORY_IMAGE_LIMIT} صور، أو فيديو واحد. الفيديو الطويل تختار منه الجزء الذي تريده.
                        </p>
                      </div>

                      <label className={`btn-secondary shrink-0 cursor-pointer !px-4 !py-2.5 text-xs ${working ? "pointer-events-none opacity-50" : ""}`}>
                        {working ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                        {mediaKind === "image" ? "إضافة صور" : "رفع ملفات"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                          multiple
                          className="hidden"
                          onChange={(event) => void handleMediaChange(event)}
                        />
                      </label>
                    </div>

                    <input
                      ref={replaceInput}
                      type="file"
                      aria-label="استبدال الملف"
                      accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                      className="hidden"
                      onChange={(event) => void handleReplace(event)}
                    />
                    {drafts.length ? (
                      <div className="mt-4 space-y-3">
                        <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-black dark:border-slate-800">
                          <div className="relative aspect-[9/16] w-full bg-black">
                            {activeDraft?.kind === "video" ? (
                              <video
                                src={activeDraft.previewUrl}
                                className="h-full w-full object-cover"
                                controls
                                playsInline
                                muted
                              />
                            ) : activeDraft ? (
                              <img
                                src={activeDraft.previewUrl}
                                alt="معاينة القصة"
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {activeDraft?.kind === "image" ? (
                            <>
                              <button type="button" disabled={working} onClick={() => void changePhoto(editStoryPhoto)} className={mediaTool}>
                                <Crop size={15} /> قص وتعديل
                              </button>
                              <button
                                type="button"
                                disabled={working}
                                onClick={() => void changePhoto((p) => decorateStoryPhoto(p, payload.city?.trim()))}
                                className={mediaTool}
                              >
                                <Smile size={15} /> نص وملصقات
                              </button>
                            </>
                          ) : canTrimVideo() ? (
                            <button type="button" disabled={working} onClick={() => void trimAgain()} className={`${mediaTool} col-span-2`}>
                              <Scissors size={15} /> قص الفيديو
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={working}
                            onClick={() => {
                              replaceIndex.current = activeIndex;
                              replaceInput.current?.click();
                            }}
                            className={mediaTool}
                          >
                            <RefreshCw size={15} /> استبدال
                          </button>
                          <button type="button" disabled={working} onClick={() => removeDraft(activeIndex)} className={`${mediaTool} !text-rose-600`}>
                            <Trash2 size={15} /> حذف
                          </button>
                        </div>

                        {drafts.length > 1 ? (
                          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                            {drafts.map((draft, index) => (
                              <div
                                key={draft.id}
                                data-photo-index={index}
                                className={[
                                  "relative shrink-0 overflow-hidden rounded-2xl border transition",
                                  order.over === index
                                    ? "border-orange-500"
                                    : activeIndex === index
                                      ? "border-brand-500 ring-2 ring-brand-200 dark:ring-brand-900/40"
                                      : "border-slate-200 dark:border-slate-700",
                                ].join(" ")}
                              >
                                <button
                                  type="button"
                                  aria-label={`عرض الصورة ${index + 1}`}
                                  onClick={() => setActiveIndex(index)}
                                  className="block h-24 w-16 bg-slate-200 dark:bg-slate-800"
                                >
                                  <img src={draft.previewUrl} alt={`صورة ${index + 1}`} className="h-full w-full object-cover" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`اسحب لترتيب الصورة ${index + 1}`}
                                  className="absolute inset-x-0 bottom-0 flex h-8 cursor-grab touch-none items-center justify-center gap-1 bg-black/60 text-[11px] font-bold text-white active:cursor-grabbing"
                                  {...order.handle(index)}
                                >
                                  <GripVertical size={13} /> {index + 1}
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <label
                        className="
                          mt-4 flex cursor-pointer flex-col items-center justify-center
                          rounded-3xl border-2 border-dashed border-brand-300 bg-brand-50/50
                          p-8 text-center transition active:scale-[0.99]
                          hover:border-brand-400 hover:bg-brand-50
                          dark:border-brand-800 dark:bg-brand-900/20
                        "
                      >
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                          multiple
                          className="hidden"
                          onChange={(event) => void handleMediaChange(event)}
                        />
                        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30">
                          <Upload size={26} />
                        </span>
                        <span className="mt-3 text-sm font-black text-slate-900 dark:text-white">
                          اضغط لإضافة صور أو فيديو
                        </span>
                        <span className="mt-1 text-xs leading-6 text-slate-500 dark:text-slate-400">
                          تُقص الصور تلقائياً إلى شكل القصة، ثم تضيف نصاً وملصقات
                        </span>
                        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-xs font-black text-white shadow-sm">
                          <Upload size={14} />
                          اختر من الجهاز
                        </span>
                      </label>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/40">
                    {type === "car" ? (
                      <CarFields
                        payload={payload as Partial<CarStoryPayload>}
                        onChange={(next) => setPayload((current) => ({ ...current, ...next, type }))}
                      />
                    ) : null}

                    {type === "service" ? (
                      <ServiceFields
                        payload={payload as Partial<ServiceStoryPayload>}
                        onChange={(next) => setPayload((current) => ({ ...current, ...next, type }))}
                      />
                    ) : null}

                    {type === "offer" ? (
                      <OfferFields
                        payload={payload as Partial<OfferStoryPayload>}
                        onChange={(next) => setPayload((current) => ({ ...current, ...next, type }))}
                      />
                    ) : null}
                  </div>

                  <fieldset className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/40">
                    <legend className="float-right mb-3 w-full text-sm font-black text-slate-900 dark:text-white">مدة ظهور القصة</legend>
                    <div className="flex w-full flex-wrap gap-2">
                      {STORY_LIFETIMES.map((l) => (
                        <button
                          key={l.hours}
                          type="button"
                          aria-pressed={hours === l.hours}
                          onClick={() => setHours(l.hours)}
                          className={`min-h-[40px] rounded-full border px-4 text-[13px] font-black ${
                            hours === l.hours
                              ? "border-orange-500 bg-orange-500 text-slate-950"
                              : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          }`}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={goToPreview}
                      className="btn-primary flex-1"
                      disabled={!drafts.length || working}
                    >
                      <Check size={16} />
                      معاينة القصة
                    </button>
                    <button type="button" onClick={handleClose} className="btn-secondary flex-1">
                      إلغاء
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {step === "preview" ? (
              <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[0.95fr_1.05fr]">
                <div className="space-y-4">
                  <div className="overflow-hidden rounded-[30px] border border-slate-200 bg-black shadow-card dark:border-slate-800">
                    <div className="relative aspect-[9/16] w-full bg-black">
                      {activeDraft?.kind === "video" ? (
                        <video
                          src={activeDraft.previewUrl}
                          className="h-full w-full object-cover"
                          controls
                          playsInline
                          muted
                        />
                      ) : activeDraft ? (
                        <img
                          src={activeDraft.previewUrl}
                          alt="معاينة القصة"
                          className="h-full w-full object-cover"
                        />
                      ) : null}

                      <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent p-4 text-white">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-white/75">{previewTitle}</div>
                            <div className="text-sm font-black">
                              {profile?.businessName || profile?.name || user?.displayName || "براتشو كار"}
                            </div>
                          </div>
                          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold backdrop-blur">
                            {mediaKind === "video" ? "فيديو" : `${drafts.length} صور`}
                          </span>
                        </div>
                      </div>

                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 text-white">
                        <PreviewPayloadContent type={type} payload={payload} />
                      </div>
                    </div>
                  </div>

                  {drafts.length > 1 ? (
                    <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                      {drafts.map((draft, index) => (
                        <button
                          key={draft.id}
                          type="button"
                          onClick={() => setActiveIndex(index)}
                          className={[
                            "overflow-hidden rounded-2xl border transition",
                            activeIndex === index
                              ? "border-brand-500 ring-2 ring-brand-200 dark:ring-brand-900/40"
                              : "border-slate-200 dark:border-slate-700",
                          ].join(" ")}
                        >
                          <div className="relative h-16 w-14 bg-slate-200 dark:bg-slate-800">
                            <img src={draft.previewUrl} alt={`معاينة ${index + 1}`} className="h-full w-full object-cover" />
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-4">
                  <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">ملخص القصة</h4>
                    <div className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                      <div className="flex items-center justify-between gap-3">
                        <span>نوع القصة</span>
                        <span className="font-black text-slate-900 dark:text-white">{previewTitle}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span>نوع الوسائط</span>
                        <span className="font-black text-slate-900 dark:text-white">
                          {mediaKind === "video" ? "فيديو" : "صور"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span>عدد العناصر</span>
                        <span className="font-black text-slate-900 dark:text-white">{drafts.length}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span>ظهور المشاهدات</span>
                        <span className="font-black text-slate-900 dark:text-white">لصاحب القصة فقط</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span>مدة الظهور</span>
                        <span className="font-black text-slate-900 dark:text-white">{lifetime.label}</span>
                      </div>
                    </div>
                  </div>

                  {publishing && statusText ? (
                    <p className="mb-2 text-center text-[12px] font-bold text-action-600 dark:text-action-400">
                      {statusText}
                    </p>
                  ) : null}

                  {failed && !publishing ? (
                    <p role="alert" className="text-center text-[12px] font-bold text-rose-700 dark:text-rose-300">
                      لم تُنشر القصة. الملفات التي رُفعت محفوظة، وستكمل إعادة المحاولة من حيث توقفت.
                    </p>
                  ) : null}

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => void handlePublish()}
                      className="btn-action flex-1"
                      disabled={publishing}
                    >
                      {publishing ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                      {publishing ? "جارٍ النشر..." : failed ? "إعادة المحاولة" : "نشر القصة"}
                    </button>
                    <button type="button" onClick={handleBack} className="btn-secondary flex-1" disabled={publishing}>
                      تعديل
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function PreviewPayloadContent({
  type,
  payload,
}: {
  type: StoryType;
  payload: Partial<StoryPayload>;
}) {
  if (type === "car") {
    const data = payload as Partial<CarStoryPayload>;
    return (
      <div>
        <div className="text-lg font-black leading-tight">{data.title || "عنوان السيارة"}</div>
        <div className="mt-1 text-xs text-white/80">
          {[data.city, typeof data.price === "number" ? `${data.price.toLocaleString("ar-LY")} د.ل` : null]
            .filter(Boolean)
            .join(" • ")}
        </div>
      </div>
    );
  }

  if (type === "service") {
    const data = payload as Partial<ServiceStoryPayload>;
    return (
      <div>
        <div className="text-lg font-black leading-tight">{data.serviceName || "اسم الخدمة"}</div>
        <div className="mt-1 line-clamp-2 text-xs text-white/80">{data.description || "وصف قصير للخدمة"}</div>
      </div>
    );
  }

  const data = payload as Partial<OfferStoryPayload>;
  return (
    <div>
      <div className="text-lg font-black leading-tight">{data.title || "عنوان العرض"}</div>
      <div className="mt-1 text-xs text-white/80">{data.discount || "تفاصيل الخصم أو العرض"}</div>
    </div>
  );
}
