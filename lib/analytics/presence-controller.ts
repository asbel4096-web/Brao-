/** منطق الحضور المستقل عن Firebase (يطابق PresenceService في التطبيق). */
export interface PresencePort {
  onConnected(listener: (connected: boolean) => void): () => void;
  add(uid: string): Promise<void>;
  goOnline(): void;
  goOffline(): void;
}

export function createPresence(port: PresencePort) {
  let current: string | null = null;
  let unsubscribe: (() => void) | null = null;

  function stop() {
    if (current === null) return;
    unsubscribe?.();
    unsubscribe = null;
    current = null;
    port.goOffline();
  }

  function start(uid: string) {
    if (current === uid) return;
    stop();
    current = uid;
    port.goOnline();
    unsubscribe = port.onConnected((connected) => {
      if (connected) void port.add(uid).catch(() => {});
    });
  }

  return { start, stop };
}
