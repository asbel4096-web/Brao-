import { NO_EDIT, isNoEdit } from "@/lib/listing-image/core";
import { madeFrom, renderEdited } from "@/lib/listing-image/process";
import { KINDS, type MediaKind } from "./kinds";
import { openOverlay } from "./overlay";

/**
 * يفتح محرر الصور فوق أي صفحة ويعيد الملف الجاهز للرفع، أو null عند الإلغاء.
 * صورة سبق تعديلها تُفتح من أصلها بتعديلها المحفوظ.
 */
export async function editPhoto(file: File, kind: MediaKind): Promise<File | null> {
  const { ImageEditor } = await import("@/components/listing-images/image-editor");
  const known = madeFrom(file);
  const original = known?.original ?? file;
  return openOverlay<File>((close) => (
    <ImageEditor
      file={original}
      kind={kind}
      initial={known?.edit ?? NO_EDIT}
      onClose={() => close(null)}
      onSave={async (edit) => {
        const { locked, maxSide } = KINDS[kind];
        close(isNoEdit(edit) && !locked ? original : await renderEdited(original, edit, maxSide));
      }}
    />
  ));
}
