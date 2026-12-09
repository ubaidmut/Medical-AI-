import { useEffect, useRef, useState } from "react";
import { Languages, Mic, MicOff, Square, Volume2 } from "lucide-react";
import {
  computeRmsAmplitude,
  float32ToInt16Base64,
  GaplessPcmPlayer,
} from "../utils/pcmAudio";

export interface LiveVoiceOption {
  id: string;
  display_name: string;
  gender: string;
  language_code: string;
}

interface TranslationTurn {
  id: string;
  direction: "input" | "output";
  text: string;
  timestamp: string;
}

interface LiveTranslationPanelProps {
  voices: LiveVoiceOption[];
  defaultVoice: string;
  onAmplitudeChange?: (amp: number) => void;
  onActiveChange?: (active: boolean) => void;
}

const TARGET_LANGUAGES = [
  { code: "ur", label: "Urdu" },
  { code: "en", label: "English" },
  { code: "ar", label: "Arabic" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "tr", label: "Turkish" },
  { code: "zh", label: "Mandarin Chinese" },
  { code: "ja", label: "Japanese" },
  { code: "hi", label: "Hindi" },
];

export function LiveTranslationPanel({
  voices,
  defaultVoice,
  onAmplitudeChange,
  onActiveChange,
}: LiveTranslationPanelProps) {
  const [targetLang, setTargetLang] = useState("ur");
  const [selectedVoice, setSelectedVoice] = useState<string>(defaultVoice || "mirror");
  const [status, setStatus] = useState<"idle" | "connecting" | "streaming" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turns, setTurns] = useState<TranslationTurn[]>([]);
  const [micLevel, setMicLevel] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<GaplessPcmPlayer | null>(null);
  const activeRef = useRef(false);

  const stopSession = () => {
    activeRef.current = false;
    onActiveChange?.(false);
    onAmplitudeChange?.(0);
    setMicLevel(0);

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (inputCtxRef.current && inputCtxRef.current.state !== "closed") {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING) {
        wsRef.current.close();
      }
      wsRef.current = null;
    }
    if (playerRef.current) {
      playerRef.current.close();
      playerRef.current = null;
    }
    setStatus((prev) => (prev === "error" ? "error" : "idle"));
  };

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, []);

  const appendTranscript = (direction: "input" | "output", text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setTurns((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.direction === direction) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${trimmed}`.trim(),
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          direction,
          text: trimmed,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ];
    });
  };

  const startSession = async () => {
    stopSession();
    setErrorMessage(null);
    setStatus("connecting");

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      setErrorMessage("Microphone audio capture is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({
        targetLanguageCode: targetLang,
        voiceName: selectedVoice,
      });
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live-translate?${params.toString()}`);
      wsRef.current = ws;

      const player = new GaplessPcmPlayer();
      playerRef.current = player;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      source.connect(processor);
      processor.connect(inputCtx.destination);

      ws.onopen = () => {
        activeRef.current = true;
        setStatus("streaming");
        onActiveChange?.(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            data?: string;
            text?: string;
            message?: string;
          };
          if (msg.type === "audio" && msg.data) {
            player.enqueueBase64Chunk(msg.data);
          } else if (msg.type === "inputTranscript" && msg.text) {
            appendTranscript("input", msg.text);
          } else if (msg.type === "outputTranscript" && msg.text) {
            appendTranscript("output", msg.text);
          } else if (msg.type === "interrupted") {
            player.interrupt();
          } else if (msg.type === "error") {
            setErrorMessage(msg.message || "Live translation error.");
            setStatus("error");
            stopSession();
          } else if (msg.type === "closed") {
            stopSession();
          }
        } catch {
          // Ignore invalid JSON frames
        }
      };

      ws.onerror = () => {
        setErrorMessage("WebSocket connection failed. Verify server and API key configuration.");
        setStatus("error");
        stopSession();
      };

      ws.onclose = () => {
        if (activeRef.current) {
          stopSession();
        }
      };

      processor.onaudioprocess = (event) => {
        if (!activeRef.current || ws.readyState !== WebSocket.OPEN) return;
        const channel = event.inputBuffer.getChannelData(0);
        const amp = computeRmsAmplitude(channel);
        setMicLevel(amp);
        onAmplitudeChange?.(amp);
        const base64 = float32ToInt16Base64(channel);
        ws.send(JSON.stringify({ audio: base64 }));
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Microphone permission was denied or unavailable.";
      setErrorMessage(msg);
      setStatus("error");
      stopSession();
    }
  };

  const targetLanguageLabel =
    TARGET_LANGUAGES.find((l) => l.code === targetLang)?.label ?? targetLang;

  return (
    <section
      aria-label="Live Speech Translation"
      className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Languages className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Live Speech-to-Speech Translation
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Real-time interpreter streaming 16 kHz PCM audio input and 24 kHz translated speech output.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status === "streaming" || status === "connecting" ? (
            <button
              type="button"
              onClick={stopSession}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="h-4 w-4" />
              Stop Translation
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startSession()}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="h-4 w-4" />
              Start Live Translation
            </button>
          )}
        </div>
      </div>

      {/* Explicit active microphone notice (never silently records) */}
      {status === "streaming" && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-500/40 bg-cyan-50 dark:bg-cyan-950/40 px-4 py-3 text-sm"
        >
          <div className="flex items-center gap-3 text-cyan-900 dark:text-cyan-100">
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-500 animate-pulse" aria-hidden="true" />
            <span className="font-medium">
              Microphone Active — Translating live into {targetLanguageLabel}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-24 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden" aria-label="Microphone level">
              <div
                className="h-full bg-cyan-500 transition-all duration-75"
                style={{ width: `${Math.round(micLevel * 100)}%` }}
              />
            </div>
            <button
              type="button"
              onClick={stopSession}
              className="text-xs font-semibold text-red-700 dark:text-red-300 hover:underline whitespace-nowrap"
            >
              Mute & Stop
            </button>
          </div>
        </div>
      )}

      {status === "connecting" && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
          Connecting WebSocket session to Gemini Live Translate...
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          <MicOff className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Configuration controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="live-target-lang"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Target Language
          </label>
          <select
            id="live-target-lang"
            value={targetLang}
            disabled={status === "streaming" || status === "connecting"}
            onChange={(e) => setTargetLang(e.target.value)}
            className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
          >
            {TARGET_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="live-voice-select"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Interpreter Voice
          </label>
          <select
            id="live-voice-select"
            value={selectedVoice}
            disabled={status === "streaming" || status === "connecting"}
            onChange={(e) => setSelectedVoice(e.target.value)}
            className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
          >
            <option value="mirror">Mirror Speaker Voice (Default)</option>
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.display_name} ({v.gender})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live transcription feed */}
      <div className="border-t border-slate-200 dark:border-slate-800/80 pt-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            Live Interpreter Transcript
          </h3>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => setTurns([])}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Clear transcript
            </button>
          )}
        </div>

        {turns.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            Start Live Translation and speak naturally in English, Urdu, or another language. Source speech and translated audio transcripts appear here in real time.
          </p>
        ) : (
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`rounded-lg px-4 py-3 border text-sm ${
                  turn.direction === "input"
                    ? "bg-slate-50 dark:bg-[#080E1A] border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                    : "bg-cyan-50/60 dark:bg-cyan-950/25 border-cyan-200 dark:border-cyan-800/50 text-slate-900 dark:text-slate-100"
                }`}
              >
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span>{turn.direction === "input" ? "Spoken Input" : `Translated (${targetLanguageLabel})`}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{turn.timestamp}</span>
                </div>
                <p className="leading-relaxed">{turn.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
