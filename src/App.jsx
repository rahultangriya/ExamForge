import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GoogleGenAI } from "@google/genai";
import {
  AlertCircle,
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Lock,
  Loader2,
  Sparkles,
  Target,
  Trophy,
  Wand2,
} from "lucide-react";

const FALLBACK_QUIZ = [
  {
    question: "Which study method helps most before an exam?",
    options: ["Passive reading", "Active recall", "Ignoring mistakes", "Last-minute cramming"],
    answer: 1,
  },
  {
    question: "What improves performance the most?",
    options: ["Random guessing", "Timed practice", "No revision", "Studying only theory"],
    answer: 1,
  },
  {
    question: "When a question looks hard, the best strategy is to:",
    options: ["Freeze and skip everything", "Use elimination and move on", "Guess instantly", "Spend all time on one question"],
    answer: 1,
  },
  {
    question: "Strong scores usually come from:",
    options: ["Consistency", "Luck only", "No practice", "Memorizing once"],
    answer: 0,
  },
  {
    question: "A smart mock test routine should include:",
    options: ["No timing", "Timed practice and review", "Only watching videos", "Avoiding weak topics"],
    answer: 1,
  },
];

function safeParseQuiz(text) {
  try {
    const clean = text.replace(/```json/gi, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(clean);
    if (!parsed || !Array.isArray(parsed.questions)) return null;

    const questions = parsed.questions
      .filter((q) => q && typeof q.question === "string" && Array.isArray(q.options))
      .map((q) => ({
        question: q.question.trim(),
        options: q.options.slice(0, 4).map((opt) => String(opt).trim()),
        answer: Number.isInteger(q.answer) ? q.answer : 0,
      }))
      .filter((q) => q.question && q.options.length === 4);

    return questions.length ? questions : null;
  } catch {
    return null;
  }
}

function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function App() {
  const [page, setPage] = useState("intro");
  const [apiKey, setApiKey] = useState(import.meta.env.VITE_API_KEY || "");
  const [description, setDescription] = useState("");
  const [questionCount, setQuestionCount] = useState(10);
  const [testMinutes, setTestMinutes] = useState(10);

  const [questions, setQuestions] = useState([]);
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState({});
  const [score, setScore] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [timerOn, setTimerOn] = useState(false);
  const [testStarted, setTestStarted] = useState(false);

  const total = questions.length;
  const currentQuestion = questions[current];
  const answeredCount = Object.keys(selected).length;

  const progress = useMemo(() => {
    if (!questions.length) return 0;
    return Math.round(((current + 1) / questions.length) * 100);
  }, [current, questions.length]);

  const result = useMemo(() => {
    if (!questions.length) return null;
    let correct = 0;
    let wrong = 0;
    let skipped = 0;

    questions.forEach((q, idx) => {
      if (selected[idx] === undefined) skipped += 1;
      else if (selected[idx] === q.answer) correct += 1;
      else wrong += 1;
    });

    return {
      correct,
      wrong,
      skipped,
      total: questions.length,
      accuracy: Math.round((correct / questions.length) * 100),
    };
  }, [questions, selected]);

  useEffect(() => {
    if (!testStarted || !timerOn || page !== "quiz") return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setTimerOn(false);
          submitQuiz();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [testStarted, timerOn, page]);

  async function generateQuiz() {
    setError("");

    if (!apiKey.trim()) {
      setError("Paste your Gemini API key first.");
      return;
    }

    const brief = description.trim();
    if (!brief) {
      setError("Add a short description of the exam.");
      return;
    }

    const count = Math.min(100, Math.max(5, Number(questionCount) || 10));
    const minutes = Math.max(1, Number(testMinutes) || 10);

    setLoading(true);
    try {
      const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
      const prompt = `
You are generating a large exam quiz for a test app.
Create exactly ${count} multiple-choice questions based on this exam description:
"""
${brief}
"""

Return ONLY valid JSON in this exact shape:
{
  "questions": [
    {
      "question": "...",
      "options": ["...", "...", "...", "..."],
      "answer": 0
    }
  ]
}

Rules:
- Exactly ${count} questions.
- Each question must have exactly 4 options.
- answer must be the index of the correct option.
- Keep wording clear, exam-focused, and non-repetitive.
- Do not wrap the JSON in markdown.
`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      const generated = safeParseQuiz(response.text || "") || FALLBACK_QUIZ;
      const finalQuestions = generated.slice(0, count);

      setQuestions(finalQuestions);
      setSelected({});
      setCurrent(0);
      setScore(null);
      setPage("quiz");
      setTestStarted(true);
      setTimerOn(true);
      setTimeLeft(minutes * 60);
    } catch (err) {
      console.error(err);
      setError("Gemini could not generate the quiz. Check your key and try again.");
    } finally {
      setLoading(false);
    }
  }

  function chooseAnswer(index) {
    setSelected((prev) => ({ ...prev, [current]: index }));
  }

  function next() {
    if (current < questions.length - 1) setCurrent((v) => v + 1);
  }

  function prev() {
    if (current > 0) setCurrent((v) => v - 1);
  }

  function submitQuiz() {
    const finalScore = questions.reduce((acc, q, idx) => acc + (selected[idx] === q.answer ? 1 : 0), 0);
    setScore(finalScore);
    setPage("result");
    setTimerOn(false);
    setTestStarted(false);
  }

  function restart() {
    setPage("intro");
    setDescription("");
    setQuestions([]);
    setCurrent(0);
    setSelected({});
    setScore(null);
    setError("");
    setLoading(false);
    setTimeLeft(0);
    setTimerOn(false);
    setTestStarted(false);
  }

  return (
    <div className="min-h-screen w-full overflow-hidden bg-slate-950 text-white">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.22),_transparent_30%),radial-gradient(circle_at_top_right,_rgba(168,85,247,0.18),_transparent_28%),radial-gradient(circle_at_bottom,_rgba(34,197,94,0.12),_transparent_35%)]" />

      <div className="mx-auto flex min-h-screen max-w-7xl items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid w-full gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-8"
          >
            <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.04),transparent_35%)]" />

            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-sm text-cyan-200">
                  <Sparkles className="h-4 w-4" />
                  Gemini Quiz Studio
                </div>
                <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                  Build large tests, run a timer, and score automatically.
                </h1>
                <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">
                  Paste a Gemini key, describe the exam, choose up to 100 questions, and launch a timed test with an instant result screen.
                </p>
              </div>

              <div className="hidden md:flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 backdrop-blur-md w-fit">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-violet-500 text-xs font-bold text-white">
                  AI
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Quiz Flow</div>
                  <div className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-200">
                    <span>Key</span>
                    <span className="text-cyan-400">→</span>
                    <span>Brief</span>
                    <span className="text-cyan-400">→</span>
                    <span>Quiz</span>
                    <span className="text-cyan-400">→</span>
                    <span>Score</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative mt-8 grid gap-4 sm:grid-cols-3">
              {[
                { label: "Modern UI", value: "Glass + Gradient" },
                { label: "AI Engine", value: "Gemini API" },
                { label: "Scoring", value: "Instant Result" },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                  <div className="text-xs uppercase tracking-widest text-slate-400">{item.label}</div>
                  <div className="mt-2 text-lg font-medium text-white">{item.value}</div>
                </div>
              ))}
            </div>

            <div className="relative mt-8">
              <AnimatePresence mode="wait">
                {page === "intro" && (
                  <motion.div
                    key="intro"
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.35 }}
                    className="space-y-5"
                  >
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-200">Gemini API key</label>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                          <input
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            type="password"
                            placeholder="Paste your Gemini API key here"
                            className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-11 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                          />
                        </div>
                        <p className="mt-2 text-xs leading-5 text-slate-500">
                          For browser apps, the key must be provided explicitly.
                        </p>
                      </div>

                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-200">Exam description</label>
                        <textarea
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Example: Digital Signal Processing unit test covering DFT, FFT, DIF, DIT, and IDFT."
                          className="min-h-28 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-200">Number of questions</label>
                        <input
                          type="number"
                          min="5"
                          max="100"
                          value={questionCount}
                          onChange={(e) => setQuestionCount(Number(e.target.value))}
                          className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                        />
                        <p className="mt-2 text-xs text-slate-500">Choose any test size from 5 to 100 questions.</p>
                      </div>

                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-200">Timer (minutes)</label>
                        <input
                          type="number"
                          min="1"
                          max="180"
                          value={testMinutes}
                          onChange={(e) => setTestMinutes(Number(e.target.value))}
                          className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                        />
                        <p className="mt-2 text-xs text-slate-500">Timer starts automatically when the quiz begins.</p>
                      </div>
                    </div>

                    {error ? (
                      <div className="flex items-center gap-2 rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                        <AlertCircle className="h-4 w-4" />
                        {error}
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        onClick={generateQuiz}
                        disabled={loading}
                        className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:scale-[1.01] hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                        Generate Quiz
                      </button>
                      <button
                        onClick={() => setDescription("Digital Signal Processing exam with DFT, FFT, DIF, DIT, and IDFT topics.")}
                        className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium text-slate-200 transition hover:bg-white/10"
                      >
                        Fill Demo Description <Wand2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                        <div className="flex items-center gap-2 text-slate-200">
                          <Brain className="h-4 w-4 text-cyan-300" />
                          AI-generated questions
                        </div>
                        <p className="mt-2 text-sm text-slate-400">
                          Gemini creates a large MCQ set from your exam brief and sends it into the timed quiz flow.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                        <div className="flex items-center gap-2 text-slate-200">
                          <Target className="h-4 w-4 text-emerald-300" />
                          Score screen
                        </div>
                        <p className="mt-2 text-sm text-slate-400">
                          The final page shows correct, wrong, skipped, and accuracy stats.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {page === "quiz" && currentQuestion && (
                  <motion.div
                    key="quiz"
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.35 }}
                    className="space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-sm text-slate-400">
                          Question {current + 1} of {total}
                        </div>
                        <h2 className="mt-1 text-2xl font-semibold text-white">Quiz in progress</h2>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-right">
                          <div className="text-xs uppercase tracking-widest text-slate-400">Answered</div>
                          <div className="text-lg font-semibold text-white">
                            {answeredCount}/{total}
                          </div>
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-right">
                          <div className="text-xs uppercase tracking-widest text-slate-400">Time Left</div>
                          <div className="flex items-center justify-end gap-2 text-lg font-semibold text-white">
                            <Clock3 className="h-4 w-4 text-cyan-300" />
                            {formatTime(timeLeft)}
                          </div>
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-right sm:col-span-1 col-span-2">
                          <div className="text-xs uppercase tracking-widest text-slate-400">Mode</div>
                          <div className="text-lg font-semibold text-white">Timed Test</div>
                        </div>
                      </div>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-violet-400 transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 sm:p-6">
                      <div className="flex items-start gap-3">
                        <div className="mt-1 rounded-2xl bg-cyan-400/10 p-2 text-cyan-300">
                          <Clock3 className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-lg font-medium leading-8 text-white sm:text-xl">{currentQuestion.question}</p>
                          <p className="mt-2 text-sm text-slate-400">
                            Choose the best answer and move through the test. The score appears automatically at the end.
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 grid gap-3">
                        {currentQuestion.options.map((opt, idx) => {
                          const active = selected[current] === idx;
                          return (
                            <button
                              key={opt + idx}
                              onClick={() => chooseAnswer(idx)}
                              className={`group flex items-center justify-between rounded-2xl border px-4 py-4 text-left transition ${
                                active
                                  ? "border-cyan-400/50 bg-cyan-400/10"
                                  : "border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10"
                              }`}
                            >
                              <span className="text-sm text-slate-100 sm:text-base">{opt}</span>
                              <span
                                className={`ml-4 flex h-6 w-6 items-center justify-center rounded-full border text-xs transition ${
                                  active
                                    ? "border-cyan-300 bg-cyan-300 text-slate-950"
                                    : "border-white/20 text-transparent group-hover:text-slate-400"
                                }`}
                              >
                                ✓
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        onClick={prev}
                        disabled={current === 0}
                        className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" /> Back
                      </button>

                      <div className="flex flex-wrap gap-3">
                        <button
                          onClick={() => {
                            setTimerOn(false);
                            submitQuiz();
                          }}
                          className="inline-flex items-center gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-5 py-3 text-sm font-medium text-emerald-200 transition hover:bg-emerald-400/20"
                        >
                          Submit Now <CheckCircle2 className="h-4 w-4" />
                        </button>

                        {current < total - 1 ? (
                          <button
                            onClick={next}
                            className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200"
                          >
                            Next <ChevronRight className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            onClick={submitQuiz}
                            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:scale-[1.01]"
                          >
                            Finish Test <CheckCircle2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}

                {page === "result" && score !== null && result && (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.35 }}
                    className="space-y-5"
                  >
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-sm text-emerald-200">
                      <Trophy className="h-4 w-4" /> Result Ready
                    </div>

                    <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-6 sm:p-8">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <h2 className="text-2xl font-semibold text-white sm:text-3xl">Quiz completed</h2>
                          <p className="mt-2 text-sm text-slate-400">
                            Large test finished. Here is your score summary.
                          </p>
                        </div>
                        <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-right">
                          <div className="text-xs uppercase tracking-widest text-slate-400">Final Score</div>
                          <div className="mt-1 text-4xl font-bold text-white">
                            {score}/{total}
                          </div>
                        </div>
                      </div>

                      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <div className="text-sm text-slate-400">Accuracy</div>
                          <div className="mt-2 text-2xl font-semibold text-white">{result.accuracy}%</div>
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <div className="text-sm text-slate-400">Correct</div>
                          <div className="mt-2 text-2xl font-semibold text-white">{result.correct}</div>
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <div className="text-sm text-slate-400">Wrong</div>
                          <div className="mt-2 text-2xl font-semibold text-white">{result.wrong}</div>
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <div className="text-sm text-slate-400">Skipped</div>
                          <div className="mt-2 text-2xl font-semibold text-white">{result.skipped}</div>
                        </div>
                      </div>

                      <div className="mt-6 rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-white/0 p-4 text-sm text-slate-300">
                        {score === total
                          ? "Perfect performance."
                          : score >= Math.ceil(total * 0.7)
                          ? "Strong result."
                          : "Good effort. You can review mistakes and retry the test."}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button
                        onClick={restart}
                        className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200"
                      >
                        Start Over <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setPage("quiz")}
                        className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium text-slate-200 transition hover:bg-white/10"
                      >
                        Review Quiz <ChevronLeft className="h-4 w-4" />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>

          <motion.aside
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="grid gap-4"
          >
            <div className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl shadow-black/20 backdrop-blur-xl">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-cyan-400/10 p-3 text-cyan-300">
                  <Brain className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-sm text-slate-400">Powered by</div>
                  <div className="text-lg font-semibold text-white">Gemini generateContent</div>
                </div>
              </div>
              <p className="mt-4 text-sm leading-6 text-slate-300">
                The Gemini JavaScript SDK is the official Google GenAI library, and browser apps need the API key supplied explicitly.
              </p>
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl shadow-black/20 backdrop-blur-xl">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-violet-400/10 p-3 text-violet-300">
                  <Wand2 className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-sm text-slate-400">What it does</div>
                  <div className="text-lg font-semibold text-white">Ready for 100 questions</div>
                </div>
              </div>
              <div className="mt-4 space-y-3 text-sm text-slate-300">
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">Paste your Gemini API key.</div>
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">Enter an exam description.</div>
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">Set question count and timer.</div>
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">Generate, attempt, and score.</div>
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-cyan-400/10 to-violet-400/10 p-6 shadow-2xl shadow-black/20 backdrop-blur-xl">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-white/10 p-3 text-white">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-sm text-slate-300">Best practice</div>
                  <div className="text-lg font-semibold text-white">Use a backend in production</div>
                </div>
              </div>
              <p className="mt-4 text-sm leading-6 text-slate-200/90">
                Google recommends keeping API keys confidential and using server-side calls for production apps.
              </p>
            </div>
          </motion.aside>
        </div>
      </div>
    </div>
  );
}
