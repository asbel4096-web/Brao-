import Image, { type ImageProps } from "next/image";
import { hasSizes } from "@/lib/media/sized";

interface Props extends Omit<ImageProps, "src" | "width" | "height" | "fill" | "sizes" | "unoptimized"> {
  src: string;
  /** عرض مكانها: رقم بالبكسل، أو قيمة sizes حين يتغير مع الشاشة. */
  size: number | string;
}

/** بديل مباشر لـ <img> لصورة محفوظة: يُنزَّل منها حجم مكانها. القياس على الشاشة تحدده الأصناف. */
export function Photo({ src, size, alt, ...rest }: Props) {
  const side = typeof size === "number" ? size : 640;
  return (
    <Image {...rest} src={src} alt={alt} width={side} height={side} sizes={typeof size === "string" ? size : undefined} unoptimized={!hasSizes(src)} />
  );
}
