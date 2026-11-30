import assert from "node:assert/strict";
import test from "node:test";

import { buildKioskVerificationBody, classifyKioskFailure, eligibleKioskEvents } from "../src/lib/event-kiosk-request.ts";

const syntheticFrame = "data:image/jpeg;base64,c3ludGhldGlj";

test("kiosk sends the required event and TIME_IN without changing authorization", async () => {
  const requests = [];
  const mockFetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return Response.json({ success: true });
  };
  await mockFetch("/api/face/verify", {
    method: "POST",
    body: JSON.stringify(buildKioskVerificationBody("  synthetic-event  ", syntheticFrame, [syntheticFrame, syntheticFrame])),
  });
  assert.equal(requests[0].url, "/api/face/verify");
  assert.deepEqual(requests[0].body, {
    eventId: "synthetic-event", attendanceType: "TIME_IN", autoRecord: true,
    imageBase64: syntheticFrame, livenessFrames: [syntheticFrame, syntheticFrame],
  });
});

test("blank event cannot produce a verification request", () => {
  assert.throws(() => buildKioskVerificationBody(" ", syntheticFrame, []), /Select an event/);
});

test("kiosk supports time out and includes upcoming events beyond announcement labels", () => {
  assert.equal(buildKioskVerificationBody("sample-event", syntheticFrame, [], "TIME_OUT").attendanceType, "TIME_OUT");
  const now = new Date("2026-11-28T00:00:00.000Z");
  assert.deepEqual(eligibleKioskEvents([
    { id: "past", eventDate: "2026-11-27T00:00:00.000Z", announcementStatus: "ARCHIVED" },
    { id: "upcoming", eventDate: "2026-11-29T00:00:00.000Z", announcementStatus: "ARCHIVED" },
  ], now).map((event) => event.id), ["upcoming"]);
});

test("permanent request errors pause scanning while transient errors may retry", () => {
  assert.deepEqual(classifyKioskFailure(400, "eventId must be a string."), {
    kind: "validation", message: "eventId must be a string.",
  });
  assert.equal(classifyKioskFailure(403, "Forbidden.").kind, "validation");
  assert.equal(classifyKioskFailure(404, "Event not found.").kind, "validation");
  assert.equal(classifyKioskFailure(409, "No open Time In record exists.").kind, "validation");
  assert.equal(classifyKioskFailure(429).kind, "rate-limit");
  assert.equal(classifyKioskFailure(503).kind, "retry");
});
