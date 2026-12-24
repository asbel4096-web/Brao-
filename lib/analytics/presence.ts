import { getApp } from "firebase/app";
import {
  getDatabase, goOffline, goOnline, onDisconnect, onValue, push, ref, serverTimestamp, set,
} from "firebase/database";
import type { PresencePort } from "./presence-controller";

export function firebasePresencePort(databaseUrl: string): PresencePort {
  const db = getDatabase(getApp(), databaseUrl);
  return {
    onConnected: (listener) => onValue(ref(db, ".info/connected"), (s) => listener(s.val() === true)),
    add: async (uid) => {
      const connection = push(ref(db, `presence/${uid}`));
      // الإزالة تُسجَّل قبل الكتابة، فلا يبقى اتصال معلّق.
      await onDisconnect(connection).remove();
      await set(connection, { platform: "web", startedAt: serverTimestamp() });
    },
    goOnline: () => goOnline(db),
    goOffline: () => goOffline(db),
  };
}
