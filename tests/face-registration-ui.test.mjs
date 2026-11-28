import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();
const shared = readFileSync(join(root, "src/app/dashboard/official/facial-registration/registration-client.tsx"), "utf8");
const mobile = readFileSync(join(root, "src/app/mobile/official/facial-registration/page.tsx"), "utf8");
const wizard = readFileSync(join(root, "src/components/admission/SKOfficialAdmissionWizard.tsx"), "utf8");

test("mobile and dashboard use the same face registration interface", () => {
  assert.match(mobile, /dashboard\/official\/facial-registration\/registration-client/);
  assert.match(shared, /min-h-\[100dvh\]/);
  assert.match(shared, /lg:grid-cols-/);
  assert.match(shared, /safe-area-inset-bottom/);
});

test("face capture waits for consent and offers review and recovery", () => {
  assert.match(shared, /if \(!consent\) return/);
  assert.match(shared, /disabled=\{busy \|\| !consent\}/);
  assert.match(shared, /Retake capture/);
  assert.match(shared, /Discard capture/);
  assert.match(shared, /role="status" aria-live="polite"/);
  assert.match(wizard, /if \(!cameraConsent\) return/);
  assert.match(wizard, /role="alert"/);
});

test("late camera requests and navigation cannot leave a live stream", () => {
  assert.match(shared, /request !== requestRef\.current/);
  assert.match(shared, /stream\.getTracks\(\)\.forEach\(\(track\) => track\.stop\(\)\)/);
  assert.match(wizard, /request !== cameraRequestRef\.current/);
  assert.match(wizard, /if \(step !== 3\)/);
});
