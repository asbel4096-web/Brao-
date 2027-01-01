import { NO_EDIT, isNoEdit } from "@/lib/listing-image/core";
import { madeFrom, renderEdited } from "@/lib/listing-image/process";
import { KINDS, type MediaKind } from "./kinds";

/**
 * يفتح محرر الصور فوق أي صفحة ويعيد الملف الجاهز للرفع، أو null عند الإلغاء.
 * صورة سبق تعديلها تُفتح من أصلها بتعديلها المحفوظ.
 */
export async function editPhoto(file: File, kind: MediaKind): Promise<File | null> {
  const [{ createRoot }, { ImageEditor }] = await Promise.all([
    import("react-dom/client"),
    import("@/components/listing-images/image-editor"),
  ]);
  const known = madeFrom(file);
  const original = known?.original ?? file;
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  return new Promise((resolve) => {
    const close = (result: File | null) => {
      window.removeEventListener("popstate", cancel);
      root.unmount();
      host.remove();
      resolve(result);
    };
    const cancel = () => close(null);
    window.addEventListener("popstate", cancel);
    root.render(
      <ImageEditor
        file={original}
        kind={kind}
        initial={known?.edit ?? NO_EDIT}
        onClose={cancel}
        onSave={async (edit) => {
          const { locked, maxSide } = KINDS[kind];
          close(isNoEdit(edit) && !locked ? original : await renderEdited(original, edit, maxSide));
        }}
      />
    );
  });
}
