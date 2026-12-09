import type {
  AlarmItem,
  AssistantSettings,
  ChatMessage,
  MedicalSubjectProgress,
  MemoryItem,
  NoteItem,
  ReminderItem,
  TaskItem,
  TimerItem,
} from "../types/alone";

const STORAGE_KEY = "alone_assistant_state_v1";

export interface PersistedAppState {
  settings: AssistantSettings;
  tasks: TaskItem[];
  reminders: ReminderItem[];
  alarms: AlarmItem[];
  timers: TimerItem[];
  notes: NoteItem[];
  memories: MemoryItem[];
  chatHistory: ChatMessage[];
  medicalProgress: MedicalSubjectProgress[];
}

export function createSeedState(): PersistedAppState {
  const today = new Date();
  const yyyyMmDd = today.toISOString().slice(0, 10);

  return {
    settings: {
      assistantName: "ALONE",
      wakePhrase: "Hey ALONE",
      voiceGender: "any",
      liveVoiceName: "Charon",
      speechRate: 1.0,
      speechPitch: 1.0,
      voiceLanguage: "auto",
      responseLanguage: "auto",
      theme: "dark",
      notificationsEnabled: true,
      memoryEnabled: true,
      webSearchEnabled: true,
      autoSpeakResponses: false,
      aiModelLabel: "Gemini 4 Hydrogen",
    },
    tasks: [
      {
        id: "tsk-seed-1",
        title: "Revise Brachial Plexus roots, trunks, and cord lesions",
        priority: "high",
        completed: false,
        dueDate: yyyyMmDd,
        createdAt: today.toISOString(),
      },
      {
        id: "tsk-seed-2",
        title: "Complete Cardiac Cycle pressure-volume loop review",
        priority: "high",
        completed: false,
        dueDate: yyyyMmDd,
        createdAt: today.toISOString(),
      },
      {
        id: "tsk-seed-3",
        title: "Practice 20 Pharmacology autonomic nervous system MCQs",
        priority: "medium",
        completed: true,
        dueDate: yyyyMmDd,
        createdAt: today.toISOString(),
      },
    ],
    reminders: [
      {
        id: "rem-seed-1",
        title: "Evening Anatomy high-yield flashcard sprint",
        dueAtIso: `${yyyyMmDd}T19:00`,
        recurrence: "daily",
        completed: false,
      },
      {
        id: "rem-seed-2",
        title: "Clinical Biochemistry glycolysis rate-limiting enzymes",
        dueAtIso: `${yyyyMmDd}T21:00`,
        recurrence: "none",
        completed: false,
      },
    ],
    alarms: [
      {
        id: "alm-seed-1",
        time24: "06:00",
        label: "Morning MBBS Revision Block",
        enabled: true,
      },
    ],
    timers: [
      {
        id: "tmr-seed-1",
        label: "Pomodoro Focus Block",
        durationSeconds: 1500,
        remainingSeconds: 1500,
        running: false,
        completed: false,
      },
    ],
    notes: [
      {
        id: "nte-seed-1",
        title: "Erb-Duchenne vs Klumpke Palsy",
        content:
          "Erb palsy (C5-C6 upper trunk): Waiter's tip deformity due to loss of abductors/external rotators of shoulder and flexors of elbow. Klumpke palsy (C8-T1 lower trunk): Claw hand + possible Horner syndrome if T1 sympathetic fibers are involved.",
        category: "Medical",
        updatedAt: today.toISOString(),
      },
      {
        id: "nte-seed-2",
        title: "Daily Study Protocol",
        content:
          "Morning: 90m Anatomy + Histology. Afternoon: Physiology mechanisms. Evening: Active recall SEQs and spaced repetition flashcards.",
        category: "General",
        updatedAt: today.toISOString(),
      },
    ],
    memories: [
      {
        id: "mem-seed-1",
        key: "Academic Profile",
        value: "MBBS medical student focusing on concise clinical explanations and exam-ready SEQs.",
        category: "study",
        updatedAt: today.toISOString(),
      },
      {
        id: "mem-seed-2",
        key: "Preferred Languages",
        value: "English and Urdu (understands Roman Urdu); avoid Hindi unless requested.",
        category: "preference",
        updatedAt: today.toISOString(),
      },
    ],
    chatHistory: [
      {
        id: "msg-seed-1",
        role: "assistant",
        text: "Good evening. ALONE is ready — ask me to manage your schedule, explain an MBBS concept in English or Urdu, search the web, or start real-time speech translation.",
        timestamp: today.toISOString(),
      },
    ],
    medicalProgress: [
      { subject: "Anatomy", completedTopics: 14, totalTopics: 24, quizzesAttempted: 6, lastStudiedTopic: "Brachial Plexus & Axilla" },
      { subject: "Physiology", completedTopics: 11, totalTopics: 22, quizzesAttempted: 5, lastStudiedTopic: "Cardiac Cycle & Wiggers Diagram" },
      { subject: "Biochemistry", completedTopics: 9, totalTopics: 18, quizzesAttempted: 4, lastStudiedTopic: "Glycolysis & TCA Regulation" },
      { subject: "Histology", completedTopics: 7, totalTopics: 15, quizzesAttempted: 3, lastStudiedTopic: "Epithelial & Connective Tissues" },
      { subject: "Embryology", completedTopics: 6, totalTopics: 14, quizzesAttempted: 2, lastStudiedTopic: "Pharyngeal Arches & Pouches" },
      { subject: "Pathology", completedTopics: 8, totalTopics: 20, quizzesAttempted: 4, lastStudiedTopic: "Acute Inflammation & Mediators" },
      { subject: "Pharmacology", completedTopics: 10, totalTopics: 20, quizzesAttempted: 5, lastStudiedTopic: "Cholinergic & Adrenergic Agonists" },
      { subject: "Community Medicine", completedTopics: 5, totalTopics: 12, quizzesAttempted: 2, lastStudiedTopic: "Epidemiological Study Designs" },
    ],
  };
}

export function loadPersistedState(): PersistedAppState {
  const seed = createSeedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seed;
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    return {
      settings: { ...seed.settings, ...(parsed.settings ?? {}) },
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : seed.tasks,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : seed.reminders,
      alarms: Array.isArray(parsed.alarms) ? parsed.alarms : seed.alarms,
      timers: Array.isArray(parsed.timers) ? parsed.timers : seed.timers,
      notes: Array.isArray(parsed.notes) ? parsed.notes : seed.notes,
      memories: Array.isArray(parsed.memories) ? parsed.memories : seed.memories,
      chatHistory:
        Array.isArray(parsed.chatHistory) && parsed.chatHistory.length > 0
          ? parsed.chatHistory
          : seed.chatHistory,
      medicalProgress:
        Array.isArray(parsed.medicalProgress) && parsed.medicalProgress.length > 0
          ? parsed.medicalProgress
          : seed.medicalProgress,
    };
  } catch {
    return seed;
  }
}

export function savePersistedState(state: PersistedAppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function clearPersistedState(): PersistedAppState {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return createSeedState();
}
