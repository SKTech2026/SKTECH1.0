export type KioskFailure = { kind: "validation" | "rate-limit" | "retry"; message: string };

export function buildKioskVerificationBody(eventId: string, imageBase64: string, livenessFrames: string[], attendanceType: "TIME_IN" | "TIME_OUT" = "TIME_IN") {
  const selectedEventId = eventId.trim();
  if (!selectedEventId) throw new Error("Select an event before scanning.");
  return { imageBase64, livenessFrames, eventId: selectedEventId, attendanceType, autoRecord: true };
}

export function eligibleKioskEvents<T extends { eventDate: string }>(events: T[], now = new Date()): T[] {
  return events.filter((event) => new Date(event.eventDate).getTime() >= now.getTime());
}

export function classifyKioskFailure(status: number, error?: string): KioskFailure {
  if (status === 429) return { kind: "rate-limit", message: "Too many requests. Auto scan will retry in about one minute." };
  if (status >= 400 && status < 500) return { kind: "validation", message: error || "Check the selected event and your access, then restart scanning." };
  return { kind: "retry", message: error || "Verification is temporarily unavailable. Auto scan will retry." };
}
