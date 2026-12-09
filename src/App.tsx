import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckSquare,
  GraduationCap,
  Home,
  Languages,
  MessageSquare,
  Settings,
  X,
} from "lucide-react";
import type { Content } from "@google/genai";
import { ChatView } from "./components/ChatView";
import { HomeView } from "./components/HomeView";
import type { LiveVoiceOption } from "./components/LiveTranslationPanel";
import { MedicalStudyView } from "./components/MedicalStudyView";
import { ProductivityView } from "./components/ProductivityView";
import { SettingsView } from "./components/SettingsView";
import type {
  AssistantOrbState,
  AssistantSettings,
  ChatMessage,
  ExecutedActionLog,
  GroundingSource,
  MedicalSubject,
  MemoryItem,
  NavTab,
  PendingConfirmation,
  PriorityLevel,
} from "./types/alone";
import {
  executeAssistantToolCall,
  stripWakePhrase,
  type ProductivityStoreSnapshot,
} from "./utils/commandEngine";
import {
  clearPersistedState,
  loadPersistedState,
  savePersistedState,
  type PersistedAppState,
} from "./utils/storage";

function playCompletionChime() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
    window.setTimeout(() => void ctx.close(), 600);
  } catch {
    // Ignore audio context restrictions if user has not interacted yet
  }
}

