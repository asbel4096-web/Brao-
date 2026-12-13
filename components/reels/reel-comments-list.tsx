"use client";

import { useCallback, useEffect, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "@/lib/firebase";
import { Avatar } from "@/components/community/post-card";
import { timeAgo } from "@/lib/utils";
import { visibleComments } from "@/lib/reels/watch";

interface CommentView {
  commentId: string;
  parentId: string | null;
  author: { uid: string; name: string; photoURL: string | null; verified: boolean } | null;
  replyTo: { uid: string; name: string } | null;
  text: string;
  createdAt: number;
  likeCount: number;
  replyCount: number;
  hidden: boolean;
}

interface CommentsPage {
  comments: CommentView[];
  nextCursor: string | null;
  total: number;
  allowComments: boolean;
  disabled?: true;
}

function fetchComments(input: { reelId: string; parentId?: string; cursor?: string }) {
  return httpsCallable<typeof input, CommentsPage>(
    getFunctions(auth.app, "us-central1"),
    "reelsComments"
  )(input).then((r) => r.data);
}

interface Thread {
  items: CommentView[];
  next: string | null;
  open: boolean;
  busy: boolean;
}

function CommentRow({ c, small }: { c: CommentView; small?: boolean }) {
  const name = c.author?.name ?? "حساب غير متاح";
  return (
    <div className="flex gap-2.5">
      <Avatar name={name} url={c.author?.photoURL ?? undefined} size={small ? 28 : 36} />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className="font-bold text-slate-900 dark:text-slate-100">{name}</span>{" "}
          <span className="text-xs text-slate-500">{timeAgo(c.createdAt)}</span>
        </p>
        <p className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-300">
          {c.replyTo && <span className="font-bold text-brand-600">@{c.replyTo.name} </span>}
          {c.text}
        </p>
      </div>
    </div>
  );
}

/** قائمة تعليقات للقراءة فقط: بلا إعجاب ولا رد ولا إشراف. */
export function ReelCommentsList({
  reelId,
  onTotal,
}: {
  reelId: string;
  onTotal?: (total: number) => void;
}) {
  const [items, setItems] = useState<CommentView[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [off, setOff] = useState(false);
  const [moreBusy, setMoreBusy] = useState(false);
  const [threads, setThreads] = useState<Record<string, Thread>>({});

  useEffect(() => {
    let alive = true;
    fetchComments({ reelId })
      .then((p) => {
        if (!alive) return;
        if (p.disabled || p.allowComments === false) {
          setOff(true);
          return;
        }
        setItems(visibleComments(p.comments));
        setNext(p.nextCursor);
        setTotal(p.total);
        onTotal?.(p.total);
      })
      .catch(() => undefined); // الفيديو والتفاصيل تبقى؛ المنطقة بلا قائمة.
    return () => {
      alive = false;
    };
  }, [reelId, onTotal]);

  const loadMore = useCallback(async () => {
    if (!next || moreBusy) return;
    setMoreBusy(true);
    try {
      const p = await fetchComments({ reelId, cursor: next });
      setItems((cur) => [...cur, ...visibleComments(p.comments)]);
      setNext(p.nextCursor);
    } catch {
      // يبقى الزر ليُعاد الضغط.
    } finally {
      setMoreBusy(false);
    }
  }, [reelId, next, moreBusy]);

  const loadReplies = useCallback(
    async (parentId: string) => {
      const t = threads[parentId];
      if (t?.busy) return;
      setThreads((m) => ({
        ...m,
        [parentId]: { items: t?.items ?? [], next: t?.next ?? null, open: true, busy: true },
      }));
      try {
        const p = await fetchComments({ reelId, parentId, cursor: t?.next ?? undefined });
        setThreads((m) => ({
          ...m,
          [parentId]: {
            items: [...(m[parentId]?.items ?? []), ...visibleComments(p.comments)],
            next: p.nextCursor,
            open: true,
            busy: false,
          },
        }));
      } catch {
        setThreads((m) => ({
          ...m,
          [parentId]: { items: m[parentId]?.items ?? [], next: t?.next ?? null, open: false, busy: false },
        }));
      }
    },
    [reelId, threads]
  );

  if (off || total === null) return null;

  const linkBtn = "text-xs font-bold text-brand-600 hover:underline disabled:opacity-60";

  return (
    <section className="space-y-4">
      <h2 className="text-base font-black text-slate-900 dark:text-slate-100">التعليقات ({total})</h2>
      <p className="text-sm text-slate-500">للإعجاب والتعليق: افتح التطبيق</p>
      <ul className="space-y-4">
        {items.map((c) => {
          const t = threads[c.commentId];
          const more = t && t.items.length > 0 ? t.next : c.replyCount > 0 ? "start" : null;
          return (
            <li key={c.commentId} className="space-y-2">
              <CommentRow c={c} />
              {t && t.items.length > 0 && (
                <ul className="space-y-3 pe-0 ps-10">
                  {t.items.map((r) => (
                    <li key={r.commentId}>
                      <CommentRow c={r} small />
                    </li>
                  ))}
                </ul>
              )}
              {more && (
                <button
                  type="button"
                  disabled={t?.busy}
                  onClick={() => loadReplies(c.commentId)}
                  className={`${linkBtn} ps-10`}
                >
                  {t && t.items.length > 0 ? "عرض المزيد" : `عرض الردود (${c.replyCount})`}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {next && (
        <button type="button" disabled={moreBusy} onClick={loadMore} className={linkBtn}>
          عرض المزيد
        </button>
      )}
    </section>
  );
}
