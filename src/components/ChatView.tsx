import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  Globe,
  Languages,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type {
  AssistantSettings,
  ChatMessage,
  GroundingSource,
  PendingConfirmation,
} from "../types/alone";
import {
  LiveTranslationPanel,
  type LiveVoiceOption,
} from "./LiveTranslationPanel";

interface ChatViewProps {
  settings: AssistantSettings;
  messages: ChatMessage[];
  pendingConfirmations: PendingConfirmation[];
  voices: LiveVoiceOption[];
  isSending: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  isSpeechPaused: boolean;
  speechError: string | null;
  initialSubMode?: "assistant" | "translate" | "search";
  onSendMessage: (text: string) => void;
  onToggleListen: () => void;
  onSpeakText: (text: string) => void;
  onPauseSpeech: () => void;
  onResumeSpeech: () => void;
  onStopSpeech: () => void;
  onClearHistory: () => void;
  onConfirmAction: (id: string) => void;
  onCancelAction: (id: string) => void;
  onTranslateActiveChange?: (active: boolean) => void;
  onAmplitudeChange?: (amp: number) => void;
}

export function ChatView({
  settings,
  messages,
  pendingConfirmations,
  voices,
  isSending,
  isListening,
  isSpeaking,
  isSpeechPaused,
  speechError,
  initialSubMode = "assistant",
  onSendMessage,
  onToggleListen,
  onSpeakText,
  onPauseSpeech,
  onResumeSpeech,
  onStopSpeech,
  onClearHistory,
  onConfirmAction,
  onCancelAction,
  onTranslateActiveChange,
  onAmplitudeChange,
}: ChatViewProps) {
  const [subMode, setSubMode] = useState<"assistant" | "translate" | "search">(
    initialSubMode
  );
  const [draft, setDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<{
    answer: string;
    sources: GroundingSource[];
  } | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode]);

  useEffect(() => {
    if (subMode === "assistant") {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, subMode]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    setDraft("");
    onSendMessage(trimmed);
  };

  const handleWebSearch = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed || searchLoading) return;
    setSearchLoading(true);
    setSearchError(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: trimmed,
          language:
            settings.responseLanguage === "auto" ? "English" : settings.responseLanguage,
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        sources?: GroundingSource[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Web search failed.");
      }
      setSearchResult({
        answer: data.answer || "",
        sources: data.sources || [],
      });
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setSearchLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-mode switcher & TTS playback bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Conversation mode"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#0D1424] border border-slate-300/60 dark:border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subMode === "assistant"}
            onClick={() => setSubMode("assistant")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subMode === "assistant"
                ? "bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-sm"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Assistant Chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === "translate"}
            onClick={() => setSubMode("translate")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subMode === "translate"
                ? "bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-sm"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Languages className="h-3.5 w-3.5" />
            Live Translation
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === "search"}
            onClick={() => setSubMode("search")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subMode === "search"
                ? "bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-sm"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Web Search
          </button>
        </div>

        <div className="flex items-center gap-2">
          {isSpeaking && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-50 dark:bg-cyan-950/30 px-3 py-1.5 text-xs text-cyan-900 dark:text-cyan-100">
              <Volume2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>{isSpeechPaused ? "Speech Paused" : "Speaking"}</span>
              {isSpeechPaused ? (
                <button
                  type="button"
                  onClick={onResumeSpeech}
                  aria-label="Resume speech"
                  className="p-1 hover:text-cyan-600"
                >
                  <Play className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPauseSpeech}
                  aria-label="Pause speech"
                  className="p-1 hover:text-cyan-600"
                >
                  <Pause className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onStopSpeech}
                aria-label="Stop speech"
                className="p-1 text-red-600 dark:text-red-400 hover:opacity-80"
              >
                <Square className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {subMode === "assistant" && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear History
            </button>
          )}
        </div>
      </div>

      {speechError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <MicOff className="h-4 w-4 shrink-0" />
          <span>{speechError}</span>
        </div>
      )}

      {subMode === "translate" && (
        <LiveTranslationPanel
          voices={voices}
          defaultVoice={settings.liveVoiceName}
          onActiveChange={onTranslateActiveChange}
          onAmplitudeChange={onAmplitudeChange}
        />
      )}

      {subMode === "search" && (
        <section
          aria-label="Web Research Engine"
          className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-4"
        >
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Web Search & Grounded Knowledge
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Retrieves current web results via Google Search grounding and distinguishes live findings from general knowledge.
            </p>
          </div>
          <form onSubmit={handleWebSearch} className="flex flex-col sm:flex-row gap-2">
            <label htmlFor="web-search-input" className="sr-only">
              Web search query
            </label>
            <input
              id="web-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search recent medical guidelines, news, or facts..."
              className="flex-1 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-4 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={searchLoading || !searchQuery.trim()}
              className="min-h-[44px] px-5 rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-50 whitespace-nowrap"
            >
              {searchLoading ? "Searching..." : "Search Web"}
            </button>
          </form>

          {searchError && (
            <p className="text-sm text-red-600 dark:text-red-400">{searchError}</p>
          )}

          {searchResult && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-4">
              <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                {searchResult.answer}
              </div>
              {searchResult.sources.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Retrieved Sources
                  </p>
                  <ul className="space-y-1.5">
                    {searchResult.sources.map((src, idx) => (
                      <li key={`${src.uri}-${idx}`}>
                        <a
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-cyan-700 dark:text-cyan-400 hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          <span>{src.title || src.uri}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {subMode === "assistant" && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] flex flex-col">
          {/* Pending confirmations for sensitive Android/Memory actions */}
          {pendingConfirmations.length > 0 && (
            <div className="border-b border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-cyan-50/40 dark:bg-cyan-950/20">
              {pendingConfirmations.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-500/40 bg-white dark:bg-[#080E1A] p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {item.detail}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onConfirmAction(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => onCancelAction(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Message transcript */}
          <div className="p-5 space-y-5 max-h-[540px] overflow-y-auto">
            {messages.map((msg) => (
              <article
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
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

                <div
                  className={`max-w-3xl rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-cyan-600 text-white dark:bg-cyan-500/20 dark:text-cyan-50 border border-cyan-600 dark:border-cyan-500/40"
                      : "bg-slate-50 dark:bg-[#080E1A] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {msg.text}

                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1">
                      {msg.actions.map((act) => (
                        <div
                          key={act.id}
                          className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2"
                        >
                          <span className="font-mono-tabular text-cyan-700 dark:text-cyan-400">
                            {act.toolName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{act.summary}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Sources
                      </p>
                      {msg.sources.map((src, i) => (
                        <a
                          key={`${src.uri}-${i}`}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1.5 text-xs text-cyan-700 dark:text-cyan-400 hover:underline"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" />
                          <span className="truncate">{src.title || src.uri}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {msg.role === "assistant" && (
                  <button
                    type="button"
                    onClick={() => onSpeakText(msg.text)}
                    aria-label={`Speak message from ${settings.assistantName}`}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-400"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Read aloud
                  </button>
                )}
              </article>
            ))}

            {isSending && (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {settings.assistantName} is thinking...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input composer */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200 dark:border-slate-800 p-4 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={onToggleListen}
              aria-label={isListening ? "Stop voice input" : "Start voice input"}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
                isListening
                  ? "bg-red-600 border-red-600 text-white"
                  : "border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>

            <label htmlFor="chat-composer-input" className="sr-only">
              Message {settings.assistantName}
            </label>
            <input
              id="chat-composer-input"
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${settings.assistantName} in English, Urdu, or Roman Urdu...`}
              className="flex-1 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
            />

            <button
              type="submit"
              disabled={isSending || !draft.trim()}
              aria-label="Send message"
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-40 shrink-0"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
