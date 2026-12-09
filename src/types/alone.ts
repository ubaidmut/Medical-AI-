export type NavTab = "home" | "chat" | "productivity" | "medical" | "settings";

export type AssistantOrbState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "translating";

export type PriorityLevel = "low" | "medium" | "high";

export interface TaskItem {
  id: string;
  title: string;
  priority: PriorityLevel;
  completed: boolean;
  dueDate?: string;
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  dueAtIso: string;
  recurrence: "none" | "daily" | "weekly";
  completed: boolean;
  notified?: boolean;
}

export interface AlarmItem {
  id: string;
  time24: string;
  label: string;
  enabled: boolean;
}

export interface TimerItem {
  id: string;
  label: string;
  durationSeconds: number;
  remainingSeconds: number;
  running: boolean;
  completed: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: string;
  isVoiceNote?: boolean;
  updatedAt: string;
}

export interface MemoryItem {
  id: string;
  key: string;
  value: string;
  category: "preference" | "study" | "routine" | "goal";
  updatedAt: string;
}

export interface GroundingSource {
  uri: string;
  title: string;
}

export interface ExecutedActionLog {
  id: string;
  toolName: string;
  summary: string;
  status: "executed" | "awaiting_confirmation" | "blocked";
  timestamp: string;
}

export interface PendingConfirmation {
  id: string;
  kind: "dialer" | "message" | "memory" | "delete";
  title: string;
  detail: string;
  payload: Record<string, string>;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  sources?: GroundingSource[];
  actions?: ExecutedActionLog[];
}

export interface MedicalSubjectProgress {
  subject: MedicalSubject;
  completedTopics: number;
  totalTopics: number;
  quizzesAttempted: number;
  lastStudiedTopic: string;
}

export type MedicalSubject =
  | "Anatomy"
  | "Physiology"
  | "Biochemistry"
  | "Histology"
  | "Embryology"
  | "Pathology"
  | "Pharmacology"
  | "Community Medicine";

export interface AssistantSettings {
  assistantName: string;
  wakePhrase: "Hey ALONE" | "Hey JARVIS";
  voiceGender: "any" | "female" | "male";
  liveVoiceName: string;
  speechRate: number;
  speechPitch: number;
  voiceLanguage: "en-US" | "ur-PK" | "auto";
  responseLanguage: "English" | "Urdu" | "Roman Urdu" | "auto";
  theme: "dark" | "light";
  notificationsEnabled: boolean;
  memoryEnabled: boolean;
  webSearchEnabled: boolean;
  autoSpeakResponses: boolean;
  aiModelLabel: string;
}
