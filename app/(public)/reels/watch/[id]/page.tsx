"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { auth, db } from "@/lib/firebase";
import { isReelId, isWatchable, type WatchItem } from "@/lib/reels/watch";
import { ReelWatchView } from "@/components/reels/reel-watch-view";
import { ReelUnavailable } from "@/components/reels/reel-unavailable";

type Playback = NonNullable<WatchItem["playback"]>;
type State = { kind: "loading" } | { kind: "unavailable" } | { kind: "ready"; item: WatchItem; playback: Playback };

async function getReel(reelId: string): Promise<WatchItem> {
  const r = await httpsCallable<{ reelId: string }, WatchItem>(
    getFunctions(auth.app, "us-central1"),
    "reelsGet"
  )({ reelId });
  return r.data;
}

/** صفحة مشاهدة ريلز للقراءة فقط: لا كتابة هنا؛ الإعجاب والتعليق من التطبيق. */
export default function ReelWatchPage() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (!isReelId(id)) {
      setState({ kind: "unavailable" });
      return;
    }
    let alive = true;
    (async () => {
      try {
        const flag = await getDoc(doc(db, "featureFlags", "reels"));
        if (flag.data()?.enabled !== true) throw new Error("off");
        const item = await getReel(id);
        if (!isWatchable(item) || !item.playback) throw new Error("unwatchable");
        if (alive) setState({ kind: "ready", item, playback: item.playback });
      } catch {
        if (alive) setState({ kind: "unavailable" });
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  const onRefresh = useCallback(async (): Promise<Playback | null> => {
    const item = await getReel(id);
    return isWatchable(item) ? item.playback : null;
  }, [id]);

  if (state.kind === "loading") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      </div>
    );
  }
  if (state.kind === "unavailable") return <ReelUnavailable />;
  return <ReelWatchView item={state.item} playback={state.playback} onRefresh={onRefresh} />;
}
