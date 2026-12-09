import { FormEvent, useState } from "react";
import { BookOpen, CheckCircle2, GraduationCap, Minus, Plus, Send, Volume2 } from "lucide-react";
import type { MedicalSubject, MedicalSubjectProgress } from "../types/alone";

interface MedicalStudyViewProps {
  progress: MedicalSubjectProgress[];
  onAdjustTopicProgress: (subject: MedicalSubject, delta: number) => void;
  onRecordQuizAttempt: (subject: MedicalSubject) => void;
  onSpeakText: (text: string) => void;
}

const SUBJECTS: MedicalSubject[] = [
  "Anatomy",
  "Physiology",
  "Biochemistry",
  "Histology",
  "Embryology",
  "Pathology",
  "Pharmacology",
  "Community Medicine",
];

const STUDY_MODES = [
  "Concept Explainer",
  "Exam SEQs",
  "MCQ Quiz",
  "Clinical Scenario",
  "Flashcards",
  "Study Schedule",
  "Summarize Notes",
] as const;

type StudyMode = (typeof STUDY_MODES)[number];

const TOPIC_SUGGESTIONS: Record<MedicalSubject, string> = {
  Anatomy: "Brachial plexus roots, trunks, cords, and Erb vs Klumpke palsy",
  Physiology: "Cardiac cycle phases and Frank-Starling mechanism",
  Biochemistry: "Rate-limiting enzymes of glycolysis and hormonal regulation",
  Histology: "Histological differences between elastic and muscular arteries",
  Embryology: "Pharyngeal arches derivatives and clinical anomalies",
  Pathology: "Cellular events of acute inflammation and chemical mediators",
  Pharmacology: "Muscarinic vs nicotinic cholinergic agonists and clinical uses",
  "Community Medicine": "Cohort vs case-control epidemiological study designs",
};

