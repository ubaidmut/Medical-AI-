import { FormEvent, useEffect, useState } from "react";
import JSZip from "jszip";
import {
  Brain,
  Code2,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
} from "lucide-react";
import type { AssistantSettings, MemoryItem } from "../types/alone";
import { validateMemorySafety } from "../utils/commandEngine";
import type { LiveVoiceOption } from "./LiveTranslationPanel";

interface SettingsViewProps {
  settings: AssistantSettings;
  memories: MemoryItem[];
  voices: LiveVoiceOption[];
  onUpdateSettings: (patch: Partial<AssistantSettings>) => void;
  onAddMemory: (key: string, value: string, category: MemoryItem["category"]) => void;
  onUpdateMemory: (id: string, key: string, value: string) => void;
  onDeleteMemory: (id: string) => void;
  onResetAllData: () => void;
}

type SettingsTab = "general" | "memory" | "permissions" | "android";

interface AndroidFileEntry {
  path: string;
  content: string;
}

export function SettingsView({
  settings,
  memories,
  voices,
  onUpdateSettings,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onResetAllData,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");

  // Memory editor state
  const [memKey, setMemKey] = useState("");
  const [memValue, setMemValue] = useState("");
  const [memCat, setMemCat] = useState<MemoryItem["category"]>("preference");
  const [memError, setMemError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editKey, setEditKey] = useState("");
  const [editValue, setEditValue] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  // Permissions state
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  // Android project viewer state
  const [androidFiles, setAndroidFiles] = useState<AndroidFileEntry[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState<string>("");
  const [loadingAndroid, setLoadingAndroid] = useState(false);

  useEffect(() => {
    if (activeTab === "android" && androidFiles.length === 0) {
      setLoadingAndroid(true);
      fetch("/api/android-project")
        .then((r) => r.json())
        .then((data: { files?: AndroidFileEntry[] }) => {
          const list = data.files ?? [];
          setAndroidFiles(list);
          if (list.length > 0) setSelectedFilePath(list[0].path);
        })
        .catch(() => {
          setAndroidFiles([]);
        })
        .finally(() => setLoadingAndroid(false));
    }
  }, [activeTab, androidFiles.length]);

  const handleAddMemory = (e: FormEvent) => {
    e.preventDefault();
    setMemError(null);
    const check = validateMemorySafety(memKey, memValue);
    if (!check.safe) {
      setMemError(check.reason || "Invalid memory entry.");
      return;
    }
    onAddMemory(memKey.trim(), memValue.trim(), memCat);
    setMemKey("");
    setMemValue("");
  };

  const handleSaveEdit = (id: string) => {
    setMemError(null);
    const check = validateMemorySafety(editKey, editValue);
    if (!check.safe) {
      setMemError(check.reason || "Invalid memory entry.");
      return;
    }
    onUpdateMemory(id, editKey.trim(), editValue.trim());
    setEditingId(null);
  };

  const requestNotifications = async () => {
    if (typeof Notification === "undefined") {
      setNotifStatus("unsupported");
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
  };

  const downloadAndroidZip = async () => {
    if (androidFiles.length === 0) return;
    const zip = new JSZip();
    for (const f of androidFiles) {
      zip.file(`ALONE-Android/${f.path}`, f.content);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ALONE-Android-Kotlin-Project.zip";
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedFile = androidFiles.find((f) => f.path === selectedFilePath);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Settings & Architecture
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Customize voice, language, personal memory, privacy permissions, and export the native Android project.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Settings sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#0D1424] border border-slate-300/60 dark:border-slate-800"
        >
          {(
            [
              { id: "general", label: "Voice & General", icon: Sliders },
              { id: "memory", label: "Personal Memory", icon: Brain },
              { id: "permissions", label: "Permissions", icon: ShieldCheck },
              { id: "android", label: "Android Source", icon: Code2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? "bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-sm"
                    : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === "general" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Identity, Language & Appearance
            </h2>

            <div className="space-y-3">
              <div>
                <label htmlFor="set-name" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Assistant Name
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={settings.assistantName}
                  onChange={(e) => onUpdateSettings({ assistantName: e.target.value || "ALONE" })}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="set-wake" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Wake Phrase
                  </label>
                  <select
                    id="set-wake"
                    value={settings.wakePhrase}
                    onChange={(e) =>
                      onUpdateSettings({ wakePhrase: e.target.value as "Hey ALONE" | "Hey JARVIS" })
                    }
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="Hey ALONE">Hey ALONE</option>
                    <option value="Hey JARVIS">Hey JARVIS</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="set-theme" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Theme
                  </label>
                  <select
                    id="set-theme"
                    value={settings.theme}
                    onChange={(e) =>
                      onUpdateSettings({ theme: e.target.value as "dark" | "light" })
                    }
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="dark">Dark (JARVIS Navy)</option>
                    <option value="light">Light (Daylight)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="set-voice-lang" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Voice Input Language
                  </label>
                  <select
                    id="set-voice-lang"
                    value={settings.voiceLanguage}
                    onChange={(e) =>
                      onUpdateSettings({
                        voiceLanguage: e.target.value as AssistantSettings["voiceLanguage"],
                      })
                    }
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="auto">Auto-Detect</option>
                    <option value="en-US">English (en-US)</option>
                    <option value="ur-PK">Urdu (ur-PK)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="set-resp-lang" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Response Language
                  </label>
                  <select
                    id="set-resp-lang"
                    value={settings.responseLanguage}
                    onChange={(e) =>
                      onUpdateSettings({
                        responseLanguage: e.target.value as AssistantSettings["responseLanguage"],
                      })
                    }
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="auto">Match User (EN / Urdu)</option>
                    <option value="English">English</option>
                    <option value="Urdu">Urdu (اردو)</option>
                    <option value="Roman Urdu">Roman Urdu</option>
                  </select>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Voice Synthesis & Assistant Features
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-voice-gender" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Device TTS Voice Preference
                </label>
                <select
                  id="set-voice-gender"
                  value={settings.voiceGender}
                  onChange={(e) =>
                    onUpdateSettings({
                      voiceGender: e.target.value as AssistantSettings["voiceGender"],
                    })
                  }
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="any">System Default</option>
                  <option value="male">Male Voice (where available)</option>
                  <option value="female">Female Voice (where available)</option>
                </select>
              </div>

              <div>
                <label htmlFor="set-live-voice" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Gemini Live Preset Voice
                </label>
                <select
                  id="set-live-voice"
                  value={settings.liveVoiceName}
                  onChange={(e) => onUpdateSettings({ liveVoiceName: e.target.value })}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.display_name} ({v.gender})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-speed" className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  <span>Speaking Speed</span>
                  <span className="font-mono-tabular">{settings.speechRate.toFixed(2)}x</span>
                </label>
                <input
                  id="set-speed"
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={settings.speechRate}
                  onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
                  className="w-full accent-cyan-500"
                />
              </div>

              <div>
                <label htmlFor="set-pitch" className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  <span>Voice Pitch</span>
                  <span className="font-mono-tabular">{settings.speechPitch.toFixed(2)}</span>
                </label>
                <input
                  id="set-pitch"
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.05}
                  value={settings.speechPitch}
                  onChange={(e) => onUpdateSettings({ speechPitch: Number(e.target.value) })}
                  className="w-full accent-cyan-500"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="flex items-center justify-between cursor-pointer text-sm text-slate-800 dark:text-slate-200">
                <span>Automatically speak assistant replies</span>
                <input
                  type="checkbox"
                  checked={settings.autoSpeakResponses}
                  onChange={(e) => onUpdateSettings({ autoSpeakResponses: e.target.checked })}
                  className="h-4 w-4 accent-cyan-500"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer text-sm text-slate-800 dark:text-slate-200">
                <span>Enable Web Search grounding in Assistant Chat</span>
                <input
                  type="checkbox"
                  checked={settings.webSearchEnabled}
                  onChange={(e) => onUpdateSettings({ webSearchEnabled: e.target.checked })}
                  className="h-4 w-4 accent-cyan-500"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer text-sm text-slate-800 dark:text-slate-200">
                <span>Enable reminder notifications</span>
                <input
                  type="checkbox"
                  checked={settings.notificationsEnabled}
                  onChange={(e) => onUpdateSettings({ notificationsEnabled: e.target.checked })}
                  className="h-4 w-4 accent-cyan-500"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                AI Brain: {settings.aiModelLabel}
              </span>
              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetAllData();
                      setConfirmReset(false);
                    }}
                    className="px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 hover:underline"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Local Data
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {activeTab === "memory" && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Personal Memory Manager
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Stores only user-approved preferences, routines, and study goals. Passwords and credentials are strictly blocked.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-medium text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={settings.memoryEnabled}
                onChange={(e) => onUpdateSettings({ memoryEnabled: e.target.checked })}
                className="h-4 w-4 accent-cyan-500"
              />
              Memory Enabled
            </label>
          </div>

          <form onSubmit={handleAddMemory} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <label htmlFor="mem-key" className="sr-only">
                Memory Label
              </label>
              <input
                id="mem-key"
                type="text"
                value={memKey}
                onChange={(e) => setMemKey(e.target.value)}
                placeholder="Label (e.g. Exam Date)"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-5">
              <label htmlFor="mem-val" className="sr-only">
                Memory Value
              </label>
              <input
                id="mem-val"
                type="text"
                value={memValue}
                onChange={(e) => setMemValue(e.target.value)}
                placeholder="Detail to remember..."
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="mem-cat" className="sr-only">
                Category
              </label>
              <select
                id="mem-cat"
                value={memCat}
                onChange={(e) => setMemCat(e.target.value as MemoryItem["category"])}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="preference">Preference</option>
                <option value="study">Study</option>
                <option value="routine">Routine</option>
                <option value="goal">Goal</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Save
              </button>
            </div>
          </form>

          {memError && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {memError}
            </p>
          )}

          <ul className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {memories.map((m) => (
              <li key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                {editingId === m.id ? (
                  <div className="flex-1 flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={editKey}
                      onChange={(e) => setEditKey(e.target.value)}
                      className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      className="flex-1 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(m.id)}
                      className="px-3 py-1.5 rounded-md bg-cyan-600 text-white text-xs font-semibold"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {m.key}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{m.value}</p>
                      <p className="text-xs text-slate-400 mt-0.5 capitalize">{m.category}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(m.id);
                          setEditKey(m.key);
                          setEditValue(m.value);
                        }}
                        aria-label={`Edit memory ${m.key}`}
                        className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-cyan-500"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(m.id)}
                        aria-label={`Delete memory ${m.key}`}
                        className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {activeTab === "permissions" && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Runtime Permissions & Privacy Controls
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              <div className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Microphone (RECORD_AUDIO)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Requested only when tapping Speak, Voice Note, or Live Translation. Never records silently.
                  </p>
                </div>
                <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                  Prompted on demand
                </span>
              </div>
              <div className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Notifications (POST_NOTIFICATIONS)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Used for scheduled study reminders, timers, and foreground voice status.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void requestNotifications()}
                  className="px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Status: {notifStatus} · Request
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Android Device Control Matrix (Honest Capabilities & OS Restrictions)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Action</th>
                    <th className="py-2 pr-4 font-medium">Android Implementation</th>
                    <th className="py-2 font-medium">Web Preview Behavior</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                  <tr>
                    <td className="py-2.5 pr-4 font-medium">Open Apps (YouTube, Maps, Browser, Package)</td>
                    <td className="py-2.5 pr-4">PackageManager launch Intent</td>
                    <td className="py-2.5">Opens safe web URL where applicable</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium">Alarms, Timers & Reminders</td>
                    <td className="py-2.5 pr-4">AlarmClock Intent + AlarmManager + WorkManager</td>
                    <td className="py-2.5">Full live timers, alarms & local persistence</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium">Dialer & SMS Draft</td>
                    <td className="py-2.5 pr-4">ACTION_DIAL & ACTION_SENDTO after confirmation</td>
                    <td className="py-2.5">Shows confirmation card before tel:/sms: link</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium">Wi-Fi / Bluetooth / Mobile Data</td>
                    <td className="py-2.5 pr-4">Opens Android Settings.Panel (direct toggle restricted by Android 10+)</td>
                    <td className="py-2.5">Explains restriction honestly</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium">Camera & Media Volume</td>
                    <td className="py-2.5 pr-4">MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA & AudioManager</td>
                    <td className="py-2.5">Included in Kotlin DeviceControlManager</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === "android" && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Native Android Kotlin + Jetpack Compose Project
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Complete Gradle Kotlin DSL, Material 3 UI, Room DB, WorkManager, SpeechRecognizer/TTS, Device Intents & Firebase AI Logic source.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void downloadAndroidZip()}
              disabled={androidFiles.length === 0}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Download Android Project (.zip)
            </button>
          </div>

          {loadingAndroid ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              Loading native Android source tree...
            </p>
          ) : androidFiles.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              Android project files not found.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="lg:col-span-4 max-h-[440px] overflow-y-auto space-y-1 pr-1">
                {androidFiles.map((file) => {
                  const parts = file.path.split("/");
                  const fileName = parts[parts.length - 1];
                  const folderPath = parts
                    .slice(0, -1)
                    .join("/")
                    .replace("app/src/main/java/com/alone/assistant", "…/alone/assistant");
                  return (
                    <button
                      key={file.path}
                      type="button"
                      title={file.path}
                      onClick={() => setSelectedFilePath(file.path)}
                      className={`w-full text-left px-3 py-2 rounded-md text-xs font-mono-tabular ${
                        selectedFilePath === file.path
                          ? "bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950 font-semibold"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span className="block truncate">{fileName}</span>
                      {folderPath && (
                        <span
                          className={`block text-[10px] truncate ${
                            selectedFilePath === file.path
                              ? "text-white/80 dark:text-slate-950/75"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {folderPath}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="lg:col-span-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080E1A] p-4 max-h-[440px] overflow-auto">
                {selectedFile && (
                  <pre className="text-xs font-mono-tabular text-slate-800 dark:text-slate-200 whitespace-pre">
                    {selectedFile.content}
                  </pre>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
