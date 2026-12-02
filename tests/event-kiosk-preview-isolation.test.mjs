import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../src/app/dashboard/staff/event-kiosk/page.tsx", import.meta.url), "utf8");
const preview = readFileSync(new URL("../src/app/dashboard/staff/event-kiosk/mock-preview.tsx", import.meta.url), "utf8");

test("mock kiosk is staff-authenticated and separate from the live kiosk", () => {
  assert.match(page, /requireRole\(session, \[Role\.STAFF\]\)/);
  assert.match(page, /params\?\.preview === "mock"\) return <EventKioskMockPreview \/>/);
  assert.match(page, /return <EventKioskClient \/>/);
});

test("mock kiosk has no device or attendance request path", () => {
  for (const capability of ["fetch(", "getUserMedia", "geolocation", "mediaDevices", "/api/", "EventKioskClient"]) {
    assert.equal(preview.includes(capability), false, `${capability} must be absent from the preview component`);
  }
  assert.match(preview, /SYNTHETIC CAMERA FEED/);
  assert.match(preview, /disabled/);
  assert.match(preview, /\/dashboard\/staff\/id-scanning/);
  assert.match(preview, /changeContext/);
  assert.match(preview, /processingTimerRef\.current\) clearTimeout/);
});
