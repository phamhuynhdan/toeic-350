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
  Trophy,
  XCircle,
  BookOpen,
} from 'lucide-react';
import { scoreStageExam } from '../utils/stageExam';
import { speakText, stopSpeech } from '../utils/speech';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.trunc(totalSeconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function StageExamPanel({
  exam,
  stage,
  nextStage = null,
  onCompleteExam,
  onGoNextStage,
  onClose,
  onAskAi,
}) {
  const totalSeconds = (Number(exam?.durationMinutes) || 12) * 60;
  const questions = useMemo(() => (Array.isArray(exam?.questions) ? exam.questions : []), [exam]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [playCounts, setPlayCounts] = useState({});
  const [playingKey, setPlayingKey] = useState('');
  const [audioMsg, setAudioMsg] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);
  const [result, setResult] = useState(null);

  const startedAtRef = useRef(Date.now());
  const submittedRef = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  useEffect(() => () => stopSpeech(), []);

  const submitExam = (currentAnswers = answersRef.current) => {
    if (submittedRef.current || !exam) return;
    submittedRef.current = true;
    stopSpeech();
    setPlayingKey('');
    const elapsedSec = Math.min(
      totalSeconds,
      Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
    );
    const scored = scoreStageExam(exam, currentAnswers, elapsedSec);
    setResult(scored);
    onCompleteExam?.(exam.stageId, scored);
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
      submitExam(answersRef.current);
    }
  }, [secondsLeft, result]);

  const activeQuestion = questions[currentIdx] || null;
  const answeredCount = useMemo(
    () => questions.filter((q) => answers[q.id] !== undefined).length,
    [questions, answers]
  );

  const handleSelectOption = (qId, optIdx) => {
    if (result) return;
    setAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  const handleGoQuestion = (idx) => {
    stopSpeech();
    setPlayingKey('');
    setAudioMsg('');
    setCurrentIdx(Math.min(Math.max(0, idx), Math.max(0, questions.length - 1)));
  };

  const handlePlayAudio = (q, key, enforceLimit = false) => {
    if (!q?.audioScript) return;
    setAudioMsg('');
    if (playingKey === key) {
      stopSpeech();
      setPlayingKey('');
      return;
    }

    const used = playCounts[q.id] || 0;
    if (enforceLimit && used >= 2) {
      setAudioMsg('Bạn đã dùng hết 2 lượt nghe cho câu này khi thi thật.');
      return;
    }

    if (enforceLimit) {
      setPlayCounts((prev) => ({ ...prev, [q.id]: used + 1 }));
    }

    setPlayingKey(key);
    speakText(q.audioScript, {
      rate: Number(q.speechRate) || 1.0,
      accent: 'en-US',
      onEnd: () => setPlayingKey(''),
      onError: (msg) => {
        setPlayingKey('');
        setAudioMsg(msg);
      },
    });
  };

  const handleManualSubmit = () => {
    const missing = questions.length - answeredCount;
    if (
      missing > 0 &&
      !window.confirm(`Bạn còn ${missing} câu chưa chọn đáp án. Vẫn nộp bài và chấm điểm ngay?`)
    ) {
      return;
    }
    submitExam(answers);
  };

  const handleRetake = () => {
    stopSpeech();
    submittedRef.current = false;
    startedAtRef.current = Date.now();
    setCurrentIdx(0);
    setAnswers({});
    setPlayCounts({});
    setPlayingKey('');
    setAudioMsg('');
    setSecondsLeft(totalSeconds);
    setResult(null);
  };

  const handleAskQuestionAi = (q, chosenIdx) => {
    const chosenText =
      chosenIdx !== undefined && q.options[chosenIdx]
        ? `${OPTION_LETTERS[chosenIdx]}. ${q.options[chosenIdx]}`
        : 'Chưa chọn';
    const correctText = `${OPTION_LETTERS[q.correctIndex]}. ${q.options[q.correctIndex]}`;
    const extraContext = q.audioScript
      ? `- Transcript đoạn nghe: "${q.audioScript}"\n`
      : q.passage
        ? `- Đoạn đọc / Datasheet:\n"${q.passage}"\n`
        : '';
    const prompt = `Hãy giải thích chi tiết câu trong bài "${exam.title}" (${q.partLabel}):
${extraContext}- Câu hỏi: "${q.question}"
- Các đáp án: ${q.options.map((o, i) => `${OPTION_LETTERS[i]}. ${o}`).join(' | ')}
- Tôi đã chọn: ${chosenText}
- Đáp án đúng: ${correctText}`;
    onAskAi?.(prompt, `${stage?.shortLabel || 'Thi thử'} • ${q.partLabel}`);
  };

  if (!exam || questions.length === 0) return null;

  const isLowTime = !result && secondsLeft <= 120;

  return (
    <div className="space-y-4">
      {/* Top Sticky Exam Bar */}
      <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                onClose?.();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Quay lại Lộ trình
            </button>
            <h2 className="mt-1.5 text-lg font-bold text-slate-900 sm:text-xl">
              {exam.title}
            </h2>
            <p className="text-xs text-slate-500 sm:text-sm">{exam.subtitle}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {!result ? (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold tabular-nums ${
                    isLowTime
                      ? 'bg-rose-100 text-rose-700 ring-1 ring-rose-300'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  {formatCountdown(secondsLeft)}
                </span>
                <span className="rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                  Đã làm {answeredCount}/{questions.length}
                </span>
              </>
            ) : (
              <span
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                  result.passed
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {result.passed ? 'ĐÃ VƯỢT CHẶNG' : 'CẦN ÔN THÊM'}
              </span>
            )}
          </div>
        </div>

        {/* Question Jump Strip */}
        {!result && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {questions.map((q, idx) => {
              const isCurrent = idx === currentIdx;
              const isDone = answers[q.id] !== undefined;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => handleGoQuestion(idx)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold transition ${
                    isCurrent
                      ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-300'
                      : isDone
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                  aria-label={`Câu ${idx + 1} (${q.partLabel})`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Taking Exam View */}
      {!result && activeQuestion && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              {activeQuestion.section === 'listening' ? (
                <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Câu {currentIdx + 1}/{questions.length} • {activeQuestion.partLabel}
            </span>
            <span className="text-xs font-medium text-slate-500">
              {activeQuestion.section === 'listening' ? 'Phần Nghe (ẩn lời thoại khi thi)' : 'Phần Đọc hiểu'}
            </span>
          </div>

          {activeQuestion.section === 'listening' && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handlePlayAudio(activeQuestion, `exam-${activeQuestion.id}`, true)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white shadow-sm transition ${
                    playingKey === `exam-${activeQuestion.id}`
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {playingKey === `exam-${activeQuestion.id}` ? (
                    <>
                      <Square className="h-4 w-4" aria-hidden="true" /> Dừng phát
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" /> Phát âm thanh câu này
                    </>
                  )}
                </button>

                <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-blue-800 border border-blue-100">
                  Lượt nghe: {playCounts[activeQuestion.id] || 0} / 2
                </span>
              </div>
              {audioMsg && (
                <p className="mt-2.5 text-xs font-medium text-rose-700">{audioMsg}</p>
              )}
            </div>
          )}

          {activeQuestion.passage && (
            <div className="mt-4 whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 sm:text-sm">
              {activeQuestion.passage}
            </div>
          )}

          <p className="mt-4 text-base font-bold text-slate-900 sm:text-lg">
            {activeQuestion.question}
          </p>

          <div className="mt-4 space-y-2.5">
            {activeQuestion.options.map((opt, idx) => {
              const selected = answers[activeQuestion.id] === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectOption(activeQuestion.id, idx)}
                  className={`flex min-h-[48px] w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50 font-semibold text-indigo-950 ring-1 ring-indigo-500'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                      selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => handleGoQuestion(currentIdx - 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Câu trước
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => handleGoQuestion(currentIdx + 1)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
                >
                  Câu tiếp <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleManualSubmit}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Nộp bài & Xem điểm
                </button>
              )}

              {currentIdx < questions.length - 1 && (
                <button
                  type="button"
                  onClick={handleManualSubmit}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 sm:text-sm"
                >
                  Nộp sớm
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Result Summary & Detailed Review */}
      {result && (
        <div className="space-y-4">
          <div
            className={`rounded-2xl border p-5 shadow-sm sm:p-6 ${
              result.passed
                ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/70'
                : 'border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50/70'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-slate-800 shadow-xs">
                  <Trophy
                    className={`h-3.5 w-3.5 ${result.passed ? 'text-emerald-600' : 'text-amber-600'}`}
                    aria-hidden="true"
                  />
                  {result.passed ? 'Chúc mừng! Bạn đã đạt chuẩn chặng này' : 'Chưa đạt mốc — Xem lại phần giải thích bên dưới'}
                </div>
                <div className="mt-3 text-3xl font-extrabold text-slate-900 sm:text-4xl">
                  {result.scoreType === 'toeic'
                    ? `${result.score} điểm TOEIC`
                    : `${result.score} / 100 điểm`}
                </div>
                <p className="mt-1 text-sm text-slate-700">
                  Mốc đạt qua chặng:{' '}
                  <strong>
                    {result.scoreType === 'toeic' ? `${result.passScore} điểm` : `${result.passScore}/100`}
                  </strong>{' '}
                  • Đúng <strong>{result.correctCount}/{result.totalCount}</strong> câu ({result.accuracyPct}%) • Thời gian:{' '}
                  <strong>{formatCountdown(result.durationSec)}</strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:min-w-[220px]">
                <div className="rounded-xl border border-white bg-white/90 p-3 text-center shadow-xs">
                  <div className="text-[11px] font-semibold text-slate-500">Phần Nghe</div>
                  <div className="mt-0.5 text-xl font-bold text-blue-600">
                    {result.scoreType === 'toeic' ? result.listeningScore : `${result.listeningScore}/40`}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {result.listeningCorrect}/{result.listeningTotal} câu đúng
                  </div>
                </div>
                <div className="rounded-xl border border-white bg-white/90 p-3 text-center shadow-xs">
                  <div className="text-[11px] font-semibold text-slate-500">Phần Đọc</div>
                  <div className="mt-0.5 text-xl font-bold text-indigo-600">
                    {result.scoreType === 'toeic' ? result.readingScore : `${result.readingScore}/60`}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {result.readingCorrect}/{result.readingTotal} câu đúng
                  </div>
                </div>
              </div>
            </div>

            {!result.passed && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-white/80 px-3.5 py-2.5 text-xs font-medium text-amber-900 sm:text-sm">
                Gợi ý ưu tiên ôn bù:{' '}
                {result.listeningCorrect / Math.max(1, result.listeningTotal) <
                result.readingCorrect / Math.max(1, result.readingTotal)
                  ? 'Phần Nghe đang thấp hơn phần Đọc — hãy tăng thời lượng Dictation & Shadowing trong Ca tối T3/T5/T7.'
                  : 'Phần Đọc/Từ vựng đang thấp hơn phần Nghe — hãy ôn kỹ Từ vựng SRS Ca sáng và Sổ lỗi sai Ngữ pháp T2/T4/T6.'}
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Thi lại đề này
              </button>
              {result.passed && nextStage && (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    onGoNextStage?.(nextStage.id);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  Chuyển sang {nextStage.shortLabel}: {nextStage.title}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  onClose?.();
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Về trang Lộ trình
              </button>
            </div>
          </div>

          {/* Review All Questions */}
          <div className="space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Chữa chi tiết từng câu (đã mở khóa Transcript & nghe lại không giới hạn)
            </h3>
            {questions.map((q, idx) => {
              const chosen = answers[q.id];
              const isCorrect = chosen !== undefined && Number(chosen) === Number(q.correctIndex);
              const reviewPlayKey = `rev-${q.id}`;
              return (
                <div
                  key={q.id}
                  className={`rounded-2xl border bg-white p-4 shadow-sm sm:p-5 ${
                    isCorrect ? 'border-emerald-200' : 'border-rose-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isCorrect ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <XCircle className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
                      )}
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        Câu {idx + 1} • {q.partLabel} • {isCorrect ? 'Đúng' : chosen === undefined ? 'Bỏ trống' : 'Sai'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAskQuestionAi(q, chosen)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Hỏi Gia sư AI câu này
                    </button>
                  </div>

                  {q.audioScript && (
                    <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs sm:text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-blue-900">Transcript bài nghe:</span>
                        <button
                          type="button"
                          onClick={() => handlePlayAudio(q, reviewPlayKey, false)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-700"
                        >
                          {playingKey === reviewPlayKey ? (
                            <>
                              <Square className="h-3 w-3" aria-hidden="true" /> Dừng
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3" aria-hidden="true" /> Nghe lại
                            </>
                          )}
                        </button>
                      </div>
                      <p className="mt-1.5 text-slate-800">{q.audioScript}</p>
                    </div>
                  )}

                  {q.passage && (
                    <div className="mt-3 whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800">
                      {q.passage}
                    </div>
                  )}

                  <p className="mt-3 text-sm font-bold text-slate-900">{q.question}</p>

                  <div className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
                    {q.options.map((opt, oIdx) => {
                      const isRight = oIdx === q.correctIndex;
                      const isPicked = oIdx === chosen;
                      return (
                        <div
                          key={oIdx}
                          className={`rounded-lg border px-3 py-2 ${
                            isRight
                              ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900'
                              : isPicked
                                ? 'border-rose-300 bg-rose-50 text-rose-900'
                                : 'border-slate-100 bg-slate-50/50 text-slate-600'
                          }`}
                        >
                          <strong>{OPTION_LETTERS[oIdx]}.</strong> {opt}
                          {isRight && <span className="ml-2 text-xs font-bold text-emerald-700">(Đáp án đúng)</span>}
                          {isPicked && !isRight && <span className="ml-2 text-xs font-bold text-rose-700">(Bạn chọn)</span>}
                        </div>
                      );
                    })}
                  </div>

                  {q.explanation && (
                    <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                      <strong className="text-slate-900">Giải thích:</strong> {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
