import { isOptimizableSrc } from "../listing-image/core";

/** ما لا يمرّ بمولّد الأحجام (نسخه تبقى سنة في ذاكرته): الخاص، والقصص لأنها تنتهي. */
const NEVER = /\/o\/(stories|chat-media|private-docs|listing-video-review|users%2F[^%/?]+%2F(reports|part-searches))%2F/i;

/** للصورة المحفوظة في `src` نسخ بأحجام متعددة. */
export const hasSizes = (src: string): boolean => isOptimizableSrc(src) && !NEVER.test(src);
