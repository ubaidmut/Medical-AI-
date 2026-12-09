import { FormEvent, useState } from "react";
import {
  AlarmClock,
  Bell,
  CheckSquare,
  FileText,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Timer,
  Trash2,
} from "lucide-react";
import type {
  AlarmItem,
  AssistantSettings,
  NoteItem,
  PriorityLevel,
  ReminderItem,
  TaskItem,
  TimerItem,
} from "../types/alone";
import { formatCountdown } from "../utils/commandEngine";

interface ProductivityViewProps {
  settings: AssistantSettings;
  tasks: TaskItem[];
  reminders: ReminderItem[];
  alarms: AlarmItem[];
  timers: TimerItem[];
  notes: NoteItem[];
  onAddTask: (title: string, priority: PriorityLevel, dueDate?: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddReminder: (title: string, dueAtIso: string, recurrence: "none" | "daily" | "weekly") => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onAddAlarm: (time24: string, label: string) => void;
  onToggleAlarm: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
  onAddTimer: (durationSeconds: number, label: string) => void;
  onToggleTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onDeleteTimer: (id: string) => void;
  onAddNote: (title: string, content: string, category: string, isVoiceNote?: boolean) => void;
  onDeleteNote: (id: string) => void;
}

type ProdTab = "tasks" | "reminders" | "timers" | "notes" | "briefing";

export function ProductivityView({
  settings,
  tasks,
  reminders,
  alarms,
  timers,
  notes,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onAddAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onAddTimer,
  onToggleTimer,
  onResetTimer,
  onDeleteTimer,
  onAddNote,
  onDeleteNote,
}: ProductivityViewProps) {
  const [activeTab, setActiveTab] = useState<ProdTab>("tasks");

  // Task state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState<PriorityLevel>("medium");
  const [taskDue, setTaskDue] = useState(() => new Date().toISOString().slice(0, 10));
  const [taskFilter, setTaskFilter] = useState<"all" | "pending" | "completed">("all");
  const [taskSearch, setTaskSearch] = useState("");

  // Reminder state
  const [remTitle, setRemTitle] = useState("");
  const [remDue, setRemDue] = useState(() => {
    const d = new Date(Date.now() + 3600_000);
    return `${d.toISOString().slice(0, 16)}`;
  });
  const [remRecur, setRemRecur] = useState<"none" | "daily" | "weekly">("none");

  // Alarm & Timer state
  const [alarmTime, setAlarmTime] = useState("07:00");
  const [alarmLabel, setAlarmLabel] = useState("Study Alarm");
  const [timerMinutes, setTimerMinutes] = useState("25");
  const [timerLabel, setTimerLabel] = useState("Study Focus");

  // Note state
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteCategory, setNoteCategory] = useState("Medical");
  const [dictatingNote, setDictatingNote] = useState(false);
  const [noteDictationError, setNoteDictationError] = useState<string | null>(null);

