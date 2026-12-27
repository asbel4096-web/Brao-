"use client";

import { useEffect, useState } from "react";
import type { PhotoEdit } from "@/lib/listing-image/core";
import { renderPhoto } from "@/lib/listing-image/process";
import { SmartImage } from "./smart-image";

/** معاينة ملف محلي (مع تعديله المحفوظ إن وُجد) داخل إطار. */
export function PhotoThumb({
  file,
  edit,
  alt,
  boxRatio = 1,
  sizes = "160px",
}: {
  file: File;
  edit?: PhotoEdit;
  alt: string;
  boxRatio?: number;
  sizes?: string;
}) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    let alive = true;
    let made = "";
    const show = (blob: Blob) => {
      if (!alive) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    };
    if (edit) {
      renderPhoto(file, file.name, edit, { stamp: false, maxSide: 640 })
        .then(show)
        .catch(() => show(file));
    } else {
      show(file);
    }
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [file, edit]);

  return url ? <SmartImage src={url} alt={alt} boxRatio={boxRatio} sizes={sizes} priority /> : null;
}
