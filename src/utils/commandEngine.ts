import type {
  AlarmItem,
  MemoryItem,
  NoteItem,
  PendingConfirmation,
  PriorityLevel,
  ReminderItem,
  TaskItem,
  TimerItem,
} from "../types/alone";

export interface ProductivityStoreSnapshot {
  tasks: TaskItem[];
  reminders: ReminderItem[];
  alarms: AlarmItem[];
  timers: TimerItem[];
  notes: NoteItem[];
  memories: MemoryItem[];
}

export interface ToolExecutionResult {
  toolResponse: Record<string, unknown>;
  logSummary: string;
  logStatus: "executed" | "awaiting_confirmation" | "blocked";
  nextSnapshot: ProductivityStoreSnapshot;
  pendingConfirmation?: PendingConfirmation;
  externalUrl?: string;
}

const SENSITIVE_SECRET_PATTERN =
  /\b(password|passcode|pin\s*code|secret\s*key|api\s*key|credit\s*card|cvv|ssn|private\s*key|otp)\b/i;

export function validateMemorySafety(key: string, value: string): {
  safe: boolean;
  reason?: string;
} {
  const combined = `${key} ${value}`.trim();
  if (!combined) {
    return { safe: false, reason: "Memory key and value cannot be empty." };
  }
  if (SENSITIVE_SECRET_PATTERN.test(combined)) {
    return {
      safe: false,
      reason:
        "For your security, ALONE cannot store passwords, PINs, API keys, or confidential credentials in Personal Memory.",
    };
  }
  return { safe: true };
}

