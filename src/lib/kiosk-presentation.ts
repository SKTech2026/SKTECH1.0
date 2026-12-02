export const CONFIRMATION_MS = 2_000;

export type KioskPresentation =
  | "ready"
  | "processing"
  | "success"
  | "duplicate"
  | "unsuccessful"
  | "connection-error"
  | "camera-unavailable";

export type KioskResult = Exclude<KioskPresentation, "ready" | "processing">;
export type KioskSnapshot = { state: KioskPresentation; eventId: string; action: "TIME_IN" | "TIME_OUT"; timestamp: string | null };

type Scheduler = { set(callback: () => void, delay: number): ReturnType<typeof setTimeout>; clear(id: ReturnType<typeof setTimeout>): void };

export function createKioskPresentation(
  onChange: (snapshot: KioskSnapshot) => void,
  scheduler: Scheduler = { set: (callback, delay) => setTimeout(callback, delay), clear: (id) => clearTimeout(id) },
) {
  let snapshot: KioskSnapshot = { state: "ready", eventId: "synthetic-event", action: "TIME_IN", timestamp: null };
  let confirmationTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const publish = () => { if (!disposed) onChange(snapshot); };
  const clearConfirmation = () => { if (confirmationTimer !== null) { scheduler.clear(confirmationTimer); confirmationTimer = null; } };
  const reset = () => { clearConfirmation(); snapshot = { ...snapshot, state: "ready", timestamp: null }; publish(); };
  return {
    getSnapshot: () => snapshot,
    start: () => {
      if (disposed || snapshot.state === "processing" || snapshot.state === "success" || !snapshot.eventId) return false;
      clearConfirmation(); snapshot = { ...snapshot, state: "processing", timestamp: null }; publish(); return true;
    },
    resolve: (result: KioskResult, timestamp = new Date().toISOString()) => {
      if (disposed || snapshot.state !== "processing") return false;
      snapshot = { ...snapshot, state: result, timestamp: result === "success" ? timestamp : null }; publish();
      if (result === "success") confirmationTimer = scheduler.set(reset, CONFIRMATION_MS);
      return true;
    },
    changeContext: (eventId: string, action: "TIME_IN" | "TIME_OUT") => {
      if (disposed) return;
      clearConfirmation(); snapshot = { state: "ready", eventId, action, timestamp: null }; publish();
    },
    reset,
    dispose: () => { clearConfirmation(); disposed = true; },
  };
}
