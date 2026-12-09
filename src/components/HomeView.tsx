import { FormEvent, useEffect, useState } from "react";
import {
  ArrowRight,
  BatteryCharging,
  CheckCircle2,
  Clock,
  MapPin,
  Mic,
  Send,
  Sparkles,
  Timer,
  Youtube,
} from "lucide-react";
import type {
  AssistantOrbState,
  AssistantSettings,
  ChatMessage,
  NavTab,
  ReminderItem,
  TaskItem,
  TimerItem,
} from "../types/alone";
import { formatCountdown } from "../utils/commandEngine";
import { VoiceOrb } from "./VoiceOrb";

interface HomeViewProps {
  settings: AssistantSettings;
  orbState: AssistantOrbState;
  amplitude: number;
  tasks: TaskItem[];
  reminders: ReminderItem[];
  timers: TimerItem[];
  recentMessages: ChatMessage[];
  isSending: boolean;
  onOrbPress: () => void;
  onSendCommand: (text: string) => void;
  onNavigate: (tab: NavTab, subMode?: string) => void;
  onQuickAction: (actionId: string) => void;
}

export function HomeView({
  settings,
  orbState,
  amplitude,
  tasks,
  reminders,
  timers,
  recentMessages,
  isSending,
  onOrbPress,
  onSendCommand,
  onNavigate,
  onQuickAction,
}: HomeViewProps) {
  const [commandInput, setCommandInput] = useState("");
  const [now, setNow] = useState(() => new Date());
  const [batteryInfo, setBatteryInfo] = useState<{
    supported: boolean;
    levelPercent?: number;
    charging?: boolean;
  }>({ supported: false });

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const navWithBattery = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener: (type: string, fn: () => void) => void;
        removeEventListener: (type: string, fn: () => void) => void;
      }>;
    };

    if (!navWithBattery.getBattery) {
      return;
    }

    let batteryObj: Awaited<ReturnType<NonNullable<typeof navWithBattery.getBattery>>> | null = null;
    const sync = () => {
      if (!active || !batteryObj) return;
      setBatteryInfo({
        supported: true,
        levelPercent: Math.round(batteryObj.level * 100),
        charging: batteryObj.charging,
      });
    };

    navWithBattery
      .getBattery()
      .then((b) => {
        batteryObj = b;
        sync();
        b.addEventListener("levelchange", sync);
        b.addEventListener("chargingchange", sync);
      })
      .catch(() => {
        if (active) setBatteryInfo({ supported: false });
      });

    return () => {
      active = false;
      if (batteryObj) {
        batteryObj.removeEventListener("levelchange", sync);
        batteryObj.removeEventListener("chargingchange", sync);
      }
    };
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = commandInput.trim();
    if (!trimmed || isSending) return;
    setCommandInput("");
    onSendCommand(trimmed);
  };

  const pendingTasks = tasks.filter((t) => !t.completed);
  const completedTasks = tasks.filter((t) => t.completed);
  const activeTimer = timers.find((t) => t.running && !t.completed);

  return (
    <div className="flex flex-col gap-6">
      {/* Top status strip: date/time, battery/device telemetry, daily counts */}
      <div className="order-2 md:order-1 grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] px-5 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Local Date & Time</p>
            <p className="mt-1 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
              {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {now.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}
            </p>
          </div>
          <Clock className="h-5 w-5 text-cyan-600 dark:text-cyan-400 shrink-0" />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] px-5 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Daily Task Summary</p>
            <p className="mt-1 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
              {pendingTasks.length} pending
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {completedTasks.length} completed · {reminders.filter((r) => !r.completed).length} reminders
            </p>
          </div>
          <CheckCircle2 className="h-5 w-5 text-cyan-600 dark:text-cyan-400 shrink-0" />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] px-5 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Device & Power</p>
            <p className="mt-1 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
              {batteryInfo.supported ? `${batteryInfo.levelPercent}%` : "Web Companion"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {batteryInfo.supported
                ? batteryInfo.charging
                  ? "Charging · Browser Battery API"
                  : "On Battery · Browser Battery API"
                : `Wake phrase: ${settings.wakePhrase}`}
            </p>
          </div>
          <BatteryCharging className="h-5 w-5 text-cyan-600 dark:text-cyan-400 shrink-0" />
        </div>
      </div>

      {/* Central Orb & Command Stage */}
      <div className="order-1 md:order-2 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section
          aria-label="Assistant Voice Stage"
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 sm:p-8 flex flex-col justify-between gap-5"
        >
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {settings.assistantName} Personal Assistant
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              English, Urdu & Roman Urdu · Voice commands, device intents & MBBS study
            </p>
          </div>

          <div className="py-4 flex flex-col items-center justify-center gap-5">
            <VoiceOrb
              state={orbState}
              amplitude={amplitude}
              assistantName={settings.assistantName}
              onPress={onOrbPress}
            />

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOrbPress}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Mic className="h-4 w-4" />
                {orbState === "listening" ? "Stop Listening" : "Tap to Speak"}
              </button>
              <button
                type="button"
                onClick={() => onQuickAction("briefing")}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                Daily Briefing
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2">
            <label htmlFor="home-command-input" className="sr-only">
              Type a command or question for {settings.assistantName}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="home-command-input"
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder={`Ask ${settings.assistantName} anything or give a command (e.g. "Remind me to study anatomy at 7 PM")`}
                className="flex-1 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={isSending || !commandInput.trim()}
                aria-label="Send command"
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>

        {/* Right column: Conversation Preview & Quick Actions */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <section
            aria-label="Conversation Preview"
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Recent Conversation
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate("chat")}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline"
                >
                  Open Chat
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-3">
                {recentMessages.slice(-3).map((msg) => (
                  <div
                    key={msg.id}
                    className="border-b border-slate-100 dark:border-slate-800/70 pb-3 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                      <span>{msg.role === "user" ? "You" : settings.assistantName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200 line-clamp-3 leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {activeTimer && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <Timer className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                  <span>{activeTimer.label}</span>
                </div>
                <span className="font-mono-tabular text-sm font-semibold text-cyan-700 dark:text-cyan-300">
                  {formatCountdown(activeTimer.remainingSeconds)}
                </span>
              </div>
            )}
          </section>

          <section
            aria-label="Quick Action Shortcuts"
            className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Quick Actions
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onQuickAction("youtube")}
                className="min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left text-sm text-slate-800 dark:text-slate-200 transition-colors"
              >
                <Youtube className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span className="truncate">Open YouTube</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickAction("maps")}
                className="min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left text-sm text-slate-800 dark:text-slate-200 transition-colors"
              >
                <MapPin className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span className="truncate">Open Maps</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickAction("timer25")}
                className="min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left text-sm text-slate-800 dark:text-slate-200 transition-colors"
              >
                <Timer className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span className="truncate">25m Focus Timer</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("medical")}
                className="min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left text-sm text-slate-800 dark:text-slate-200 transition-colors"
              >
                <Sparkles className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span className="truncate">MBBS Study</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
