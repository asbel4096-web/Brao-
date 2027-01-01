import { NO_EDIT, withRatio } from "@/lib/listing-image/core";
import { burnPhoto, loadPhoto, madeFrom, releasePhoto, renderEdited } from "@/lib/listing-image/process";
import { editPhoto } from "./edit-photo";
import { resolveKind } from "./kinds";
import { openOverlay } from "./overlay";
import { reportMedia } from "./report";
import { mediaRatios, photoLimits } from "./settings";
import { drawItems, type StoryItem } from "./story-items";

/** صورة قصة: `file` ما يُنشر، و`base` الصورة المقصوصة قبل النص والملصقات. */
export interface StoryPhoto {
  file: File;
  /** null: تعذّر القص، فتُنشر الصورة كما اختيرت. */
  base: File | null;
  items: StoryItem[];
}

async function shape(file: File): Promise<File> {
  const { ratio } = resolveKind("story", await mediaRatios());
  const source = await loadPhoto(file);
  const { width, height } = source;
  releasePhoto(source);
  return renderEdited(file, withRatio(NO_EDIT, ratio, width, height), "story");
}

/** يقص الصورة إلى شكل القصة تلقائياً من وسطها. */
export async function newStoryPhoto(file: File): Promise<StoryPhoto> {
  try {
    const base = await shape(file);
    return { file: base, base, items: [] };
  } catch (e) {
    console.error("story photo not cropped", e);
    reportMedia("story", "image", "process", "compress", file);
    return { file, base: null, items: [] };
  }
}

/** الملف الأصلي الذي اختاره المستخدم. */
export const storyOriginal = (p: StoryPhoto): File => madeFrom(p.base ?? p.file)?.original ?? p.file;

const withItems = async (base: File, items: StoryItem[]): Promise<StoryPhoto> => ({
  base,
  items,
  file: items.length ? await burnPhoto(base, (ctx, w, h) => drawItems(ctx, w, h, items), (await photoLimits("story")).quality) : base,
});

/** قص وتعديل؛ النص والملصقات تبقى. null عند الإلغاء. */
export async function editStoryPhoto(p: StoryPhoto): Promise<StoryPhoto | null> {
  const base = await editPhoto(p.base ?? p.file, "story");
  return base && withItems(base, p.items);
}

/** نص وملصقات وموقع. null عند الإلغاء. */
export async function decorateStoryPhoto(p: StoryPhoto, city?: string): Promise<StoryPhoto | null> {
  const base = p.base ?? (await shape(p.file));
  const { StoryDecorator } = await import("@/components/media/story-decorator");
  return openOverlay<StoryPhoto>((close) => (
    <StoryDecorator
      photo={base}
      initial={p.items}
      city={city}
      onClose={() => close(null)}
      onSave={async (items) => close(await withItems(base, items))}
    />
  ));
}