export default function App() {
  const [appState, setAppState] = useState<PersistedAppState>(() =>
    loadPersistedState()
  );
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [chatSubMode, setChatSubMode] = useState<"assistant" | "translate" | "search">(
    "assistant"
  );

  const [voices, setVoices] = useState<LiveVoiceOption[]>([]);
  const [pendingConfirmations, setPendingConfirmations] = useState<PendingConfirmation[]>([]);
  const [dueReminderBanner, setDueReminderBanner] = useState<string | null>(null);

  const [isSending, setIsSending] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSpeechPaused, setIsSpeechPaused] = useState(false);
  const [amplitude, setAmplitude] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const appStateRef = useRef(appState);
  appStateRef.current = appState;

  // Persist to localStorage whenever state updates
  useEffect(() => {
    savePersistedState(appState);
  }, [appState]);

  // Sync Dark/Light theme class on <html>
  useEffect(() => {
    const isDark = appState.settings.theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
  }, [appState.settings.theme]);

  // Fetch preset Live API voices
  useEffect(() => {
    fetch("/api/voices")
      .then((r) => r.json())
      .then((data: { voices?: LiveVoiceOption[] }) => {
        if (Array.isArray(data.voices)) {
          setVoices(data.voices);
        }
      })
      .catch(() => {
        // Fallback already handled server-side
      });
  }, []);

  // Countdown timer ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setAppState((prev) => {
        const hasRunning = prev.timers.some((t) => t.running && !t.completed);
        if (!hasRunning) return prev;
        let completedNow = false;
        const nextTimers = prev.timers.map((t) => {
          if (!t.running || t.completed) return t;
          const nextRemaining = Math.max(0, t.remainingSeconds - 1);
          if (nextRemaining === 0) {
            completedNow = true;
            return { ...t, remainingSeconds: 0, running: false, completed: true };
          }
          return { ...t, remainingSeconds: nextRemaining };
        });
        if (completedNow) {
          playCompletionChime();
        }
        return { ...prev, timers: nextTimers };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Reminder due watcher
  useEffect(() => {
    const checkDue = () => {
      const nowMs = Date.now();
      setAppState((prev) => {
        let triggeredTitle: string | null = null;
        const nextReminders = prev.reminders.map((r) => {
          if (r.completed || r.notified) return r;
          const dueMs = Date.parse(r.dueAtIso);
          if (!Number.isNaN(dueMs) && dueMs <= nowMs) {
            triggeredTitle = r.title;
            return { ...r, notified: true };
          }
          return r;
        });
        if (!triggeredTitle) return prev;
        setDueReminderBanner(`Reminder due: ${triggeredTitle}`);
        playCompletionChime();
        if (
          prev.settings.notificationsEnabled &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          new Notification(`${prev.settings.assistantName} Reminder`, {
            body: triggeredTitle,
          });
        }
        return { ...prev, reminders: nextReminders };
      });
    };

    checkDue();
    const id = window.setInterval(checkDue, 15000);
    return () => window.clearInterval(id);
  }, []);

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsSpeechPaused(false);
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setSpeechError("Text-to-Speech is not available in this browser.");
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = appStateRef.current.settings.speechRate;
      utterance.pitch = appStateRef.current.settings.speechPitch;

      const hasUrduScript = /[\u0600-\u06FF]/.test(text);
      utterance.lang = hasUrduScript ? "ur-PK" : "en-US";

      const availableVoices = window.speechSynthesis.getVoices();
      const genderPref = appStateRef.current.settings.voiceGender;
      if (availableVoices.length > 0) {
        const langPrefix = hasUrduScript ? "ur" : "en";
        const matchingLang = availableVoices.filter((v) =>
          v.lang.toLowerCase().startsWith(langPrefix)
        );
        const pool = matchingLang.length > 0 ? matchingLang : availableVoices;
        let chosen = pool[0];
        if (genderPref === "female") {
          chosen =
            pool.find((v) =>
              /female|samantha|victoria|karen|zira|aria|google us english/i.test(v.name)
            ) ?? pool[0];
        } else if (genderPref === "male") {
          chosen =
            pool.find((v) =>
              /male|daniel|david|alex|mark|guy|christopher/i.test(v.name)
            ) ?? pool[0];
        }
        if (chosen) utterance.voice = chosen;
      }

      utterance.onstart = () => {
        setIsSpeaking(true);
        setIsSpeechPaused(false);
      };
      utterance.onend = () => {
        setIsSpeaking(false);
        setIsSpeechPaused(false);
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        setIsSpeechPaused(false);
      };

      window.speechSynthesis.speak(utterance);
    },
    []
  );

  const pauseSpeech = useCallback(() => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.pause();
      setIsSpeechPaused(true);
    }
  }, []);

  const resumeSpeech = useCallback(() => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.resume();
      setIsSpeechPaused(false);
    }
  }, []);

  const sendToAssistant = useCallback(
    async (rawText: string) => {
      const stripped = stripWakePhrase(
        rawText,
        appStateRef.current.settings.wakePhrase
      );
      const userText = stripped.commandText || rawText.trim();
      if (!userText) return;

      stopSpeech();
      setIsSending(true);
      setSpeechError(null);

      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}-u`,
        role: "user",
        text: userText,
        timestamp: new Date().toISOString(),
      };

      const historySnapshot = [...appStateRef.current.chatHistory, userMsg];
      setAppState((prev) => ({
        ...prev,
        chatHistory: historySnapshot,
      }));

      try {
        const contents: Content[] = historySnapshot.slice(-12).map((m) => ({
          role: m.role === "user" ? "user" : "model",
          parts: [{ text: m.text }],
        }));

        const current = appStateRef.current;
        const taskSummary = `${current.tasks.filter((t) => !t.completed).length} pending tasks, ${current.reminders.filter((r) => !r.completed).length} active reminders`;

        const payloadBase = {
          assistantName: current.settings.assistantName,
          responseLanguage: current.settings.responseLanguage,
          memories: current.settings.memoryEnabled
            ? current.memories.map((m) => ({ key: m.key, value: m.value }))
            : [],
          taskSummary,
          enableWebSearch: current.settings.webSearchEnabled,
          currentDateTime: new Date().toISOString(),
        };

        const res = await fetch("/api/assistant/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payloadBase, contents }),
        });

        const data = (await res.json()) as {
          replyText?: string;
          functionCalls?: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>;
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
          assistantContent?: Content | null;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Assistant request failed.");
        }

        let finalReply = data.replyText ?? "";
        let finalSources: GroundingSource[] = (data.groundingChunks ?? [])
          .map((c) => c.web)
          .filter((w): w is { uri: string; title: string } => Boolean(w?.uri));
        const actionLogs: ExecutedActionLog[] = [];

        if (data.functionCalls && data.functionCalls.length > 0 && data.assistantContent) {
          let storeSnap: ProductivityStoreSnapshot = {
            tasks: appStateRef.current.tasks,
            reminders: appStateRef.current.reminders,
            alarms: appStateRef.current.alarms,
            timers: appStateRef.current.timers,
            notes: appStateRef.current.notes,
            memories: appStateRef.current.memories,
          };

          const functionResponseParts = [];
          const newConfirmations: PendingConfirmation[] = [];

          for (const call of data.functionCalls) {
            const fnName = call.name || "";
            const exec = executeAssistantToolCall(
              fnName,
              call.args ?? {},
              storeSnap,
              { memoryEnabled: appStateRef.current.settings.memoryEnabled }
            );
            storeSnap = exec.nextSnapshot;
            actionLogs.push({
              id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              toolName: fnName,
              summary: exec.logSummary,
              status: exec.logStatus,
              timestamp: new Date().toISOString(),
            });
            if (exec.pendingConfirmation) {
              newConfirmations.push(exec.pendingConfirmation);
            }
            if (exec.externalUrl) {
              window.open(exec.externalUrl, "_blank", "noopener,noreferrer");
            }
            functionResponseParts.push({
              functionResponse: {
                id: call.id,
                name: fnName,
                response: exec.toolResponse,
              },
            });
          }

          setAppState((prev) => ({
            ...prev,
            tasks: storeSnap.tasks,
            reminders: storeSnap.reminders,
            alarms: storeSnap.alarms,
            timers: storeSnap.timers,
            notes: storeSnap.notes,
            memories: storeSnap.memories,
          }));

          if (newConfirmations.length > 0) {
            setPendingConfirmations((prev) => [...newConfirmations, ...prev]);
          }

          // Send tool execution results back to Gemini for verified confirmation text
          const followUpRes = await fetch("/api/assistant/tool-response", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...payloadBase,
              contents: [
                ...contents,
                data.assistantContent,
                { role: "user", parts: functionResponseParts },
              ],
            }),
          });
          const followUpData = (await followUpRes.json()) as {
            replyText?: string;
            groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
            error?: string;
          };
          if (followUpRes.ok && followUpData.replyText) {
            finalReply = followUpData.replyText;
            const moreSources = (followUpData.groundingChunks ?? [])
              .map((c) => c.web)
              .filter((w): w is { uri: string; title: string } => Boolean(w?.uri));
            if (moreSources.length > 0) {
              finalSources = [...finalSources, ...moreSources];
            }
          }
        }

        const replyText =
          finalReply.trim() ||
          (actionLogs.length > 0
            ? actionLogs.map((a) => a.summary).join(". ")
            : "I received an empty response. Please try phrasing your request again.");

        const assistantMsg: ChatMessage = {
          id: `msg-${Date.now()}-a`,
          role: "assistant",
          text: replyText,
          timestamp: new Date().toISOString(),
          sources: finalSources.length > 0 ? finalSources : undefined,
          actions: actionLogs.length > 0 ? actionLogs : undefined,
        };

        setAppState((prev) => ({
          ...prev,
          chatHistory: [...prev.chatHistory, assistantMsg],
        }));

        if (appStateRef.current.settings.autoSpeakResponses) {
          speakText(replyText);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Could not reach the assistant backend.";
        const errMsg: ChatMessage = {
          id: `msg-${Date.now()}-err`,
          role: "assistant",
          text: `Error: ${message}`,
          timestamp: new Date().toISOString(),
        };
        setAppState((prev) => ({
          ...prev,
          chatHistory: [...prev.chatHistory, errMsg],
        }));
      } finally {
        setIsSending(false);
      }
    },
    [speakText, stopSpeech]
  );

  const toggleVoiceInput = useCallback(() => {
    setSpeechError(null);

    if (isSpeaking) {
      stopSpeech();
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      setAmplitude(0);
      return;
    }

    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => SpeechRecognition;
          webkitSpeechRecognition?: new () => SpeechRecognition;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechError(
        "Browser speech recognition is unavailable here. Use text input or Live Translation."
      );
      return;
    }

    const rec = new SpeechRec();
    rec.lang =
      appStateRef.current.settings.voiceLanguage === "ur-PK" ? "ur-PK" : "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    recognitionRef.current = rec;
    setIsListening(true);
    setAmplitude(0.45);

    rec.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
      setIsListening(false);
      setAmplitude(0);
      if (transcript) {
        void sendToAssistant(transcript);
      }
    };
    rec.onerror = (ev: SpeechRecognitionErrorEvent) => {
      setIsListening(false);
      setAmplitude(0);
      setSpeechError(
        ev.error === "not-allowed"
          ? "Microphone permission was denied. Enable microphone access to speak."
          : `Speech recognition error: ${ev.error}`
      );
    };
    rec.onend = () => {
      setIsListening(false);
      setAmplitude(0);
    };

    rec.start();
  }, [isListening, isSpeaking, sendToAssistant, stopSpeech]);

  const orbState: AssistantOrbState = useMemo(() => {
    if (isTranslating) return "translating";
    if (isListening) return "listening";
    if (isSending) return "thinking";
    if (isSpeaking) return "speaking";
    return "idle";
  }, [isListening, isSending, isSpeaking, isTranslating]);

  const handleNavigate = (tab: NavTab, subMode?: string) => {
    setActiveTab(tab);
    if (tab === "chat" && (subMode === "translate" || subMode === "search" || subMode === "assistant")) {
      setChatSubMode(subMode);
    }
  };

  const handleQuickAction = (actionId: string) => {
    if (actionId === "youtube") {
      window.open("https://www.youtube.com", "_blank", "noopener,noreferrer");
    } else if (actionId === "maps") {
      window.open("https://maps.google.com", "_blank", "noopener,noreferrer");
    } else if (actionId === "timer25") {
      setAppState((prev) => ({
        ...prev,
        timers: [
          {
            id: `tmr-${Date.now()}`,
            label: "25m Focus Block",
            durationSeconds: 1500,
            remainingSeconds: 1500,
            running: true,
            completed: false,
          },
          ...prev.timers,
        ],
      }));
      setActiveTab("productivity");
    } else if (actionId === "briefing") {
      setActiveTab("chat");
      void sendToAssistant("Summarize my day and prioritize my pending tasks and reminders.");
    }
  };

  const handleConfirmAction = (id: string) => {
    const item = pendingConfirmations.find((c) => c.id === id);
    if (!item) return;

    if (item.kind === "memory") {
      const catRaw = item.payload.category as MemoryItem["category"] | undefined;
      setAppState((prev) => ({
        ...prev,
        memories: [
          {
            id: `mem-${Date.now()}`,
            key: item.payload.key || "Preference",
            value: item.payload.value || "",
            category: catRaw || "preference",
            updatedAt: new Date().toISOString(),
          },
          ...prev.memories,
        ],
      }));
    } else if (item.kind === "dialer") {
      window.location.href = `tel:${encodeURIComponent(item.payload.phoneNumber || "")}`;
    } else if (item.kind === "message") {
      window.location.href = `sms:${encodeURIComponent(item.payload.recipient || "")}?body=${encodeURIComponent(item.payload.body || "")}`;
    }
    setPendingConfirmations((prev) => prev.filter((c) => c.id !== id));
  };

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "chat", label: "Chat", icon: MessageSquare },
    { id: "productivity", label: "Productivity", icon: CheckSquare },
    { id: "medical", label: "Medical Study", icon: GraduationCap },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#090F1D] px-4 py-6 justify-between">
        <div className="space-y-6">
          <div className="px-3">
            <p className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {appState.settings.assistantName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Personal AI Assistant
            </p>
          </div>

          <nav aria-label="Primary Navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "bg-cyan-50 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 px-2 space-y-2 text-xs text-slate-500 dark:text-slate-400">
          <p>
            Wake phrase: <span className="text-slate-800 dark:text-slate-200">{appState.settings.wakePhrase}</span>
          </p>
          <p className="font-mono-tabular">
            {appState.tasks.filter((t) => !t.completed).length} tasks ·{" "}
            {appState.reminders.filter((r) => !r.completed).length} reminders
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Compact Top Bar (<= 56px mobile) */}
        <header className="sticky top-0 z-30 h-12 lg:h-14 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#070B14]/90 backdrop-blur-md px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 lg:hidden">
            {appState.settings.assistantName}
          </span>
          <span className="hidden lg:inline text-sm font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            {navItems.find((n) => n.id === activeTab)?.label}
          </span>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate("chat", "translate")}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Languages className="h-3.5 w-3.5" />
              Live Translate
            </button>
          </div>
        </header>

        {dueReminderBanner && (
          <div
            role="status"
            className="mx-4 sm:mx-6 lg:mx-8 mt-4 flex items-center justify-between gap-3 rounded-lg border border-cyan-500/40 bg-cyan-50 dark:bg-cyan-950/35 px-4 py-2.5 text-sm text-cyan-900 dark:text-cyan-100"
          >
            <span>{dueReminderBanner}</span>
            <button
              type="button"
              onClick={() => setDueReminderBanner(null)}
              aria-label="Dismiss reminder alert"
              className="p-1 text-cyan-700 dark:text-cyan-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-20 lg:pb-10">
          {activeTab === "home" && (
            <HomeView
              settings={appState.settings}
              orbState={orbState}
              amplitude={amplitude}
              tasks={appState.tasks}
              reminders={appState.reminders}
              timers={appState.timers}
              recentMessages={appState.chatHistory}
              isSending={isSending}
              onOrbPress={toggleVoiceInput}
              onSendCommand={(text) => {
                setActiveTab("chat");
                setChatSubMode("assistant");
                void sendToAssistant(text);
              }}
              onNavigate={handleNavigate}
              onQuickAction={handleQuickAction}
            />
          )}

          {activeTab === "chat" && (
            <ChatView
              settings={appState.settings}
              messages={appState.chatHistory}
              pendingConfirmations={pendingConfirmations}
              voices={voices}
              isSending={isSending}
              isListening={isListening}
              isSpeaking={isSpeaking}
              isSpeechPaused={isSpeechPaused}
              speechError={speechError}
              initialSubMode={chatSubMode}
              onSendMessage={(text) => void sendToAssistant(text)}
              onToggleListen={toggleVoiceInput}
              onSpeakText={speakText}
              onPauseSpeech={pauseSpeech}
              onResumeSpeech={resumeSpeech}
              onStopSpeech={stopSpeech}
              onClearHistory={() =>
                setAppState((prev) => ({
                  ...prev,
                  chatHistory: [
                    {
                      id: `msg-${Date.now()}`,
                      role: "assistant",
                      text: `Conversation cleared. ${prev.settings.assistantName} is ready.`,
                      timestamp: new Date().toISOString(),
                    },
                  ],
                }))
              }
              onConfirmAction={handleConfirmAction}
              onCancelAction={(id) =>
                setPendingConfirmations((prev) => prev.filter((c) => c.id !== id))
              }
              onTranslateActiveChange={setIsTranslating}
              onAmplitudeChange={setAmplitude}
            />
          )}

          {activeTab === "productivity" && (
            <ProductivityView
              settings={appState.settings}
              tasks={appState.tasks}
              reminders={appState.reminders}
              alarms={appState.alarms}
              timers={appState.timers}
              notes={appState.notes}
              onAddTask={(title: string, priority: PriorityLevel, dueDate?: string) =>
                setAppState((prev) => ({
                  ...prev,
                  tasks: [
                    {
                      id: `tsk-${Date.now()}`,
                      title,
                      priority,
                      completed: false,
                      dueDate,
                      createdAt: new Date().toISOString(),
                    },
                    ...prev.tasks,
                  ],
                }))
              }
              onToggleTask={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === id ? { ...t, completed: !t.completed } : t
                  ),
                }))
              }
              onDeleteTask={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  tasks: prev.tasks.filter((t) => t.id !== id),
                }))
              }
              onAddReminder={(title, dueAtIso, recurrence) =>
                setAppState((prev) => ({
                  ...prev,
                  reminders: [
                    {
                      id: `rem-${Date.now()}`,
                      title,
                      dueAtIso,
                      recurrence,
                      completed: false,
                    },
                    ...prev.reminders,
                  ],
                }))
              }
              onToggleReminder={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  reminders: prev.reminders.map((r) =>
                    r.id === id ? { ...r, completed: !r.completed } : r
                  ),
                }))
              }
              onDeleteReminder={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  reminders: prev.reminders.filter((r) => r.id !== id),
                }))
              }
              onAddAlarm={(time24, label) =>
                setAppState((prev) => ({
                  ...prev,
                  alarms: [
                    { id: `alm-${Date.now()}`, time24, label, enabled: true },
                    ...prev.alarms,
                  ],
                }))
              }
              onToggleAlarm={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  alarms: prev.alarms.map((a) =>
                    a.id === id ? { ...a, enabled: !a.enabled } : a
                  ),
                }))
              }
              onDeleteAlarm={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  alarms: prev.alarms.filter((a) => a.id !== id),
                }))
              }
              onAddTimer={(durationSeconds, label) =>
                setAppState((prev) => ({
                  ...prev,
                  timers: [
                    {
                      id: `tmr-${Date.now()}`,
                      label,
                      durationSeconds,
                      remainingSeconds: durationSeconds,
                      running: true,
                      completed: false,
                    },
                    ...prev.timers,
                  ],
                }))
              }
              onToggleTimer={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  timers: prev.timers.map((t) =>
                    t.id === id ? { ...t, running: !t.running } : t
                  ),
                }))
              }
              onResetTimer={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  timers: prev.timers.map((t) =>
                    t.id === id
                      ? {
                          ...t,
                          remainingSeconds: t.durationSeconds,
                          running: false,
                          completed: false,
                        }
                      : t
                  ),
                }))
              }
              onDeleteTimer={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  timers: prev.timers.filter((t) => t.id !== id),
                }))
              }
              onAddNote={(title, content, category, isVoiceNote) =>
                setAppState((prev) => ({
                  ...prev,
                  notes: [
                    {
                      id: `nte-${Date.now()}`,
                      title,
                      content,
                      category,
                      isVoiceNote,
                      updatedAt: new Date().toISOString(),
                    },
                    ...prev.notes,
                  ],
                }))
              }
              onDeleteNote={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  notes: prev.notes.filter((n) => n.id !== id),
                }))
              }
            />
          )}

          {activeTab === "medical" && (
            <MedicalStudyView
              progress={appState.medicalProgress}
              onAdjustTopicProgress={(subject: MedicalSubject, delta: number) =>
                setAppState((prev) => ({
                  ...prev,
                  medicalProgress: prev.medicalProgress.map((p) =>
                    p.subject === subject
                      ? {
                          ...p,
                          completedTopics: Math.max(
                            0,
                            Math.min(p.totalTopics, p.completedTopics + delta)
                          ),
                        }
                      : p
                  ),
                }))
              }
              onRecordQuizAttempt={(subject: MedicalSubject) =>
                setAppState((prev) => ({
                  ...prev,
                  medicalProgress: prev.medicalProgress.map((p) =>
                    p.subject === subject
                      ? { ...p, quizzesAttempted: p.quizzesAttempted + 1 }
                      : p
                  ),
                }))
              }
              onSpeakText={speakText}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              settings={appState.settings}
              memories={appState.memories}
              voices={voices}
              onUpdateSettings={(patch: Partial<AssistantSettings>) =>
                setAppState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, ...patch },
                }))
              }
              onAddMemory={(key, value, category) =>
                setAppState((prev) => ({
                  ...prev,
                  memories: [
                    {
                      id: `mem-${Date.now()}`,
                      key,
                      value,
                      category,
                      updatedAt: new Date().toISOString(),
                    },
                    ...prev.memories,
                  ],
                }))
              }
              onUpdateMemory={(id, key, value) =>
                setAppState((prev) => ({
                  ...prev,
                  memories: prev.memories.map((m) =>
                    m.id === id
                      ? { ...m, key, value, updatedAt: new Date().toISOString() }
                      : m
                  ),
                }))
              }
              onDeleteMemory={(id) =>
                setAppState((prev) => ({
                  ...prev,
                  memories: prev.memories.filter((m) => m.id !== id),
                }))
              }
              onResetAllData={() => setAppState(clearPersistedState())}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom 5-Tab Navigation (h-14 = 56px, <= 15% combined sticky chrome) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#090F1D]/95 backdrop-blur-md grid grid-cols-5"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active
                  ? "text-cyan-600 dark:text-cyan-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-full px-1">{item.label.split(" ")[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
