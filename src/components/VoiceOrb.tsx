import { Mic, Radio, Sparkles, Volume2 } from "lucide-react";
import type { AssistantOrbState } from "../types/alone";

interface VoiceOrbProps {
  state: AssistantOrbState;
  amplitude: number;
  assistantName: string;
  onPress: () => void;
  size?: "sm" | "lg";
}

export function VoiceOrb({
  state,
  amplitude,
  assistantName,
  onPress,
  size = "lg",
}: VoiceOrbProps) {
  const isLarge = size === "lg";
  const ringScale = 1 + Math.min(0.24, amplitude * 0.25);

  const stateLabel: Record<AssistantOrbState, string> = {
    idle: `Tap to speak with ${assistantName}`,
    listening: "Listening — Tap to stop",
    thinking: "Processing command",
    speaking: "Speaking — Tap to interrupt",
    translating: "Live Translation Active",
  };

  const ringStroke =
    state === "listening"
      ? "stroke-cyan-400"
      : state === "translating"
        ? "stroke-sky-400"
        : state === "speaking"
          ? "stroke-blue-400"
          : state === "thinking"
            ? "stroke-cyan-300"
            : "stroke-cyan-500/70";

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={onPress}
        aria-label={stateLabel[state]}
        data-testid="voice-orb-button"
        data-orb-state={state}
        className={`group relative flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400 transition-transform duration-150 active:scale-95 ${
          isLarge ? "h-44 w-44 sm:h-48 sm:w-48" : "h-24 w-24"
        }`}
      >
        {/* Outer reactive energy ring */}
        <svg
          viewBox="0 0 200 200"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full pointer-events-none transition-transform duration-150"
          style={{ transform: `scale(${state === "idle" ? 1 : ringScale})` }}
        >
          <circle
            cx="100"
            cy="100"
            r="92"
            fill="none"
            className="stroke-cyan-500/20 dark:stroke-cyan-400/20"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
          <circle
            cx="100"
            cy="100"
            r="78"
            fill="none"
            className={`${ringStroke} transition-colors duration-200`}
            strokeWidth={state === "idle" ? "2" : "3.5"}
            strokeDasharray={state === "thinking" ? "44 20" : "none"}
          />
          <circle
            cx="100"
            cy="100"
            r="64"
            fill="none"
            className="stroke-sky-500/35 dark:stroke-sky-300/30"
            strokeWidth="1"
          />
        </svg>

        {/* Core tactile button */}
        <span
          className={`relative z-10 flex flex-col items-center justify-center rounded-full border transition-colors duration-200 ${
            isLarge ? "h-28 w-28 sm:h-32 sm:w-32" : "h-16 w-16"
          } ${
            state === "idle"
              ? "bg-white dark:bg-[#0D1629] border-cyan-600/30 dark:border-cyan-400/40 text-cyan-700 dark:text-cyan-300 group-hover:border-cyan-500"
              : "bg-cyan-600 dark:bg-cyan-500 border-cyan-400 text-white"
          }`}
        >
          {state === "speaking" ? (
            <Volume2 className={isLarge ? "h-8 w-8" : "h-6 w-6"} />
          ) : state === "translating" ? (
            <Radio className={isLarge ? "h-8 w-8" : "h-6 w-6"} />
          ) : state === "thinking" ? (
            <Sparkles className={isLarge ? "h-8 w-8" : "h-6 w-6"} />
          ) : (
            <Mic className={isLarge ? "h-8 w-8" : "h-6 w-6"} />
          )}
          {isLarge && (
            <span className="mt-1.5 text-xs font-medium tracking-wide">
              {state === "idle"
                ? "Speak"
                : state === "listening"
                  ? "Listening"
                  : state === "thinking"
                    ? "Thinking"
                    : state === "speaking"
                      ? "Speaking"
                      : "Translating"}
            </span>
          )}
        </span>
      </button>
      {isLarge && (
        <p className="text-xs text-slate-600 dark:text-slate-400 text-center">
          {stateLabel[state]}
        </p>
      )}
    </div>
  );
}