  // Briefing state
  const [briefingPeriod, setBriefingPeriod] = useState<"morning" | "evening" | "daily">("daily");
  const [briefingText, setBriefingText] = useState<string | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  const handleTaskSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    onAddTask(taskTitle.trim(), taskPriority, taskDue || undefined);
    setTaskTitle("");
  };

  const handleReminderSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !remDue) return;
    onAddReminder(remTitle.trim(), remDue, remRecur);
    setRemTitle("");
  };

  const handleAlarmSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!alarmTime) return;
    onAddAlarm(alarmTime, alarmLabel.trim() || "Alarm");
  };

  const handleTimerSubmit = (e: FormEvent) => {
    e.preventDefault();
    const mins = Number(timerMinutes);
    if (!Number.isFinite(mins) || mins <= 0) return;
    onAddTimer(Math.round(mins * 60), timerLabel.trim() || `${mins}m Timer`);
  };

  const handleNoteSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    onAddNote(noteTitle.trim() || "Quick Note", noteContent.trim(), noteCategory, false);
    setNoteTitle("");
    setNoteContent("");
  };

  const handleVoiceNoteDictation = () => {
    setNoteDictationError(null);
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setNoteDictationError("Voice dictation is not supported in this browser. Type your note directly.");
      return;
    }

    const rec = new SpeechRec();
    rec.lang = settings.voiceLanguage === "ur-PK" ? "ur-PK" : "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setDictatingNote(true);

    rec.onresult = (event: SpeechRecognitionEvent) => {
      const text = event.results[0]?.[0]?.transcript?.trim() ?? "";
      if (text) {
        onAddNote(
          noteTitle.trim() || `Voice Note (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`,
          text,
          noteCategory,
          true
        );
        setNoteTitle("");
      }
      setDictatingNote(false);
    };
    rec.onerror = (ev: SpeechRecognitionErrorEvent) => {
      setNoteDictationError(`Voice note capture failed (${ev.error}).`);
      setDictatingNote(false);
    };
    rec.onend = () => {
      setDictatingNote(false);
    };
    rec.start();
  };

  const generateBriefing = async (period: "morning" | "evening" | "daily") => {
    setBriefingPeriod(period);
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const res = await fetch("/api/productivity/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          period,
          tasks: tasks.map((t) => ({ title: t.title, priority: t.priority, completed: t.completed })),
          reminders: reminders.map((r) => ({ title: r.title, dueAtIso: r.dueAtIso, completed: r.completed })),
          notesCount: notes.length,
          language: settings.responseLanguage === "auto" ? "English" : settings.responseLanguage,
        }),
      });
      const data = (await res.json()) as { summary?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to generate summary.");
      setBriefingText(data.summary ?? "");
    } catch (err) {
      setBriefingError(err instanceof Error ? err.message : "Briefing failed.");
    } finally {
      setBriefingLoading(false);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    if (taskFilter === "pending" && t.completed) return false;
    if (taskFilter === "completed" && !t.completed) return false;
    if (taskSearch.trim() && !t.title.toLowerCase().includes(taskSearch.toLowerCase())) return false;
    return true;
  });

  const completedCount = tasks.filter((t) => t.completed).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Personal Productivity
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {completedCount}/{tasks.length} tasks completed · {reminders.filter((r) => !r.completed).length} active reminders · {notes.length} notes
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Productivity sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#0D1424] border border-slate-300/60 dark:border-slate-800"
        >
          {(
            [
              { id: "tasks", label: "Tasks", icon: CheckSquare },
              { id: "reminders", label: "Reminders", icon: Bell },
              { id: "timers", label: "Timers & Alarms", icon: Timer },
              { id: "notes", label: "Notes", icon: FileText },
              { id: "briefing", label: "Daily Briefing", icon: Sparkles },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? "bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-sm"
                    : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === "tasks" && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-5">
          <form onSubmit={handleTaskSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6">
              <label htmlFor="new-task-title" className="sr-only">
                Task title
              </label>
              <input
                id="new-task-title"
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Add a task (e.g. Revise Cranial Nerves)..."
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="new-task-priority" className="sr-only">
                Priority
              </label>
              <select
                id="new-task-priority"
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as PriorityLevel)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="high">High priority</option>
                <option value="medium">Medium priority</option>
                <option value="low">Low priority</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="new-task-date" className="sr-only">
                Due date
              </label>
              <input
                id="new-task-date"
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Add Task
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="task-search" className="sr-only">
                Search tasks
              </label>
              <input
                id="task-search"
                type="text"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Search tasks..."
                className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-1">
              {(["all", "pending", "completed"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTaskFilter(f)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium capitalize transition-colors ${
                    taskFilter === f
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              No tasks match the current filter.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {filteredTasks.map((task) => (
                <li key={task.id} className="py-3 flex items-center justify-between gap-4">
                  <label className="flex items-start gap-3 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={task.completed}
                      onChange={() => onToggleTask(task.id)}
                      className="mt-1 h-4 w-4 accent-cyan-500"
                    />
                    <div>
                      <span
                        className={`text-sm block ${
                          task.completed
                            ? "line-through text-slate-400 dark:text-slate-500"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {task.title}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Priority: {task.priority}
                        {task.dueDate ? ` · Due ${task.dueDate}` : ""}
                      </span>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete task ${task.title}`}
                    className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {activeTab === "reminders" && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-5">
          <form onSubmit={handleReminderSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label htmlFor="rem-title" className="sr-only">
                Reminder title
              </label>
              <input
                id="rem-title"
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Reminder title..."
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="rem-due" className="sr-only">
                Date and time
              </label>
              <input
                id="rem-due"
                type="datetime-local"
                value={remDue}
                onChange={(e) => setRemDue(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="rem-recur" className="sr-only">
                Recurrence
              </label>
              <select
                id="rem-recur"
                value={remRecur}
                onChange={(e) => setRemRecur(e.target.value as "none" | "daily" | "weekly")}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Schedule
              </button>
            </div>
          </form>

          {reminders.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              No reminders scheduled.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {reminders.map((rem) => (
                <li key={rem.id} className="py-3 flex items-center justify-between gap-4">
                  <label className="flex items-start gap-3 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={rem.completed}
                      onChange={() => onToggleReminder(rem.id)}
                      className="mt-1 h-4 w-4 accent-cyan-500"
                    />
                    <div>
                      <span
                        className={`text-sm block ${
                          rem.completed
                            ? "line-through text-slate-400"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {rem.title}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {rem.dueAtIso.replace("T", " ")} · {rem.recurrence === "none" ? "One-time" : `Repeats ${rem.recurrence}`}
                      </span>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => onDeleteReminder(rem.id)}
                    aria-label={`Delete reminder ${rem.title}`}
                    className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {activeTab === "timers" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Timer className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              Countdown Timers
            </h2>

            <form onSubmit={handleTimerSubmit} className="flex flex-wrap gap-2">
              <label htmlFor="timer-mins" className="sr-only">
                Minutes
              </label>
              <input
                id="timer-mins"
                type="number"
                min={1}
                max={360}
                value={timerMinutes}
                onChange={(e) => setTimerMinutes(e.target.value)}
                className="w-24 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
              />
              <label htmlFor="timer-label" className="sr-only">
                Timer label
              </label>
              <input
                id="timer-label"
                type="text"
                value={timerLabel}
                onChange={(e) => setTimerLabel(e.target.value)}
                placeholder="Label"
                className="flex-1 min-w-[140px] min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold"
              >
                Start Timer
              </button>
            </form>

            <div className="flex items-center gap-2">
              {[5, 15, 25, 45].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onAddTimer(m * 60, `${m}m Focus`)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-mono-tabular text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  +{m}m
                </button>
              ))}
            </div>

            <ul className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {timers.map((tmr) => (
                <li key={tmr.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {tmr.label}
                    </p>
                    <p className="text-lg font-semibold font-mono-tabular text-cyan-700 dark:text-cyan-300">
                      {tmr.completed ? "Completed (00:00)" : formatCountdown(tmr.remainingSeconds)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleTimer(tmr.id)}
                      aria-label={tmr.running ? `Pause ${tmr.label}` : `Start ${tmr.label}`}
                      className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      {tmr.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onResetTimer(tmr.id)}
                      aria-label={`Reset ${tmr.label}`}
                      className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTimer(tmr.id)}
                      aria-label={`Delete ${tmr.label}`}
                      className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <AlarmClock className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              Alarms
            </h2>

            <form onSubmit={handleAlarmSubmit} className="flex flex-wrap gap-2">
              <label htmlFor="alarm-time" className="sr-only">
                Alarm time
              </label>
              <input
                id="alarm-time"
                type="time"
                value={alarmTime}
                onChange={(e) => setAlarmTime(e.target.value)}
                className="min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
              />
              <label htmlFor="alarm-label" className="sr-only">
                Alarm label
              </label>
              <input
                id="alarm-label"
                type="text"
                value={alarmLabel}
                onChange={(e) => setAlarmLabel(e.target.value)}
                placeholder="Alarm label"
                className="flex-1 min-w-[140px] min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-sm font-semibold"
              >
                Set Alarm
              </button>
            </form>

            <ul className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {alarms.map((alm) => (
                <li key={alm.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
                      {alm.time24}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{alm.label}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleAlarm(alm.id)}
                      className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium ${
                        alm.enabled
                          ? "bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950"
                          : "border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {alm.enabled ? "Enabled" : "Off"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAlarm(alm.id)}
                      aria-label={`Delete alarm ${alm.label}`}
                      className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {activeTab === "notes" && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-5">
          <form onSubmit={handleNoteSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="note-title" className="sr-only">
                  Note title
                </label>
                <input
                  id="note-title"
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title..."
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="note-category" className="sr-only">
                  Note category
                </label>
                <select
                  id="note-category"
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="Medical">Medical</option>
                  <option value="General">General</option>
                  <option value="Personal">Personal</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="note-content" className="sr-only">
                Note content
              </label>
              <textarea
                id="note-content"
                rows={3}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write a note or quick clinical pearl..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Save Note
              </button>
              <button
                type="button"
                onClick={handleVoiceNoteDictation}
                disabled={dictatingNote}
                className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium"
              >
                {dictatingNote ? <Square className="h-4 w-4 text-red-500" /> : <Mic className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />}
                {dictatingNote ? "Listening for Voice Note..." : "Quick Voice Note"}
              </button>
            </div>
            {noteDictationError && (
              <p className="text-xs text-amber-700 dark:text-amber-300">{noteDictationError}</p>
            )}
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-200 dark:border-slate-800 pt-4">
            {notes.map((n) => (
              <article
                key={n.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080E1A] p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {n.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(n.id)}
                      aria-label={`Delete note ${n.title}`}
                      className="p-1 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {n.category}
                    {n.isVoiceNote ? " · Voice Note" : ""}
                    {" · "}
                    {new Date(n.updatedAt).toLocaleDateString()}
                  </p>
                  <p className="mt-2.5 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {n.content}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeTab === "briefing" && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Daily Progress & Briefings
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Summarizes your actual tasks, reminders, and study notes.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["morning", "daily", "evening"] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  disabled={briefingLoading}
                  onClick={() => void generateBriefing(period)}
                  className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold capitalize transition-colors ${
                    briefingPeriod === period && briefingText
                      ? "bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950"
                      : "border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {period} Briefing
                </button>
              ))}
            </div>
          </div>

          {briefingLoading && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Preparing your {briefingPeriod} briefing...
            </p>
          )}
          {briefingError && (
            <p className="text-sm text-red-600 dark:text-red-400">{briefingError}</p>
          )}
          {briefingText && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080E1A] p-4 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {briefingText}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
