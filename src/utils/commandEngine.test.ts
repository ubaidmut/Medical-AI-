import test from "node:test";
import assert from "node:assert/strict";
import {
  executeAssistantToolCall,
  formatCountdown,
  resolveAppAction,
  stripWakePhrase,
  validateMemorySafety,
  type ProductivityStoreSnapshot,
} from "./commandEngine";
import { base64ToFloat32Pcm, float32ToInt16Base64 } from "./pcmAudio";

function makeSnapshot(): ProductivityStoreSnapshot {
  return {
    tasks: [
      {
        id: "t1",
        title: "Revise Physiology",
        priority: "high",
        completed: false,
        createdAt: "2026-12-08T10:00:00Z",
      },
    ],
    reminders: [],
    alarms: [],
    timers: [],
    notes: [],
    memories: [],
  };
}

test("stripWakePhrase extracts commands after configured wake phrase", () => {
  assert.deepEqual(stripWakePhrase("Hey ALONE, open YouTube", "Hey ALONE"), {
    matchedWake: true,
    commandText: "open YouTube",
  });
  assert.deepEqual(stripWakePhrase("Hey JARVIS: set a 10 minute timer", "Hey JARVIS"), {
    matchedWake: true,
    commandText: "set a 10 minute timer",
  });
  assert.deepEqual(stripWakePhrase("What are my tasks today?", "Hey ALONE"), {
    matchedWake: false,
    commandText: "What are my tasks today?",
  });
});

test("validateMemorySafety rejects passwords, API keys, and sensitive credentials", () => {
  assert.equal(validateMemorySafety("Wifi Password", "secret123").safe, false);
  assert.equal(validateMemorySafety("API Key", "AIzaSyExample").safe, false);
  assert.equal(validateMemorySafety("Study Goal", "Finish Upper Limb Anatomy by Friday").safe, true);
});

test("executeAssistantToolCall creates reminders, timers, and completes tasks safely", () => {
  const initial = makeSnapshot();
  const remResult = executeAssistantToolCall(
    "create_reminder",
    { title: "Revise brachial plexus", dueAtIso: "2026-12-08T19:00" },
    initial,
    { memoryEnabled: true, now: new Date("2026-12-08T12:00:00Z") }
  );
  assert.equal(remResult.logStatus, "executed");
  assert.equal(remResult.nextSnapshot.reminders.length, 1);
  assert.equal(remResult.nextSnapshot.reminders[0].title, "Revise brachial plexus");

  const tmrResult = executeAssistantToolCall(
    "create_timer",
    { durationSeconds: 1800, label: "Study Sprint" },
    remResult.nextSnapshot,
    { memoryEnabled: true }
  );
  assert.equal(tmrResult.logStatus, "executed");
  assert.equal(tmrResult.nextSnapshot.timers.length, 1);
  assert.equal(tmrResult.nextSnapshot.timers[0].remainingSeconds, 1800);

  const doneResult = executeAssistantToolCall(
    "complete_task",
    { query: "physiology" },
    tmrResult.nextSnapshot,
    { memoryEnabled: true }
  );
  assert.equal(doneResult.logStatus, "executed");
  assert.equal(doneResult.nextSnapshot.tasks[0].completed, true);
});

test("sensitive actions (dialer, SMS, memory) require user confirmation", () => {
  const initial = makeSnapshot();
  const sms = executeAssistantToolCall(
    "prepare_message",
    { recipient: "Hamza", body: "Ready for anatomy group study at 6 PM?" },
    initial,
    { memoryEnabled: true }
  );
  assert.equal(sms.logStatus, "awaiting_confirmation");
  assert.equal(sms.pendingConfirmation?.kind, "message");

  const dial = executeAssistantToolCall(
    "open_dialer",
    { phoneNumber: "+923001234567", contactName: "Dr. Ali" },
    initial,
    { memoryEnabled: true }
  );
  assert.equal(dial.logStatus, "awaiting_confirmation");
  assert.equal(dial.pendingConfirmation?.kind, "dialer");

  const memBlocked = executeAssistantToolCall(
    "request_save_memory",
    { key: "Preferred Study Time", value: "6 AM" },
    initial,
    { memoryEnabled: false }
  );
  assert.equal(memBlocked.logStatus, "blocked");
});

test("resolveAppAction respects Android system restrictions", () => {
  const yt = resolveAppAction("YouTube");
  assert.equal(yt.supportedInWeb, true);
  assert.equal(yt.url, "https://www.youtube.com");

  const wifi = resolveAppAction("Wi-Fi");
  assert.equal(wifi.supportedInWeb, false);
  assert.match(wifi.message, /Settings Panel/i);
});

test("formatCountdown and PCM audio roundtrip stay accurate", () => {
  assert.equal(formatCountdown(95), "01:35");
  assert.equal(formatCountdown(3665), "01:01:05");

  const samples = new Float32Array([0, 0.5, -0.5, 0.25, -0.25]);
  const b64 = float32ToInt16Base64(samples);
  const decoded = base64ToFloat32Pcm(b64);
  assert.equal(decoded.length, samples.length);
  assert.ok(Math.abs(decoded[1] - 0.5) < 0.001);
  assert.ok(Math.abs(decoded[2] + 0.5) < 0.001);
});
