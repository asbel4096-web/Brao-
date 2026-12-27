"use client";

import Image from "next/image";
import { useState } from "react";
import { chooseFit, isOptimizableSrc } from "@/lib/listing-image/core";

interface Props {
  src: string;
  alt: string;
  /** عرض الإطار ÷ ارتفاعه. */
  boxRatio?: number;
  sizes: string;
  priority?: boolean;
  /** "contain" لعرض الصورة كاملة دائماً (المعرض). */
  fit?: "auto" | "contain";
  /** أصناف إضافية للصورة الأمامية (حركة hover مثلاً). */
  className?: string;
  onLoad?: () => void;
}

/**
 * صورة تملأ إطاراً أبوه `relative overflow-hidden`: تُقصّ (cover) فقط إن كان
 * القص طفيفاً، وإلا تظهر كاملة فوق نسخة ضبابية منها (نفس أسلوب التطبيق).
 * النسختان بنفس الرابط فلا تحميل إضافي.
 */
export function SmartImage({
  src,
  alt,
  boxRatio = 4 / 3,
  sizes,
  priority = false,
  fit = "auto",
  className = "",
  onLoad,
}: Props) {
  const [natural, setNatural] = useState<{ src: string; fit: "cover" | "contain" } | null>(null);
  const current = natural?.src === src ? natural.fit : null;
  // أيقونات الموقع المحلية (البديل عند غياب الصور) لا تُقصّ ولا تحتاج خلفية.
  const local = src.startsWith("/");
  const resolved = local || fit === "contain" ? "contain" : current ?? "contain";
  const unoptimized = !isOptimizableSrc(src);
  const loading = priority ? undefined : "lazy";
  const needsBackdrop =
    !local && (current === "contain" || (fit === "contain" && current !== null));

  return (
    <>
      {needsBackdrop && (
        <>
          <Image
            src={src}
            alt=""
            aria-hidden="true"
            fill
            sizes={sizes}
            unoptimized={unoptimized}
            loading={loading}
            draggable={false}
            className="scale-110 object-cover blur-xl"
          />
          <span aria-hidden="true" className="absolute inset-0 bg-slate-900/20" />
        </>
      )}
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        loading={loading}
        unoptimized={unoptimized}
        draggable={false}
        onLoad={(e) => {
          const img = e.currentTarget;
          setNatural({
            src,
            fit: chooseFit(img.naturalWidth, img.naturalHeight, boxRatio),
          });
          onLoad?.();
        }}
        className={`${resolved === "cover" ? "object-cover" : "object-contain"} ${className}`}
      />
    </>
  );
}
