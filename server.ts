import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocket, WebSocketServer } from "ws";
import {
  Content,
  FunctionDeclaration,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() ?? "";
}

// Shared module-scope Gemini clients (per gemini-api guidelines)
const ai = new GoogleGenAI({
  apiKey: getApiKey(),
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Smart Command Engine Function Declarations
const assistantTools: FunctionDeclaration[] = [
  {
    name: "create_reminder",
    description:
      "Create a scheduled reminder for the user. Only call when both the task/title and time/date are clear; otherwise ask a concise clarifying question first.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "What to remind the user about." },
        dueAtIso: {
          type: Type.STRING,
          description: "ISO 8601 date-time string or clear time description such as '2026-12-08T19:00:00'.",
        },
        recurrence: {
          type: Type.STRING,
          description: "Optional recurrence: none, daily, or weekly.",
        },
      },
      required: ["title", "dueAtIso"],
    },
  },
  {
    name: "create_alarm",
    description: "Set an alarm for a specific clock time (HH:MM in 24h format).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        time24: { type: Type.STRING, description: "Time in 24-hour HH:MM format, e.g. '18:00'." },
        label: { type: Type.STRING, description: "Short alarm label." },
      },
      required: ["time24"],
    },
  },
  {
    name: "create_timer",
    description: "Start a countdown timer for a given number of minutes and/or seconds.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        durationSeconds: {
          type: Type.INTEGER,
          description: "Total duration in seconds (e.g. 1800 for 30 minutes).",
        },
        label: { type: Type.STRING, description: "Timer label." },
      },
      required: ["durationSeconds"],
    },
  },
  {
    name: "create_task",
    description: "Add a daily task to the user's to-do list.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Task description." },
        priority: {
          type: Type.STRING,
          description: "Priority level: low, medium, or high.",
        },
        dueDate: { type: Type.STRING, description: "Optional YYYY-MM-DD due date." },
      },
      required: ["title"],
    },
  },
  {
    name: "complete_task",
    description: "Mark an existing task as completed by matching its title or ID.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Task title substring or ID." },
      },
      required: ["query"],
    },
  },
  {
    name: "get_tasks",
    description: "Retrieve the user's current tasks, optionally filtered by status.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          description: "Filter: all, pending, or completed.",
        },
      },
    },
  },
  {
    name: "create_note",
    description: "Save a quick note in the user's productivity notebook.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Short note title." },
        content: { type: Type.STRING, description: "Note body text." },
        category: { type: Type.STRING, description: "Category such as General, Medical, or Personal." },
      },
      required: ["title", "content"],
    },
  },
  {
    name: "get_current_time",
    description: "Get the current local date, time, and timezone.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "open_app",
    description:
      "Prepare an Android app launch intent or web deep link (e.g. YouTube, Google Maps, Browser, Camera, Settings, or a package name). Note: on web preview, opens safe web target or reports Android intent readiness.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        appName: { type: Type.STRING, description: "App name or Android package name." },
      },
      required: ["appName"],
    },
  },
  {
    name: "open_dialer",
    description:
      "Prepare the phone dialer with a selected phone number. Always ask for user confirmation before initiating.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        phoneNumber: { type: Type.STRING, description: "Phone number to prefill in dialer." },
        contactName: { type: Type.STRING, description: "Optional contact label." },
      },
      required: ["phoneNumber"],
    },
  },
  {
    name: "prepare_message",
    description:
      "Prepare an SMS/message draft for user review and confirmation before opening the messaging app.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        recipient: { type: Type.STRING, description: "Recipient name or number." },
        body: { type: Type.STRING, description: "Draft message text." },
      },
      required: ["recipient", "body"],
    },
  },
  {
    name: "open_maps",
    description: "Open Google Maps for a destination or place search.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Location, address, or place query." },
      },
      required: ["query"],
    },
  },
  {
    name: "request_save_memory",
    description:
      "Propose saving a user preference, study goal, or routine to personal memory. Requires user consent; never store passwords or confidential credentials.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        key: { type: Type.STRING, description: "Short memory label." },
        value: { type: Type.STRING, description: "Memory content to remember." },
        category: {
          type: Type.STRING,
          description: "Category: preference, study, routine, or goal.",
        },
      },
      required: ["key", "value"],
    },
  },
];

