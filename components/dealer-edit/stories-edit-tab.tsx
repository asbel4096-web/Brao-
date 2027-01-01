"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  Timestamp,
  addDoc,
} from "firebase/firestore";
import {
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Clock,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/components/confirm-dialog";
import { useDealerStories } from "@/hooks/dealer/use-dealer-stories";
import {
  STORY_CATEGORIES,
  type StoryCategory,
  type DealerStory,
  DEALER_STORY_TTL_MS,
  MAX_STORIES_PER_CATEGORY,
  MAX_TOTAL_ACTIVE_STORIES,
  findCategory,
} from "@/lib/dealer/stories";
import {
  uploadStoryImage,
  validateImageFile,
  deleteImageByURL,
} from "@/lib/dealer/storage";
import { decorateStoryPhoto, editStoryPhoto, newStoryPhoto, type StoryPhoto } from "@/lib/media/story-photo";
import { getTraderDisplayName } from "@/lib/utils";

/**
 * Tab: إنشاء وإدارة Dealer Stories.
 *
 * - عرض كل التصنيفات + القصص فيها
 * - زر "إضافة قصة" لكل تصنيف → modal بسيط (صورة + caption + تصنيف)
 * - حذف فردي لكل قصة
 */

export function StoriesEditTab() {
  const { user, profile } = useAuth();
  const { grouped, totalCount, loading } = useDealerStories(profile?.uid);
  const [createOpen, setCreateOpen] = useState(false);
  const [createCategory, setCreateCategory] = useState<StoryCategory>(
    "new_arrivals"
  );

  const handleAdd = (cat: StoryCategory) => {
    setCreateCategory(cat);
    setCreateOpen(true);
  };

  if (!user || !profile) {
    return (
      <div className="rounded-2xl bg-slate-50 p-6 text-center text-sm font-bold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
        جارٍ التحميل...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Counter */}
      <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-[12px] font-black text-slate-700 dark:text-slate-300">
          <Clock size={13} />
          {totalCount} قصة نشطة
        </div>
        <span className="text-[10px] text-slate-500">
          (الحد الأقصى {MAX_TOTAL_ACTIVE_STORIES})
        </span>
      </div>

      {/* Categories */}
      {STORY_CATEGORIES.map((cat) => {
        const items = grouped[cat.key] || [];
        const canAdd = items.length < MAX_STORIES_PER_CATEGORY && totalCount < MAX_TOTAL_ACTIVE_STORIES;

        return (
          <CategorySection
            key={cat.key}
            category={cat}
            stories={items}
            canAdd={canAdd}
            onAdd={() => handleAdd(cat.key)}
          />
        );
      })}

      {/* Create modal */}
      {createOpen && (
        <CreateStoryModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          dealerUid={user.uid}
          dealerName={getTraderDisplayName(profile)}
          dealerLogo={(profile as any).dealerLogo || profile.photoURL}
          initialCategory={createCategory}
        />
      )}
    </div>
  );
}

// ============================================================
// Category Section
// ============================================================
function CategorySection({
  category,
  stories,
  canAdd,
  onAdd,
}: {
  category: typeof STORY_CATEGORIES[number];
  stories: DealerStory[];
  canAdd: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className={`flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br ${category.gradient} text-lg`}>
            {category.fallbackIcon}
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              {category.label}
            </h3>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              {stories.length} / {MAX_STORIES_PER_CATEGORY}
            </p>
          </div>
        </div>
        {canAdd && (
          <motion.button
            type="button"
            onClick={onAdd}
            whileTap={{ scale: 0.95 }}
            className="
              inline-flex items-center gap-1 rounded-full
              bg-blue-600 px-3 py-1.5 text-[11px] font-black text-white
              shadow-sm transition hover:bg-blue-700
            "
          >
            <Plus size={11} />
            إضافة
          </motion.button>
        )}
      </div>

      {stories.length > 0 && (
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
          <AnimatePresence>
            {stories.map((story) => (
              <StoryThumb key={story.id} story={story} />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Story Thumbnail (with delete)
// ============================================================
function StoryThumb({ story }: { story: DealerStory }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    const ok = await confirm({
      title: "حذف هذه القصة؟",
      message: "ستختفي القصة فوراً من صفحة المعرض.",
      confirmLabel: "حذف",
      tone: "danger",
    });
    if (!ok) return;

    setDeleting(true);
    try {
      // حذف من Storage (best-effort)
      if (story.mediaURL) {
        await deleteImageByURL(story.mediaURL);
      }
      // حذف من Firestore
      await deleteDoc(doc(db, "dealerStories", story.id));
      toast.success("تم حذف القصة");
    } catch (err: any) {
      toast.error(err?.message || "فشل الحذف");
      setDeleting(false);
    }
  };

  const remainingDays = (() => {
    const ms = story.expiresAt?.toMillis?.();
    if (!ms) return 0;
    return Math.max(0, Math.ceil((ms - Date.now()) / (1000 * 60 * 60 * 24)));
  })();

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.2 }}
      className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800"
    >
      {story.mediaURL && (
        <Image
          src={story.mediaURL}
          alt={story.caption || ""}
          fill
          className="object-cover"
          sizes="(max-width: 640px) 25vw, 150px"
        />
      )}

      {/* Days remaining */}
      <div className="absolute bottom-1 right-1 rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] font-black text-white">
        {remainingDays}ي
      </div>

      {/* Delete button */}
      <button
        type="button"
        onClick={handleDelete}
        disabled={deleting}
        className="
          absolute top-1 left-1 grid h-6 w-6 place-items-center
          rounded-full bg-black/70 text-white backdrop-blur
          transition hover:bg-rose-600 active:scale-90
          disabled:opacity-50
        "
        aria-label="حذف"
      >
        {deleting ? (
          <Loader2 size={9} className="animate-spin" />
        ) : (
          <Trash2 size={9} />
        )}
      </button>
    </motion.div>
  );
}

// ============================================================
// Create Story Modal
// ============================================================
function CreateStoryModal({
  open,
  onClose,
  dealerUid,
  dealerName,
  dealerLogo,
  initialCategory,
}: {
  open: boolean;
  onClose: () => void;
  dealerUid: string;
  dealerName: string;
  dealerLogo?: string;
  initialCategory: StoryCategory;
}) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<StoryCategory>(initialCategory);
  const [photo, setPhoto] = useState<StoryPhoto | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const file = photo?.file ?? null;

  const show = (next: StoryPhoto | null) => {
    setPhoto(next);
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return next && URL.createObjectURL(next.file);
    });
  };
  const change = async (how: () => Promise<StoryPhoto | null>) => {
    setWorking(true);
    try {
      const next = await how();
      if (next) show(next);
    } catch (e) {
      console.error("dealer story photo failed", e);
      toast.error("تعذّر فتح الصورة للتعديل.");
    } finally {
      setWorking(false);
    }
  };
  const [caption, setCaption] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const v = await validateImageFile(f, { kind: "story", maxMB: 5 });
    if (!v.ok) {
      toast.error(v.error || "ملف غير صالح");
      return;
    }
    void change(() => newStoryPhoto(f));
  };

  const handleSubmit = async () => {
    if (!file) {
      toast.warning("اختاري صورة أولاً");
      return;
    }

    setSubmitting(true);
    try {
      // 1. رفع الصورة
      const upload = await uploadStoryImage(dealerUid, file);

      // 2. إنشاء وثيقة Firestore
      const now = Timestamp.now();
      const expiresAt = Timestamp.fromMillis(Date.now() + DEALER_STORY_TTL_MS);

      await addDoc(collection(db, "dealerStories"), {
        dealerUid,
        dealerName,
        dealerLogo: dealerLogo || null,
        category,
        mediaURL: upload.url,
        mediaType: "image",
        caption: caption.trim().slice(0, 200) || null,
        viewCount: 0,
        createdAt: serverTimestamp(),
        expiresAt,
      });

      toast.success("تمت إضافة القصة ✨");
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "فشلت الإضافة");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <>
      {/* خلفية معتمة تغطّي كل شيء (تخفي شريط التنقّل خلفها) */}
      <div
        className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-sm"
        onClick={submitting ? undefined : onClose}
      />

      {/*
        Mobile-first: Bottom Sheet يرتفع حتى 92vh ويُمرَّر بالكامل.
        Desktop (sm+): نافذة مركزية.
        z-[60] أعلى من شريط التنقّل (z-50) فلا يغطّي أي عنصر.
      */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        className="
          fixed inset-x-0 bottom-0 z-[60] mx-auto w-full max-w-md
          max-h-[92vh] overflow-hidden rounded-t-[28px]
          border border-slate-200 bg-white shadow-2xl
          dark:border-slate-800 dark:bg-slate-950
          sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2
          sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl
        "
        dir="rtl"
      >
        {/* رأس ثابت */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            إضافة قصة جديدة
          </h2>
          {!submitting && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* جسم قابل للتمرير + مساحة سفلية تتجاوز شريط التنقّل والـsafe-area */}
        <div
          className="overflow-y-auto px-5 pt-4"
          style={{
            maxHeight: "calc(92vh - 56px)",
            paddingBottom: "calc(120px + env(safe-area-inset-bottom))",
          }}
        >
          {/* Category selector */}
          <div>
            <label className="block text-xs font-black text-slate-700 dark:text-slate-300">
              التصنيف
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {STORY_CATEGORIES.map((cat) => {
                const isActive = category === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setCategory(cat.key)}
                    className={`
                      flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-[12px] font-black transition
                      ${isActive
                        ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                      }
                    `}
                  >
                    <span className="text-base">{cat.fallbackIcon}</span>
                    {cat.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Image picker — مساحة كبيرة وواضحة (≥ 200px) */}
          <div className="mt-4">
            <label className="block text-xs font-black text-slate-700 dark:text-slate-300">
              الصورة
            </label>
            {preview ? (
              <>
              <div className="relative mt-1.5 aspect-[9/16] w-full max-w-[240px] overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800">
                <Image
                  src={preview}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="240px"
                />
                <button
                  type="button"
                  disabled={working}
                  onClick={() => show(null)}
                  className="absolute top-1.5 left-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white"
                  aria-label="إزالة الصورة"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="mt-2 flex max-w-[360px] flex-wrap gap-2">
                {([
                  ["قص وتعديل", () => void change(() => editStoryPhoto(photo!))],
                  ["نص وملصقات", () => void change(() => decorateStoryPhoto(photo!))],
                  ["استبدال", () => fileRef.current?.click()],
                ] as const).map(([label, run]) => (
                  <button
                    key={label}
                    type="button"
                    disabled={working || submitting}
                    onClick={run}
                    className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-black text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    {label}
                  </button>
                ))}
              </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="
                  mt-1.5 flex min-h-[200px] w-full flex-col items-center
                  justify-center gap-2.5 rounded-2xl border-2 border-dashed
                  border-slate-300 bg-slate-50 text-slate-400 transition
                  hover:border-blue-500 hover:bg-blue-50/50 hover:text-blue-500
                  dark:border-slate-700 dark:bg-slate-900
                "
              >
                <ImagePlus size={40} strokeWidth={1.75} />
                <span className="text-sm font-black">اختاري صورة</span>
                <span className="text-[11px] font-bold text-slate-400">
                  JPG · PNG · WEBP — حتى 5MB
                </span>
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>

          {/* Caption */}
          <div className="mt-4">
            <label className="block text-xs font-black text-slate-700 dark:text-slate-300">
              وصف (اختياري)
            </label>
            <textarea
              rows={2}
              maxLength={200}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="وصف قصير للقصة..."
              className="
                mt-1.5 w-full resize-none rounded-2xl border border-slate-200
                bg-white px-3 py-2 text-sm outline-none
                focus:border-blue-500
                dark:border-slate-700 dark:bg-slate-900 dark:text-white
              "
            />
          </div>

          {/* Actions */}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="
                h-11 rounded-2xl border border-slate-200 px-4 text-xs
                font-black text-slate-700 hover:bg-slate-50
                dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800
                disabled:opacity-60
              "
            >
              إلغاء
            </button>
            <motion.button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || working || !file}
              whileTap={{ scale: 0.97 }}
              className="
                inline-flex h-11 items-center gap-1.5 rounded-2xl
                bg-blue-600 px-6 text-xs font-black text-white shadow-md
                transition hover:bg-blue-700 disabled:opacity-60
              "
            >
              {submitting ? (
                <>
                  <Loader2 size={12} className="animate-spin" />
                  جارٍ النشر...
                </>
              ) : (
                <>
                  <Plus size={12} />
                  نشر القصة
                </>
              )}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </>
  );
}