export function stripWakePhrase(
  transcript: string,
  wakePhrase: "Hey ALONE" | "Hey JARVIS"
): { matchedWake: boolean; commandText: string } {
  const cleaned = transcript.trim();
  const patterns = [
    new RegExp(`^${wakePhrase.replace(/\s+/g, "\\s+")}[,:\\s-]*`, "i"),
    /^hey\s+(alone|jarvis)[,:\s-]*/i,
    /^(alone|jarvis)[,:\s-]+/i,
  ];
  for (const regex of patterns) {
    if (regex.test(cleaned)) {
      return {
        matchedWake: true,
        commandText: cleaned.replace(regex, "").trim(),
      };
    }
  }
  return { matchedWake: false, commandText: cleaned };
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function resolveAppAction(appName: string): {
  supportedInWeb: boolean;
  url?: string;
  androidPackage?: string;
  message: string;
} {
  const normalized = appName.trim().toLowerCase();
  if (normalized.includes("youtube")) {
    return {
      supportedInWeb: true,
      url: "https://www.youtube.com",
      androidPackage: "com.google.android.youtube",
      message: "Prepared YouTube launch (web URL ready; Android package com.google.android.youtube).",
    };
  }
  if (normalized.includes("maps") || normalized.includes("google maps")) {
    return {
      supportedInWeb: true,
      url: "https://maps.google.com",
      androidPackage: "com.google.android.apps.maps",
      message: "Prepared Google Maps launch (web URL ready; Android package com.google.android.apps.maps).",
    };
  }
  if (normalized.includes("browser") || normalized.includes("chrome")) {
    return {
      supportedInWeb: true,
      url: "https://www.google.com",
      androidPackage: "com.android.chrome",
      message: "Prepared browser launch.",
    };
  }
  if (
    normalized.includes("wifi") ||
    normalized.includes("wi-fi") ||
    normalized.includes("bluetooth") ||
    normalized.includes("mobile data")
  ) {
    return {
      supportedInWeb: false,
      message:
        "Android restricts direct toggling of Wi-Fi, Bluetooth, and mobile data by third-party apps. On Android, ALONE opens the system Settings Panel so you can toggle it directly.",
    };
  }
  if (normalized.includes("camera") || normalized.includes("settings")) {
    return {
      supportedInWeb: false,
      message: `${appName} requires native Android Intent execution (included in the Kotlin DeviceControlManager). Browsers cannot launch native device hardware settings directly.`,
    };
  }
  return {
    supportedInWeb: false,
    androidPackage: normalized.includes(".") ? normalized : undefined,
    message: `App launch for "${appName}" uses Android PackageManager.getLaunchIntentForPackage in the native Kotlin build.`,
  };
}

export function executeAssistantToolCall(
  name: string,
  args: Record<string, unknown>,
  snapshot: ProductivityStoreSnapshot,
  options: { memoryEnabled: boolean; now?: Date }
): ToolExecutionResult {
  const now = options.now ?? new Date();
  const makeId = (prefix: string) =>
    `${prefix}-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`;

  switch (name) {
    case "create_reminder": {
      const title = String(args.title ?? "").trim();
      const dueAtIso = String(args.dueAtIso ?? "").trim();
      if (!title || !dueAtIso) {
        return {
          toolResponse: { ok: false, error: "Both title and due time are required." },
          logSummary: "Reminder skipped: missing title or time",
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      const recurrenceRaw = String(args.recurrence ?? "none").toLowerCase();
      const recurrence: "none" | "daily" | "weekly" =
        recurrenceRaw === "daily" || recurrenceRaw === "weekly" ? recurrenceRaw : "none";

      const reminder: ReminderItem = {
        id: makeId("rem"),
        title,
        dueAtIso,
        recurrence,
        completed: false,
      };
      return {
        toolResponse: { ok: true, reminder },
        logSummary: `Created reminder "${title}" (${dueAtIso})`,
        logStatus: "executed",
        nextSnapshot: {
          ...snapshot,
          reminders: [reminder, ...snapshot.reminders],
        },
      };
    }

    case "create_alarm": {
      const time24 = String(args.time24 ?? "").trim();
      const label = String(args.label ?? "ALONE Alarm").trim() || "ALONE Alarm";
      if (!/^\d{1,2}:\d{2}$/.test(time24)) {
        return {
          toolResponse: { ok: false, error: "Alarm time must be in HH:MM 24-hour format." },
          logSummary: `Invalid alarm time "${time24}"`,
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      const alarm: AlarmItem = {
        id: makeId("alm"),
        time24,
        label,
        enabled: true,
      };
      return {
        toolResponse: { ok: true, alarm },
        logSummary: `Set alarm for ${time24} (${label})`,
        logStatus: "executed",
        nextSnapshot: {
          ...snapshot,
          alarms: [alarm, ...snapshot.alarms],
        },
      };
    }

    case "create_timer": {
      const durationSeconds = Number(args.durationSeconds ?? 0);
      const label = String(args.label ?? "Countdown Timer").trim() || "Countdown Timer";
      if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        return {
          toolResponse: { ok: false, error: "durationSeconds must be greater than zero." },
          logSummary: "Invalid timer duration",
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      const rounded = Math.round(durationSeconds);
      const timer: TimerItem = {
        id: makeId("tmr"),
        label,
        durationSeconds: rounded,
        remainingSeconds: rounded,
        running: true,
        completed: false,
      };
      return {
        toolResponse: { ok: true, timer, formatted: formatCountdown(rounded) },
        logSummary: `Started ${formatCountdown(rounded)} timer (${label})`,
        logStatus: "executed",
        nextSnapshot: {
          ...snapshot,
          timers: [timer, ...snapshot.timers],
        },
      };
    }

    case "create_task": {
      const title = String(args.title ?? "").trim();
      if (!title) {
        return {
          toolResponse: { ok: false, error: "Task title cannot be empty." },
          logSummary: "Task skipped: empty title",
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      const prRaw = String(args.priority ?? "medium").toLowerCase();
      const priority: PriorityLevel =
        prRaw === "high" || prRaw === "low" ? prRaw : "medium";
      const task: TaskItem = {
        id: makeId("tsk"),
        title,
        priority,
        completed: false,
        dueDate: args.dueDate ? String(args.dueDate) : undefined,
        createdAt: now.toISOString(),
      };
      return {
        toolResponse: { ok: true, task },
        logSummary: `Added ${priority}-priority task "${title}"`,
        logStatus: "executed",
        nextSnapshot: {
          ...snapshot,
          tasks: [task, ...snapshot.tasks],
        },
      };
    }

    case "complete_task": {
      const query = String(args.query ?? "").trim().toLowerCase();
      const match = snapshot.tasks.find(
        (t) => t.id.toLowerCase() === query || t.title.toLowerCase().includes(query)
      );
      if (!match) {
        return {
          toolResponse: { ok: false, error: `No task found matching "${args.query ?? ""}".` },
          logSummary: `Task not found: "${String(args.query ?? "")}"`,
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      return {
        toolResponse: { ok: true, completedTaskTitle: match.title },
        logSummary: `Completed task "${match.title}"`,
        logStatus: "executed",
        nextSnapshot: {
          ...snapshot,
          tasks: snapshot.tasks.map((t) =>
            t.id === match.id ? { ...t, completed: true } : t
          ),
        },
      };
    }

    case "get_tasks": {
      const status = String(args.status ?? "all").toLowerCase();
      const filtered = snapshot.tasks.filter((t) => {
        if (status === "pending") return !t.completed;
        if (status === "completed") return t.completed;
        return true;
      });
      return {
        toolResponse: { ok: true, count: filtered.length, tasks: filtered },
        logSummary: `Queried ${filtered.length} ${status} task(s)`,
        logStatus: "executed",
        nextSnapshot: snapshot,
      };
    }

    case "create_note": {
      const title = String(args.title ?? "").trim() || "Quick Note";
      const content = String(args.content ?? "").trim();
      const category = String(args.category ?? "General").trim() || "General";
      if (!content) {
        return {
          toolResponse: { ok: false, error: "Note content cannot be empty." },
          logSummary: "Note skipped: empty content",
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      const note: NoteItem = {
        id: makeId("nte"),
        title,
        content,
        category,
        updatedAt: now.toISOString(),
      };
      return {
        toolResponse: { ok: true, note },
        logSummary: `Saved note "${title}"`,
        logStatus: "executed",
        nextSnapshot: {
          ...snapshot,
          notes: [note, ...snapshot.notes],
        },
      };
    }

    case "get_current_time": {
      return {
        toolResponse: {
          ok: true,
          iso: now.toISOString(),
          localFormatted: now.toLocaleString("en-US", {
            weekday: "long",
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
        logSummary: "Checked local date and time",
        logStatus: "executed",
        nextSnapshot: snapshot,
      };
    }

    case "open_app": {
      const appName = String(args.appName ?? "").trim();
      const resolved = resolveAppAction(appName);
      return {
        toolResponse: { ok: resolved.supportedInWeb, ...resolved },
        logSummary: resolved.message,
        logStatus: resolved.supportedInWeb ? "executed" : "blocked",
        nextSnapshot: snapshot,
        externalUrl: resolved.url,
      };
    }

    case "open_maps": {
      const query = String(args.query ?? "").trim();
      const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
      return {
        toolResponse: { ok: true, url, query },
        logSummary: `Prepared Google Maps search for "${query}"`,
        logStatus: "executed",
        nextSnapshot: snapshot,
        externalUrl: url,
      };
    }

    case "open_dialer": {
      const phoneNumber = String(args.phoneNumber ?? "").trim();
      const contactName = String(args.contactName ?? "").trim();
      if (!phoneNumber) {
        return {
          toolResponse: { ok: false, error: "Phone number is required." },
          logSummary: "Dialer skipped: missing phone number",
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      return {
        toolResponse: {
          ok: true,
          requiresConfirmation: true,
          message: "Queued dialer confirmation card for user approval.",
        },
        logSummary: `Awaiting confirmation to dial ${contactName || phoneNumber}`,
        logStatus: "awaiting_confirmation",
        nextSnapshot: snapshot,
        pendingConfirmation: {
          id: makeId("cnf"),
          kind: "dialer",
          title: `Open Dialer for ${contactName || phoneNumber}`,
          detail: `Phone number: ${phoneNumber}. Confirm before launching tel: intent.`,
          payload: { phoneNumber, contactName },
        },
      };
    }

    case "prepare_message": {
      const recipient = String(args.recipient ?? "").trim();
      const body = String(args.body ?? "").trim();
      if (!recipient || !body) {
        return {
          toolResponse: { ok: false, error: "Both recipient and message body are required." },
          logSummary: "Message skipped: missing recipient or body",
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      return {
        toolResponse: {
          ok: true,
          requiresConfirmation: true,
          message: "Drafted SMS message awaiting user confirmation.",
        },
        logSummary: `Awaiting confirmation to send SMS to ${recipient}`,
        logStatus: "awaiting_confirmation",
        nextSnapshot: snapshot,
        pendingConfirmation: {
          id: makeId("cnf"),
          kind: "message",
          title: `Prepare SMS to ${recipient}`,
          detail: body,
          payload: { recipient, body },
        },
      };
    }

    case "request_save_memory": {
      if (!options.memoryEnabled) {
        return {
          toolResponse: { ok: false, error: "Personal Memory is currently disabled in Settings." },
          logSummary: "Memory blocked: disabled in Settings",
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      const key = String(args.key ?? "").trim();
      const value = String(args.value ?? "").trim();
      const categoryRaw = String(args.category ?? "preference").toLowerCase();
      const category: MemoryItem["category"] =
        categoryRaw === "study" || categoryRaw === "routine" || categoryRaw === "goal"
          ? categoryRaw
          : "preference";

      const safety = validateMemorySafety(key, value);
      if (!safety.safe) {
        return {
          toolResponse: { ok: false, error: safety.reason },
          logSummary: "Memory blocked by security filter",
          logStatus: "blocked",
          nextSnapshot: snapshot,
        };
      }
      return {
        toolResponse: {
          ok: true,
          requiresConfirmation: true,
          message: "Memory save proposal created for user approval.",
        },
        logSummary: `Awaiting approval to remember "${key}"`,
        logStatus: "awaiting_confirmation",
        nextSnapshot: snapshot,
        pendingConfirmation: {
          id: makeId("cnf"),
          kind: "memory",
          title: `Save Personal Memory: ${key}`,
          detail: value,
          payload: { key, value, category },
        },
      };
    }

    default:
      return {
        toolResponse: { ok: false, error: `Unknown tool: ${name}` },
        logSummary: `Unsupported tool "${name}"`,
        logStatus: "blocked",
        nextSnapshot: snapshot,
      };
  }
}
