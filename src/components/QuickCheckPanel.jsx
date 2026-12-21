import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Headphones,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  TrendingUp,
  XCircle,
  Zap,
} from 'lucide-react';
import grammarSeed from '../data/grammar.json';
import readingSeed from '../data/reading.json';
import stageExamsSeed from '../data/stageExams.json';
import { speakText, stopSpeech } from '../utils/speech';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const TOTAL_SECONDS = 10 * 60;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatClock(sec) {
  const safe = Math.max(0, Math.trunc(sec));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function buildQuickCheckQuestions(allVocab, stageId) {
  const questions = [];

  // 1. 3 Vocabulary questions
  const vocabPool = shuffle(allVocab.filter((w) => w?.word && w?.meaning));
  const pickedVocab = vocabPool.slice(0, 3);
  pickedVocab.forEach((wordItem, idx) => {
    const seenMeanings = new Set([String(wordItem.meaning).toLowerCase().trim()]);
    const distractors = [];
    for (const candidate of shuffle(allVocab)) {
      if (!candidate || candidate.id === wordItem.id) continue;
      const m = String(candidate.meaning || '').trim();
      const key = m.toLowerCase();
      if (!m || seenMeanings.has(key)) continue;
      seenMeanings.add(key);
      distractors.push(m);
      if (distractors.length >= 3) break;
    }
    const options = shuffle([wordItem.meaning, ...distractors]);
    questions.push({
      id: `qc-v-${idx}-${wordItem.id}`,
      section: 'Từ vựng',
      question: `Nghĩa đúng nhất của "${wordItem.word}" (${wordItem.pos || 'word'}) là gì?`,
      options,
      correctIndex: options.indexOf(wordItem.meaning),
      explanation: `${wordItem.word} ${wordItem.ipa || ''} = ${wordItem.meaning}. Ví dụ: ${wordItem.example || ''}`,
    });
  });

  // 2. 4 Grammar + Reading questions
  const gPool = grammarSeed.flatMap((l) =>
    l.questions.map((q) => ({
      id: `qc-g-${q.id}`,
      section: 'Ngữ pháp',
      question: q.sentence,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation?.quickTip || q.explanation?.signal || '',
    }))
  );
  const rPool = readingSeed.flatMap((p) =>
    p.questions.map((q) => ({
      id: `qc-r-${q.id}`,
      section: 'Đọc ngắn',
      passage: p.passage.slice(0, 280) + (p.passage.length > 280 ? '...' : ''),
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation || '',
    }))
  );
  questions.push(...shuffle(gPool).slice(0, 3));
  questions.push(...shuffle(rPool).slice(0, 1));

  // 3. 3 Listening questions (prioritize active stage exam, fallback to all stages)
  const stageExam = stageExamsSeed.find((e) => e.stageId === stageId);
  const stageListening = (stageExam?.questions || []).filter((q) => q.section === 'listening');
  const otherListening = stageExamsSeed
    .filter((e) => e.stageId !== stageId)
    .flatMap((e) => e.questions.filter((q) => q.section === 'listening'));
  const pickedListening = [...shuffle(stageListening), ...shuffle(otherListening)].slice(0, 3);
  pickedListening.forEach((q, idx) => {
    questions.push({
      id: `qc-l-${idx}-${q.id}`,
      section: `Nghe (${q.partLabel})`,
      audioScript: q.audioScript,
      speechRate: q.speechRate || 1.0,
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation || '',
    });
  });

  return questions.slice(0, 10);
}

export default function QuickCheckPanel({
  allVocab = [],
  stageId = 'stage-1',
  previousResult = null,
  onComplete,
  onClose,
  onAskAi,
}) {
  const [questions, setQuestions] = useState(() => buildQuickCheckQuestions(allVocab, stageId));
  const [answers, setAnswers] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [playingId, setPlayingId] = useState('');
  const [result, setResult] = useState(null);

  const submittedRef = useRef(false);
  const startedAtRef = useRef(Date.now());
  const answersRef = useRef(answers);
  answersRef.current = answers;

  useEffect(() => () => stopSpeech(), []);

  const submitCheck = (currentAnswers = answersRef.current) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    stopSpeech();
    setPlayingId('');
    const correctCount = questions.filter(
      (q) => currentAnswers[q.id] !== undefined && Number(currentAnswers[q.id]) === Number(q.correctIndex)
    ).length;
    const totalCount = questions.length;
    const accuracyPct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
    const durationSec = Math.min(TOTAL_SECONDS, Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)));
    const deltaPct = previousResult ? accuracyPct - Number(previousResult.accuracyPct || 0) : null;
    const payload = {
      correctCount,
      totalCount,
      accuracyPct,
      deltaPct,
      durationSec,
      stageId,
      takenAt: Date.now(),
    };
    setResult(payload);
    onComplete?.(payload);
  };

  useEffect(() => {
    if (result) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [result]);

  useEffect(() => {
    if (!result && secondsLeft === 0 && !submittedRef.current) {
      submitCheck(answersRef.current);
    }
  }, [secondsLeft, result]);

  const activeQ = questions[currentIdx] || null;
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;

  const handlePlay = (q) => {
    if (!q?.audioScript) return;
    if (playingId === q.id) {
      stopSpeech();
      setPlayingId('');
      return;
    }
    setPlayingId(q.id);
    speakText(q.audioScript, {
      rate: q.speechRate || 1.0,
      accent: 'en-US',
      onEnd: () => setPlayingId(''),
      onError: () => setPlayingId(''),
    });
  };

  const handleRetake = () => {
    stopSpeech();
    submittedRef.current = false;
    startedAtRef.current = Date.now();
    setQuestions(buildQuickCheckQuestions(allVocab, stageId));
    setAnswers({});
    setCurrentIdx(0);
    setSecondsLeft(TOTAL_SECONDS);
    setPlayingId('');
    setResult(null);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                onClose?.();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Quay lại Lộ trình
            </button>
            <h2 className="mt-1.5 flex items-center gap-2 text-lg font-bold text-slate-900 sm:text-xl">
              <Zap className="h-5 w-5 text-amber-500" aria-hidden="true" />
              Kiểm tra nhanh 10 phút (Định kỳ 2 tuần)
            </h2>
            <p className="text-xs text-slate-500 sm:text-sm">
              10 câu tổng hợp (3 Từ vựng + 4 Ngữ pháp/Đọc + 3 Nghe) để so sánh độ tiến bộ với lần trước.
            </p>
          </div>
          {!result && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-bold tabular-nums text-slate-800">
                <Clock className="h-4 w-4 text-blue-600" aria-hidden="true" />
                {formatClock(secondsLeft)}
              </span>
              <span className="rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                {answeredCount}/{questions.length}
              </span>
            </div>
          )}
        </div>
      </div>

      {!result && activeQ ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              Câu {currentIdx + 1}/{questions.length} • {activeQ.section}
            </span>
          </div>

          {activeQ.audioScript && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => handlePlay(activeQ)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white shadow-sm ${
                  playingId === activeQ.id ? 'bg-rose-600' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {playingId === activeQ.id ? <Square className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                {playingId === activeQ.id ? 'Dừng phát' : 'Nghe câu hỏi'}
                <Headphones className="h-4 w-4 opacity-80" aria-hidden="true" />
              </button>
            </div>
          )}

          {activeQ.passage && (
            <div className="mt-3 whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              {activeQ.passage}
            </div>
          )}

          <p className="mt-4 text-base font-bold text-slate-900">{activeQ.question}</p>

          <div className="mt-3 space-y-2">
            {activeQ.options.map((opt, idx) => {
              const selected = answers[activeQ.id] === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setAnswers((prev) => ({ ...prev, [activeQ.id]: idx }))}
                  className={`flex min-h-[46px] w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50 font-semibold text-indigo-950 ring-1 ring-indigo-500'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-bold">{OPTION_LETTERS[idx]}.</span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => {
                stopSpeech();
                setPlayingId('');
                setCurrentIdx((i) => Math.max(0, i - 1));
              }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40"
            >
              Câu trước
            </button>
            <div className="flex gap-2">
              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setPlayingId('');
                    setCurrentIdx((i) => i + 1);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  Câu tiếp <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => submitCheck(answers)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Nộp bài & So sánh
              </button>
            </div>
          </div>
        </div>
      ) : result ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-sky-50 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                  Kết quả Kiểm tra nhanh 10 phút
                </div>
                <div className="mt-1 text-3xl font-extrabold text-slate-900">
                  {result.correctCount}/{result.totalCount} đúng ({result.accuracyPct}%)
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  Thời gian hoàn thành: <strong>{formatClock(result.durationSec)}</strong>
                </div>
              </div>
              <div className="rounded-xl border border-white bg-white/90 px-4 py-3 text-center shadow-xs">
                <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  So với lần trước
                </div>
                <div
                  className={`mt-0.5 text-lg font-extrabold ${
                    result.deltaPct === null
                      ? 'text-blue-700'
                      : result.deltaPct > 0
                        ? 'text-emerald-600'
                        : result.deltaPct === 0
                          ? 'text-slate-700'
                          : 'text-amber-600'
                  }`}
                >
                  {result.deltaPct === null
                    ? 'Mốc đầu tiên!'
                    : result.deltaPct > 0
                      ? `+${result.deltaPct}% tiến bộ`
                      : result.deltaPct === 0
                        ? 'Giữ vững!'
                        : `${result.deltaPct}% (cần ôn lại)`}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Làm lại bộ khác
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Về trang Lộ trình
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {questions.map((q, idx) => {
              const picked = answers[q.id];
              const ok = picked !== undefined && Number(picked) === Number(q.correctIndex);
              return (
                <div
                  key={q.id}
                  className={`rounded-xl border bg-white p-3.5 text-xs sm:text-sm ${
                    ok ? 'border-emerald-200' : 'border-rose-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                      {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <XCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />}
                      Câu {idx + 1} • {q.section}
                    </span>
                    {!ok && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskAi?.(
                            `Giải thích nhanh câu kiểm tra 10p:\n- Câu: "${q.question}"\n- Đáp án đúng: ${q.options[q.correctIndex]}`,
                            `Kiểm tra nhanh • ${q.section}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                      >
                        <Sparkles className="h-3 w-3" aria-hidden="true" /> Hỏi AI
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 font-semibold text-slate-900">{q.question}</p>
                  <p className="mt-1 text-emerald-700">
                    Đáp án đúng: <strong>{OPTION_LETTERS[q.correctIndex]}. {q.options[q.correctIndex]}</strong>
                  </p>
                  {q.explanation && <p className="mt-1 text-slate-600">{q.explanation}</p>}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