export function MedicalStudyView({
  progress,
  onAdjustTopicProgress,
  onRecordQuizAttempt,
  onSpeakText,
}: MedicalStudyViewProps) {
  const [subject, setSubject] = useState<MedicalSubject>("Anatomy");
  const [mode, setMode] = useState<StudyMode>("Concept Explainer");
  const [language, setLanguage] = useState<"English" | "Urdu" | "Roman Urdu">("English");
  const [topicInput, setTopicInput] = useState(TOPIC_SUGGESTIONS.Anatomy);
  const [output, setOutput] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [studentAnswer, setStudentAnswer] = useState("");
  const [answerFeedback, setAnswerFeedback] = useState("");
  const [checkingAnswer, setCheckingAnswer] = useState(false);

  const activeSubjectStats = progress.find((p) => p.subject === subject);

  const handleSubjectSelect = (next: MedicalSubject) => {
    setSubject(next);
    setTopicInput(TOPIC_SUGGESTIONS[next]);
  };

  const handleStudySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!topicInput.trim() || loading) return;
    setLoading(true);
    setError(null);
    setAnswerFeedback("");

    try {
      const res = await fetch("/api/medical/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          mode,
          prompt: topicInput.trim(),
          language,
        }),
      });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Medical tutor request failed.");
      setOutput(data.content ?? "");
      if (mode === "MCQ Quiz" || mode === "Exam SEQs" || mode === "Clinical Scenario") {
        onRecordQuizAttempt(subject);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load study response.");
    } finally {
      setLoading(false);
    }
  };

  const handleCheckAnswer = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentAnswer.trim() || !output || checkingAnswer) return;
    setCheckingAnswer(true);
    setError(null);
    try {
      const res = await fetch("/api/medical/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          mode: "Answer Evaluation",
          prompt: topicInput.trim(),
          language,
          studentAnswer: studentAnswer.trim(),
          questionContext: output,
        }),
      });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Evaluation failed.");
      setAnswerFeedback(data.content ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check answer.");
    } finally {
      setCheckingAnswer(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <GraduationCap className="h-6 w-6 text-cyan-600 dark:text-cyan-400" />
            MBBS Medical Study Tutor
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Exam-oriented SEQs, MCQs, clinical correlations, flashcards & bilingual English/Urdu explanations.
          </p>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 md:text-right max-w-sm">
          Educational study aid only. Distinguishes established consensus from uncertainty and never diagnoses real patients.
        </p>
      </div>

      {/* Syllabus Progress Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {SUBJECTS.map((subj) => {
          const stats = progress.find((p) => p.subject === subj);
          const pct = stats
            ? Math.round((stats.completedTopics / Math.max(1, stats.totalTopics)) * 100)
            : 0;
          const active = subj === subject;

          return (
            <button
              key={subj}
              type="button"
              onClick={() => handleSubjectSelect(subj)}
              className={`rounded-lg border p-3.5 text-left transition-colors min-h-[76px] flex flex-col justify-between ${
                active
                  ? "border-cyan-500 bg-cyan-50/70 dark:bg-cyan-950/30 text-slate-900 dark:text-slate-100"
                  : "border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <span className="text-xs font-semibold w-full">{subj}</span>
              <div className="mt-2 space-y-1 w-full">
                <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  <span>{stats?.completedTopics ?? 0}/{stats?.totalTopics ?? 0}</span>
                  <span>{pct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-cyan-600 dark:bg-cyan-400"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Tutor Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              {subject} Workspace
            </h2>
            {activeSubjectStats && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAdjustTopicProgress(subject, -1)}
                  aria-label={`Decrease completed topics for ${subject}`}
                  className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300 px-1">
                  {activeSubjectStats.completedTopics}/{activeSubjectStats.totalTopics}
                </span>
                <button
                  type="button"
                  onClick={() => onAdjustTopicProgress(subject, 1)}
                  aria-label={`Increase completed topics for ${subject}`}
                  className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Study Mode
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STUDY_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium transition-colors ${
                    mode === m
                      ? "bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950"
                      : "border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="medical-language"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
            >
              Explanation Language
            </label>
            <select
              id="medical-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as "English" | "Urdu" | "Roman Urdu")}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="English">English (Standard MBBS)</option>
              <option value="Urdu">Urdu (اردو)</option>
              <option value="Roman Urdu">Roman Urdu (Simple Bilingual)</option>
            </select>
          </div>

          <form onSubmit={handleStudySubmit} className="space-y-3">
            <label
              htmlFor="medical-topic-input"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400"
            >
              Topic, Question, or Pasted Study Material
            </label>
            <textarea
              id="medical-topic-input"
              rows={4}
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="Enter an MBBS topic, paste lecture notes to summarize, or ask for a clinical scenario..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={loading || !topicInput.trim()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {loading ? "Generating Study Material..." : `Run ${mode}`}
            </button>
          </form>
        </section>

        {/* Tutor Output & Interactive Answer Checker */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1424] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Tutor Output
              </h2>
              {output && (
                <button
                  type="button"
                  onClick={() => onSpeakText(output)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Listen
                </button>
              )}
            </div>

            {error && (
              <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
            )}

            {!output && !loading ? (
              <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Select an MBBS subject and study mode, then click Run to generate exam-grade explanations, MCQs, SEQs, flashcards, or bilingual Urdu/English summaries.
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080E1A] p-4 max-h-[400px] overflow-y-auto text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                {loading ? "Preparing MBBS study response..." : output}
              </div>
            )}
          </div>

          {output && (
            <form
              onSubmit={handleCheckAnswer}
              className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3"
            >
              <label
                htmlFor="student-answer-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Practice & Answer Check (type your MCQ choice or SEQ answer)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="student-answer-input"
                  type="text"
                  value={studentAnswer}
                  onChange={(e) => setStudentAnswer(e.target.value)}
                  placeholder="Write your answer or rationale to have ALONE grade and explain mistakes..."
                  className="flex-1 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080E1A] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={checkingAnswer || !studentAnswer.trim()}
                  className="min-h-[44px] px-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {checkingAnswer ? "Checking..." : "Check My Answer"}
                </button>
              </div>
              {answerFeedback && (
                <div className="rounded-lg border border-cyan-500/30 bg-cyan-50/60 dark:bg-cyan-950/25 p-3.5 text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                  {answerFeedback}
                </div>
              )}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