function buildAssistantSystemInstruction(params: {
  assistantName?: string;
  responseLanguage?: string;
  memories?: Array<{ key: string; value: string }>;
  taskSummary?: string;
  currentDateTime?: string;
}): string {
  const name = params.assistantName?.trim() || "ALONE";
  const lang = params.responseLanguage || "auto";
  const memoryBlock =
    params.memories && params.memories.length > 0
      ? `\nApproved Personal Memory:\n${params.memories
          .map((m) => `- ${m.key}: ${m.value}`)
          .join("\n")}`
      : "";
  const taskBlock = params.taskSummary ? `\nCurrent Productivity Snapshot:\n${params.taskSummary}` : "";

  return `You are ${name}, an intelligent, calm, JARVIS-inspired personal AI assistant.
Personality & Language Rules:
- Be natural, friendly, confident, concise by default, and thorough when the user asks for detail.
- Communicate fluently in English and Urdu, and understand Roman Urdu effortlessly.
- Do NOT respond in Hindi unless the user explicitly asks for Hindi.
- Preferred response language setting: ${lang}.
- Current reference date/time: ${params.currentDateTime || new Date().toISOString()}.
- Ask a short clarifying question if a reminder/alarm/action command is missing critical details (like time or target).
- Never claim an Android device action or reminder succeeded unless the tool call actually returned success. For sensitive actions (sending messages, calling numbers, saving memory), respect user confirmation.
- For medical/MBBS questions: teach clearly with clinical correlation, distinguish established medical facts from uncertainty, never invent textbook citations, and never claim to diagnose a real patient.
${memoryBlock}${taskBlock}`;
}

