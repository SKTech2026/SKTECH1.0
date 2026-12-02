import assert from "node:assert/strict";
import test from "node:test";
import { CONFIRMATION_MS, createKioskPresentation } from "../src/lib/kiosk-presentation.ts";

function harness() {
  let time = 0;
  let nextId = 1;
  const pending = new Map();
  const history = [];
  const scheduler = { set(callback, delay) { const id = nextId++; pending.set(id, { callback, at: time + delay }); return id; }, clear(id) { pending.delete(id); } };
  const kiosk = createKioskPresentation((snapshot) => history.push({ ...snapshot }), scheduler);
  return { kiosk, history, pending, advance(ms) { time += ms; for (const [id, task] of [...pending]) { if (task.at <= time) { pending.delete(id); task.callback(); } } } };
}

test("ready moves to processing and blocks repeated submissions", () => {
  const { kiosk } = harness();
  assert.equal(kiosk.start(), true);
  assert.equal(kiosk.start(), false);
  assert.equal(kiosk.getSnapshot().state, "processing");
});

test("successful confirmation resets after exactly two seconds", () => {
  const { kiosk, advance } = harness();
  kiosk.start();
  assert.equal(kiosk.resolve("success", "2026-12-03T04:00:00.000Z"), true);
  assert.equal(kiosk.getSnapshot().timestamp, "2026-12-03T04:00:00.000Z");
  assert.equal(kiosk.start(), false);
  advance(CONFIRMATION_MS - 1);
  assert.equal(kiosk.getSnapshot().state, "success");
  advance(1);
  assert.equal(kiosk.getSnapshot().state, "ready");
  assert.equal(kiosk.getSnapshot().timestamp, null);
});

test("duplicate, unsuccessful, network and camera results never show success", () => {
  for (const result of ["duplicate", "unsuccessful", "connection-error", "camera-unavailable"]) {
    const { kiosk, pending } = harness();
    kiosk.start();
    assert.equal(kiosk.resolve(result), true);
    assert.equal(kiosk.getSnapshot().state, result);
    assert.equal(kiosk.getSnapshot().timestamp, null);
    assert.equal(pending.size, 0);
  }
});

test("event or action changes and disposal cancel confirmation timers", () => {
  const { kiosk, pending, advance } = harness();
  kiosk.start(); kiosk.resolve("success");
  kiosk.changeContext("other-event", "TIME_OUT");
  assert.equal(pending.size, 0);
  assert.deepEqual(kiosk.getSnapshot(), { state: "ready", eventId: "other-event", action: "TIME_OUT", timestamp: null });
  advance(CONFIRMATION_MS);
  assert.equal(kiosk.getSnapshot().state, "ready");
  kiosk.start(); kiosk.resolve("success"); kiosk.dispose();
  assert.equal(pending.size, 0);
});

test("stale results are ignored after context changes", () => {
  const { kiosk } = harness();
  kiosk.start(); kiosk.changeContext("other-event", "TIME_OUT");
  assert.equal(kiosk.resolve("success"), false);
  assert.equal(kiosk.getSnapshot().state, "ready");
});
