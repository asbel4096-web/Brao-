"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Eye, Heart, MessageCircle } from "lucide-react";
import { Avatar } from "@/components/community/post-card";
import type { WatchItem } from "@/lib/reels/watch";
import { ReelVideo } from "./reel-video";
import { ReelCommentsList } from "./reel-comments-list";
import { OpenInAppButton } from "./open-in-app-button";

type Playback = NonNullable<WatchItem["playback"]>;

/** العرض الكامل: الفيديو أولاً على الهاتف، وبجانب التفاصيل على الحاسوب. */
export function ReelWatchView({
  item,
  playback,
  onRefresh,
}: {
  item: WatchItem;
  playback: Playback;
  onRefresh: () => Promise<Playback | null>;
}) {
  const [commentTotal, setCommentTotal] = useState<number | null>(null);
  const onTotal = useCallback((n: number) => setCommentTotal(n), []);
  const comments = commentTotal ?? item.counts.comments;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <ReelVideo playback={playback} onRefresh={onRefresh} />
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <Avatar name={item.owner.name} url={item.owner.photoURL ?? undefined} size={44} />
          <p className="font-black text-slate-900 dark:text-slate-100">{item.owner.name}</p>
        </div>
        {item.caption && (
          <p className="whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">{item.caption}</p>
        )}
        <div className="flex items-center gap-5 text-sm font-bold text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Heart className="h-4 w-4" />
            {item.counts.likes}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MessageCircle className="h-4 w-4" />
            {comments}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Eye className="h-4 w-4" />
            {item.counts.views}
          </span>
        </div>
        {item.listing && (
          <Link
            href={`/listings/${item.listing.id}`}
            className="inline-flex w-full items-center justify-center rounded-xl border border-brand-600 px-4 py-2.5 text-sm font-bold text-brand-700 hover:bg-brand-50 dark:text-brand-300"
          >
            عرض السيارة
          </Link>
        )}
        <OpenInAppButton reelId={item.reelId} />
        <p className="text-sm text-slate-500">للإعجاب والتعليق: افتح التطبيق</p>
        <ReelCommentsList reelId={item.reelId} onTotal={onTotal} />
      </div>
    </div>
  );
}