function collectAndroidProjectFiles(rootDir: string, currentDir = rootDir): Array<{ path: string; content: string }> {
  if (!fs.existsSync(currentDir)) return [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const files: Array<{ path: string; content: string }> = [];
  for (const entry of entries) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectAndroidProjectFiles(rootDir, full));
    } else {
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      files.push({
        path: rel,
        content: fs.readFileSync(full, "utf-8"),
      });
    }
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(getApiKey()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/voices", async (_req, res) => {
    const fallbackVoices = [
      { id: "Zephyr", display_name: "Zephyr", gender: "female", language_code: "en-US", description: "Clear, warm conversational voice" },
      { id: "Puck", display_name: "Puck", gender: "male", language_code: "en-US", description: "Crisp, energetic assistant voice" },
      { id: "Charon", display_name: "Charon", gender: "male", language_code: "en-US", description: "Calm, composed JARVIS-like voice" },
      { id: "Kore", display_name: "Kore", gender: "female", language_code: "en-US", description: "Balanced, articulate voice" },
      { id: "Fenrir", display_name: "Fenrir", gender: "male", language_code: "en-US", description: "Deep, steady studio voice" },
      { id: "Aoede", display_name: "Aoede", gender: "female", language_code: "en-US", description: "Bright, expressive voice" },
    ];

    if (!getApiKey()) {
      res.json({ voices: fallbackVoices, source: "fallback" });
      return;
    }

    try {
      const result = await liveAi.voices.list({
        type: ["prebuilt"],
        page_size: 40,
      });
      const voices = (result.voices ?? []).map((v) => ({
        id: v.id,
        display_name: v.display_name || v.id,
        gender: v.gender || "neutral",
        language_code: v.language_code || "en-US",
        description: v.description || "",
      }));
      res.json({ voices: voices.length > 0 ? voices : fallbackVoices, source: "live_api" });
    } catch {
      res.json({ voices: fallbackVoices, source: "fallback" });
    }
  });

  app.post("/api/assistant/chat", async (req, res) => {
    if (!getApiKey()) {
      res.status(503).json({
        error: "Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    try {
      const {
        contents,
        assistantName,
        responseLanguage,
        memories,
        taskSummary,
        enableWebSearch = true,
        currentDateTime,
      } = req.body as {
        contents: Content[];
        assistantName?: string;
        responseLanguage?: string;
        memories?: Array<{ key: string; value: string }>;
        taskSummary?: string;
        enableWebSearch?: boolean;
        currentDateTime?: string;
      };

      if (!Array.isArray(contents) || contents.length === 0) {
        res.status(400).json({ error: "contents array is required." });
        return;
      }

      const tools = enableWebSearch
        ? [{ googleSearch: {} }, { functionDeclarations: assistantTools }]
        : [{ functionDeclarations: assistantTools }];

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents,
        config: {
          systemInstruction: buildAssistantSystemInstruction({
            assistantName,
            responseLanguage,
            memories,
            taskSummary,
            currentDateTime,
          }),
          tools,
          ...(enableWebSearch
            ? { toolConfig: { includeServerSideToolInvocations: true } }
            : {}),
        },
      });

      const assistantContent = response.candidates?.[0]?.content ?? null;
      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

      res.json({
        replyText: response.text ?? "",
        functionCalls: response.functionCalls ?? [],
        groundingChunks,
        assistantContent,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to reach Gemini API.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/assistant/tool-response", async (req, res) => {
    if (!getApiKey()) {
      res.status(503).json({
        error: "Gemini API key is not configured.",
      });
      return;
    }

    try {
      const {
        contents,
        assistantName,
        responseLanguage,
        memories,
        taskSummary,
        enableWebSearch = true,
        currentDateTime,
      } = req.body as {
        contents: Content[];
        assistantName?: string;
        responseLanguage?: string;
        memories?: Array<{ key: string; value: string }>;
        taskSummary?: string;
        enableWebSearch?: boolean;
        currentDateTime?: string;
      };

      const tools = enableWebSearch
        ? [{ googleSearch: {} }, { functionDeclarations: assistantTools }]
        : [{ functionDeclarations: assistantTools }];

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents,
        config: {
          systemInstruction: buildAssistantSystemInstruction({
            assistantName,
            responseLanguage,
            memories,
            taskSummary,
            currentDateTime,
          }),
          tools,
          ...(enableWebSearch
            ? { toolConfig: { includeServerSideToolInvocations: true } }
            : {}),
        },
      });

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

      res.json({
        replyText: response.text ?? "",
        functionCalls: response.functionCalls ?? [],
        groundingChunks,
        assistantContent: response.candidates?.[0]?.content ?? null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Tool response continuation failed.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/search", async (req, res) => {
    if (!getApiKey()) {
      res.status(503).json({ error: "Gemini API key is not configured." });
      return;
    }

    try {
      const { query, language = "English" } = req.body as {
        query?: string;
        language?: string;
      };
      if (!query || !query.trim()) {
        res.status(400).json({ error: "Search query is required." });
        return;
      }

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: query.trim(),
        config: {
          systemInstruction: `You are ALONE's Web Research engine.
Answer in ${language} (use English or Urdu if requested; never Hindi unless asked).
Clearly distinguish live Google Search findings from general background knowledge, summarize concisely with bullet points, and never fabricate source links.`,
          tools: [{ googleSearch: {} }],
        },
      });

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

      res.json({
        answer: response.text ?? "",
        sources: groundingChunks
          .map((c) => c.web)
          .filter((w): w is { uri: string; title: string } => Boolean(w?.uri)),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Web search failed.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/medical/study", async (req, res) => {
    if (!getApiKey()) {
      res.status(503).json({ error: "Gemini API key is not configured." });
      return;
    }

    try {
      const {
        subject,
        mode,
        prompt,
        language = "English",
        studentAnswer,
        questionContext,
      } = req.body as {
        subject: string;
        mode: string;
        prompt: string;
        language?: string;
        studentAnswer?: string;
        questionContext?: string;
      };

      if (!subject || !prompt?.trim()) {
        res.status(400).json({ error: "Subject and prompt are required." });
        return;
      }

      const systemInstruction = `You are ALONE Medical Tutor for an MBBS student studying ${subject}.
Mode: ${mode}. Language preference: ${language} (support English, Urdu script, and Roman Urdu; never Hindi unless asked).
Medical Integrity Rules:
1. Teach at MBBS undergraduate/clinical proficiency level with clear physiological/anatomical mechanisms and clinical correlations.
2. Explicitly distinguish established medical consensus from areas of clinical uncertainty or variation.
3. NEVER invent textbook page numbers, edition citations, or fabricated studies.
4. NEVER claim to diagnose or prescribe for a real patient; frame clinical vignettes strictly as educational scenarios.
5. For MCQs, include 4 clear options (A-D), the correct answer clearly separated under "Answer & Rationale", and why distractors are wrong.
6. For SEQs, structure the answer with crisp exam-scoring headings and mark-worthy keywords.
7. For Flashcards, format cleanly as Front / Back pairs.
8. When checking a student's answer, validate what is right, gently correct misconceptions, and show the model answer.`;

      const fullPrompt = studentAnswer
        ? `Question/Topic:\n${questionContext || prompt}\n\nStudent's Attempt:\n${studentAnswer}\n\nEvaluate the student's answer and explain any mistakes.`
        : prompt.trim();

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: fullPrompt,
        config: { systemInstruction },
      });

      res.json({ content: response.text ?? "" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Medical tutor request failed.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/productivity/summary", async (req, res) => {
    if (!getApiKey()) {
      res.status(503).json({ error: "Gemini API key is not configured." });
      return;
    }

    try {
      const { period, tasks, reminders, notesCount, language = "English" } = req.body as {
        period: "morning" | "evening" | "daily";
        tasks: Array<{ title: string; priority: string; completed: boolean }>;
        reminders: Array<{ title: string; dueAtIso: string; completed: boolean }>;
        notesCount: number;
        language?: string;
      };

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Generate a concise ${period} briefing in ${language} based strictly on this real user data:
Tasks: ${JSON.stringify(tasks)}
Reminders: ${JSON.stringify(reminders)}
Saved Notes Count: ${notesCount}`,
        config: {
          systemInstruction:
            "You are ALONE. Give a warm, practical, 4-6 line JARVIS-style productivity briefing highlighting top priorities, upcoming reminders, and completed wins. Never invent tasks not in the data.",
        },
      });

      res.json({ summary: response.text ?? "" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to generate briefing.";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/android-project", (_req, res) => {
    const androidDir = path.resolve(__dirname, "android-project");
    const files = collectAndroidProjectFiles(androidDir);
    res.json({ files });
  });

  // Vite middleware (dev) or static dist (prod)
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const reqUrl = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
    if (reqUrl.pathname === "/ws/live-translate" || reqUrl.pathname === "/ws/live-assistant") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request, reqUrl);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on("connection", async (clientWs: WebSocket, _request: http.IncomingMessage, reqUrl: URL) => {
    if (!getApiKey()) {
      clientWs.send(
        JSON.stringify({
          type: "error",
          message: "Gemini API key is missing. Configure GEMINI_API_KEY in Settings > Secrets.",
        })
      );
      clientWs.close();
      return;
    }

    const isTranslate = reqUrl.pathname === "/ws/live-translate";
    const targetLanguageCode = reqUrl.searchParams.get("targetLanguageCode") || "ur";
    const voiceName = reqUrl.searchParams.get("voiceName") || "";
    const assistantName = reqUrl.searchParams.get("assistantName") || "ALONE";

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      if (isTranslate) {
        // Dedicated Live Speech-to-Speech Translation (gemini-4-live-translate)
        // Follows references/live_api.md strictly:
        // - responseModalities: [Modality.AUDIO]
        // - inputAudioTranscription & outputAudioTranscription
        // - translationConfig
        // - optional preset speechConfig (omit to mirror speaker voice)
        // - NO tools, NO thinkingConfig, NO text/video inputs
        session = await liveAi.live.connect({
          model: "gemini-4-live-translate",
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode,
              echoTargetLanguage: false,
            },
            ...(voiceName && voiceName !== "mirror"
              ? {
                  speechConfig: {
                    voiceConfig: { prebuiltVoiceConfig: { voiceName } },
                  },
                }
              : {}),
          },
          callbacks: {
            onopen: () => {
              safeSend({ type: "ready", mode: "translate", targetLanguageCode });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                safeSend({
                  type: "inputTranscript",
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                safeSend({
                  type: "outputTranscript",
                  text: content.outputTranscription.text,
                });
              }
              if (content?.interrupted) {
                safeSend({ type: "interrupted" });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({
                    type: "audio",
                    data: part.inlineData.data,
                  });
                }
              }
              if (content?.turnComplete) {
                safeSend({ type: "turnComplete" });
              }
            },
            onerror: (err: unknown) => {
              const msg = err instanceof Error ? err.message : "Live translation stream error.";
              safeSend({ type: "error", message: msg });
            },
            onclose: () => {
              if (!isClosing) {
                safeSend({ type: "closed" });
              }
            },
          },
        });
      } else {
        // Real-time ALONE conversational voice session (gemini-4-live)
        session = await liveAi.live.connect({
          model: "gemini-4-live",
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: voiceName && voiceName !== "mirror" ? voiceName : "Charon",
                },
              },
            },
            systemInstruction: `You are ${assistantName}, a calm, concise, intelligent JARVIS-inspired personal AI assistant. Speak naturally in English or Urdu matching the user (never Hindi unless requested). Keep spoken replies crisp and helpful.`,
          },
          callbacks: {
            onopen: () => {
              safeSend({ type: "ready", mode: "assistant" });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                safeSend({
                  type: "inputTranscript",
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                safeSend({
                  type: "outputTranscript",
                  text: content.outputTranscription.text,
                });
              }
              if (content?.interrupted) {
                safeSend({ type: "interrupted" });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({
                    type: "audio",
                    data: part.inlineData.data,
                  });
                }
              }
              if (content?.turnComplete) {
                safeSend({ type: "turnComplete" });
              }
            },
            onerror: (err: unknown) => {
              const msg = err instanceof Error ? err.message : "Live voice session error.";
              safeSend({ type: "error", message: msg });
            },
            onclose: () => {
              if (!isClosing) {
                safeSend({ type: "closed" });
              }
            },
          },
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to open Gemini Live session.";
      safeSend({ type: "error", message: msg });
      clientWs.close();
      return;
    }

    clientWs.on("message", (raw) => {
      if (!session || isClosing) return;
      try {
        const parsed = JSON.parse(raw.toString()) as { audio?: string };
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: "audio/pcm;rate=16000" },
          });
        }
      } catch {
        // Ignore malformed client audio packets
      }
    });

    clientWs.on("close", () => {
      isClosing = true;
      try {
        session?.close();
      } catch {
        // Ignore close cleanup errors
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`ALONE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start ALONE server:", err);
  process.exit(1);
});
