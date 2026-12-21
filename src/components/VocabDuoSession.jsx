import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  Infinity as InfinityIcon,
  Flame,
  CheckCircle2,
  XCircle,
  Sparkles,
  Trophy,
  ArrowRight,
  Snail,
  Home,
} from 'lucide-react';
import { buildDuoLesson } from '../utils/vocabLesson';
import { speakText, stopSpeech } from '../utils/speech';
import { playCorrectSound, playTapSound, playWrongSound } from '../utils/sound';

const LESSON_SIZE = 8;

export default function VocabDuoSession({
  allVocab,
  srsMap,
  weekFilter = 'all',
  speed = 1.0,
  autoPlayAudio = true,
  soundEnabled = true,
  combo = 0,
  onToggleAutoPlay,
  onStepOutcome,
  onCompleteLesson,
  onAskAi,
  onGoDashboard,
}) {
  const [lessonSeed, setLessonSeed] = useState(0);
  const [queue, setQueue] = useState([]);
  const [totalInitialSteps, setTotalInitialSteps] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [phase, setPhase] = useState('playing'); // 'playing' | 'summary'

  // Single-choice step state
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [stepFeedback, setStepFeedback] = useState(null); // { isCorrect, xpEarned, word, isMatchPairs }
  const [speechError, setSpeechError] = useState('');

  // Match pairs state
  const [selectedLeftId, setSelectedLeftId] = useState(null);
  const [selectedRightId, setSelectedRightId] = useState(null);
  const [matchedIds, setMatchedIds] = useState([]);
  const [mismatchPair, setMismatchPair] = useState(null);

  // Lesson tracking
  const [wordTracker, setWordTracker] = useState({});
  const [lessonXp, setLessonXp] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [firstTryTotal, setFirstTryTotal] = useState(0);
  const [bestLessonCombo, setBestLessonCombo] = useState(0);
  const [summaryBonusXp, setSummaryBonusXp] = useState(0);

  const completedFiredRef = useRef(false);
  const mismatchTimerRef = useRef(null);
  const autoPlayedStepRef = useRef('');

  const vocabById = useMemo(() => {
    const map = new Map();
    for (const w of allVocab) map.set(w.id, w);
    return map;
  }, [allVocab]);

  const startFreshLesson = () => {
    stopSpeech();
    if (mismatchTimerRef.current) {
      clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
    const steps = buildDuoLesson(allVocab, srsMap, { weekFilter, maxSteps: LESSON_SIZE });
    setQueue(steps);
    setTotalInitialSteps(steps.length);
    setCompletedCount(0);
    setPhase('playing');
    setSelectedOptionId(null);
    setStepFeedback(null);
    setSpeechError('');
    setSelectedLeftId(null);
    setSelectedRightId(null);
    setMatchedIds([]);
    setMismatchPair(null);
    setWordTracker({});
    setLessonXp(0);
    setFirstTryCorrect(0);
    setFirstTryTotal(0);
    setBestLessonCombo(0);
    setSummaryBonusXp(0);
    completedFiredRef.current = false;
    autoPlayedStepRef.current = '';
  };

  useEffect(() => {
    startFreshLesson();
    return () => {
      stopSpeech();
      if (mismatchTimerRef.current) clearTimeout(mismatchTimerRef.current);
    };
    // Intentionally rebuild only when weekFilter or lessonSeed changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekFilter, lessonSeed]);

  const activeStep = queue[0] || null;
  const progressPct =
    totalInitialSteps > 0
      ? Math.min(100, Math.round((completedCount / totalInitialSteps) * 100))
      : 0;

  const speakWordSafe = (wordObj, rateOverride, silent = false) => {
    if (!wordObj) return;
    if (!silent) setSpeechError('');
    speakText(wordObj.word, {
      rate: rateOverride ?? speed,
      audioUrl: wordObj.audioUrl || '',
      onError: (msg) => {
        if (!silent) setSpeechError(msg);
      },
    });
  };

  // Auto-play audio silently when entering choose_meaning or listen_choose
  useEffect(() => {
    if (phase !== 'playing' || !activeStep || !autoPlayAudio) return;
    if (activeStep.type !== 'choose_meaning' && activeStep.type !== 'listen_choose') return;
    const key = `${lessonSeed}:${activeStep.id}`;
    if (autoPlayedStepRef.current === key) return;
    autoPlayedStepRef.current = key;
    const t = setTimeout(() => {
      speakWordSafe(activeStep.word, activeStep.type === 'listen_choose' ? 1.0 : speed, true);
    }, 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activeStep?.id, autoPlayAudio, lessonSeed]);

  // Fire lesson completion once when summary starts
  useEffect(() => {
    if (phase !== 'summary' || completedFiredRef.current) return;
    completedFiredRef.current = true;
    const accuracy =
      firstTryTotal > 0 ? Math.round((firstTryCorrect / firstTryTotal) * 100) : 100;
    const wordResults = Object.entries(wordTracker).map(([wordId, stat]) => ({
      wordId,
      rating: stat.wrong === 0 ? 'good' : 'hard',
      right: stat.right,
      wrong: stat.wrong,
    }));
    const bonus = onCompleteLesson?.(wordResults, { accuracy, totalWords: wordResults.length }) || 0;
    setSummaryBonusXp(bonus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const recordWordStat = (wordId, isCorrect) => {
    if (!wordId) return;
    setWordTracker((prev) => {
      const cur = prev[wordId] || { right: 0, wrong: 0 };
      return {
        ...prev,
        [wordId]: {
          right: cur.right + (isCorrect ? 1 : 0),
          wrong: cur.wrong + (isCorrect ? 0 : 1),
        },
      };
    });
  };

  const handleChooseOption = (option) => {
    if (!activeStep || stepFeedback) return;
    setSelectedOptionId(option.id);
    const isCorrect = option.isCorrect || option.id === activeStep.correctOptionId;

    recordWordStat(activeStep.word.id, isCorrect);
    if (!activeStep.isRetry) {
      setFirstTryTotal((n) => n + 1);
      if (isCorrect) setFirstTryCorrect((n) => n + 1);
    }

    const res = onStepOutcome?.({
      isCorrect,
      isRetry: Boolean(activeStep.isRetry),
      isMatchPairs: false,
    });
    const xpEarned = res?.xpGained || 0;
    const newCombo = res?.combo ?? (isCorrect ? combo + 1 : 0);
    if (xpEarned > 0) setLessonXp((x) => x + xpEarned);
    if (newCombo > bestLessonCombo) setBestLessonCombo(newCombo);

    if (isCorrect && activeStep.type === 'choose_word' && autoPlayAudio) {
      speakWordSafe(activeStep.word, speed, true);
    }

    setStepFeedback({
      isCorrect,
      xpEarned,
      word: activeStep.word,
      isMatchPairs: false,
    });
  };

  const evaluateMatchPair = (leftId, rightId) => {
    if (!activeStep || activeStep.type !== 'match_pairs') return;
    if (leftId === rightId) {
      const nextMatched = [...matchedIds, leftId];
      setMatchedIds(nextMatched);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      recordWordStat(leftId, true);

      if (nextMatched.length >= activeStep.words.length) {
        if (!activeStep.isRetry) {
          setFirstTryTotal((n) => n + 1);
          setFirstTryCorrect((n) => n + 1);
        }
        const res = onStepOutcome?.({
          isCorrect: true,
          isRetry: Boolean(activeStep.isRetry),
          isMatchPairs: true,
        });
        const xpEarned = res?.xpGained || 0;
        const newCombo = res?.combo ?? combo + 1;
        if (xpEarned > 0) setLessonXp((x) => x + xpEarned);
        if (newCombo > bestLessonCombo) setBestLessonCombo(newCombo);
        setStepFeedback({
          isCorrect: true,
          xpEarned,
          word: null,
          isMatchPairs: true,
        });
      } else {
        playCorrectSound(soundEnabled, Math.min(nextMatched.length + 1, 5));
      }
    } else {
      recordWordStat(leftId, false);
      playWrongSound(soundEnabled);
      setMismatchPair({ leftId, rightId });
      setSelectedLeftId(null);
      setSelectedRightId(null);
      if (mismatchTimerRef.current) clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = setTimeout(() => {
        setMismatchPair(null);
        mismatchTimerRef.current = null;
      }, 480);
    }
  };

  const handleTapLeft = (item) => {
    if (matchedIds.includes(item.id) || stepFeedback) return;
    playTapSound(soundEnabled);
    if (autoPlayAudio) {
      const w = vocabById.get(item.id);
      if (w) speakWordSafe(w, speed, true);
    }
    if (selectedLeftId === item.id) {
      setSelectedLeftId(null);
      return;
    }
    setSelectedLeftId(item.id);
    if (selectedRightId) {
      evaluateMatchPair(item.id, selectedRightId);
    }
  };

  const handleTapRight = (item) => {
    if (matchedIds.includes(item.id) || stepFeedback) return;
    playTapSound(soundEnabled);
    if (selectedRightId === item.id) {
      setSelectedRightId(null);
      return;
    }
    setSelectedRightId(item.id);
    if (selectedLeftId) {
      evaluateMatchPair(selectedLeftId, item.id);
    }
  };

  const handleContinue = () => {
    if (!activeStep || !stepFeedback) return;
    stopSpeech();
    const rest = queue.slice(1);
    const nextQueue = stepFeedback.isCorrect
      ? rest
      : [
          ...rest,
          {
            ...activeStep,
            id: `${activeStep.id}-r-${Date.now()}`,
            isRetry: true,
          },
        ];

    if (stepFeedback.isCorrect) {
      setCompletedCount((c) => c + 1);
    }

    setSelectedOptionId(null);
    setStepFeedback(null);
    setSpeechError('');
    setSelectedLeftId(null);
    setSelectedRightId(null);
    setMatchedIds([]);
    setMismatchPair(null);

    if (nextQueue.length === 0) {
      setQueue([]);
      setPhase('summary');
    } else {
      setQueue(nextQueue);
    }
  };

  const handleAskWordAi = (word) => {
    if (!word || !onAskAi) return;
    const prompt = `Hãy giải thích thật dễ hiểu cho người mất gốc từ vựng TOEIC sau:
- Từ: "${word.word}" (${word.pos}) ${word.ipa}
- Nghĩa tiếng Việt: ${word.meaning}
- Câu ví dụ: "${word.example}" (${word.exampleVi})
Hãy cho tôi: (1) Cách đọc mẹo bằng tiếng Việt gần gũi, (2) 1 mẹo nhớ nhanh từ này, (3) 1 cụm từ hay đi kèm trong văn phòng/TOEIC.`;
    onAskAi(prompt, `Từ vựng: ${word.word}`);
  };

  if (allVocab.length === 0 || (phase === 'playing' && totalInitialSteps === 0)) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-medium text-slate-600">
          Chưa có từ vựng nào trong tuần đang lọc. Hãy chuyển bộ lọc về &quot;Tất cả tuần&quot; nhé.
        </p>
      </div>
    );
  }

  if (phase === 'summary') {
    const accuracy =
      firstTryTotal > 0 ? Math.round((firstTryCorrect / firstTryTotal) * 100) : 100;
    const practicedWords = Object.entries(wordTracker)
      .map(([id, stat]) => ({ word: vocabById.get(id), stat }))
      .filter((x) => x.word);
    const totalEarned = lessonXp + summaryBonusXp;

    return (
      <div className="mx-auto max-w-xl animate-pop-in space-y-5 rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-md">
          <Trophy className="h-9 w-9" aria-hidden="true" />
        </div>

        <div>
          <h3 className="text-2xl font-bold text-slate-900">Hoàn thành bài học!</h3>
          <p className="mt-1 text-sm text-slate-500">
            Tiến độ ôn tập SRS đã tự động cập nhật cho {practicedWords.length} từ vừa luyện.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
            <div className="text-[11px] font-semibold text-amber-700">Tổng XP</div>
            <div className="mt-0.5 text-xl font-bold text-amber-600">+{totalEarned}</div>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
            <div className="text-[11px] font-semibold text-emerald-700">Chính xác</div>
            <div className="mt-0.5 text-xl font-bold text-emerald-600">{accuracy}%</div>
          </div>
          <div className="rounded-2xl border border-orange-200 bg-orange-50 p-3">
            <div className="text-[11px] font-semibold text-orange-700">Combo cao nhất</div>
            <div className="mt-0.5 text-xl font-bold text-orange-600">x{Math.max(1, bestLessonCombo)}</div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Từ đã luyện trong bài ({practicedWords.length})
          </div>
          <div className="mt-2.5 divide-y divide-slate-200/80">
            {practicedWords.map(({ word, stat }) => {
              const masteredNow = stat.wrong === 0;
              return (
                <div key={word.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900">{word.word}</span>
                    <span className="ml-2 text-slate-500">— {word.meaning}</span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      masteredNow
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {masteredNow ? 'Nhớ tốt' : 'Ôn lại sau'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => setLessonSeed((s) => s + 1)}
            className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl border-b-4 border-emerald-700 bg-emerald-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-600 active:translate-y-[2px] active:border-b-2"
          >
            Học bài tiếp theo <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onGoDashboard}
            className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <Home className="h-4 w-4" aria-hidden="true" /> Về Lộ trình
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {/* Top Duolingo Progress Header */}
      <div className="flex items-center gap-2.5">
        <div
          className="h-3.5 flex-1 overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Tiến độ bài học từ vựng"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-green-400 transition-all duration-300"
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
        </div>

        <span
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 ring-1 ring-sky-200"
          title="Không giới hạn tim — sai vẫn luyện lại thoải mái"
        >
          <InfinityIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Không giới hạn tim</span>
        </span>

        {combo >= 2 && (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-700">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" /> x{combo}
          </span>
        )}

        <button
          type="button"
          onClick={onToggleAutoPlay}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
            autoPlayAudio
              ? 'border-blue-200 bg-blue-50 text-blue-600'
              : 'border-slate-200 bg-white text-slate-400'
          }`}
          aria-label={autoPlayAudio ? 'Tắt tự động phát âm' : 'Bật tự động phát âm'}
          title={autoPlayAudio ? 'Tự động phát âm: Bật' : 'Tự động phát âm: Tắt'}
        >
          {autoPlayAudio ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
        </button>

        <button
          type="button"
          onClick={() => setLessonSeed((s) => s + 1)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          aria-label="Đổi bài học mới"
          title="Đổi bài học mới"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Retry badge */}
      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
        <span>
          Câu {Math.min(completedCount + 1, totalInitialSteps)} / {totalInitialSteps}
        </span>
        {activeStep?.isRetry ? (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
            Ôn lại câu vừa sai
          </span>
        ) : (
          <span className="text-emerald-700">+{lessonXp} XP bài này</span>
        )}
      </div>

      {speechError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
          {speechError}
        </div>
      )}

      {/* Exercise Stage Card */}
      {activeStep && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          {/* TYPE 1: Choose Vietnamese Meaning */}
          {activeStep.type === 'choose_meaning' && (
            <div className="space-y-5">
              <div className="text-xs font-bold uppercase tracking-wide text-blue-600">
                Chọn nghĩa đúng của từ này
              </div>
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-2xl font-bold text-slate-900 sm:text-3xl">
                      {activeStep.word.word}
                    </span>
                    <span className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-700">
                      {activeStep.word.pos}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-slate-500">{activeStep.word.ipa}</div>
                </div>
                <button
                  type="button"
                  onClick={() => speakWordSafe(activeStep.word, speed)}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-b-4 border-blue-700 bg-blue-600 text-white transition hover:bg-blue-700 active:translate-y-[2px] active:border-b-2"
                  aria-label="Nghe phát âm từ"
                >
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {activeStep.options.map((opt) => {
                  const picked = selectedOptionId === opt.id;
                  const answered = Boolean(stepFeedback);
                  let cls =
                    'border-slate-200 border-b-slate-300 bg-white text-slate-800 hover:bg-slate-50';
                  if (answered) {
                    if (opt.isCorrect) {
                      cls = 'border-emerald-500 border-b-emerald-600 bg-emerald-50 text-emerald-900';
                    } else if (picked && !opt.isCorrect) {
                      cls = 'border-rose-400 border-b-rose-500 bg-rose-50 text-rose-900 animate-shake';
                    } else {
                      cls = 'border-slate-200 border-b-slate-200 bg-slate-50 text-slate-400 opacity-70';
                    }
                  }
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answered}
                      onClick={() => handleChooseOption(opt)}
                      className={`min-h-[54px] rounded-2xl border-2 border-b-4 px-4 py-3 text-left text-sm font-bold transition active:translate-y-[2px] active:border-b-2 disabled:cursor-default ${cls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE 2: Choose English Word */}
          {activeStep.type === 'choose_word' && (
            <div className="space-y-5">
              <div className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                Chọn từ tiếng Anh phù hợp
              </div>
              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-5 text-center">
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                  {activeStep.word.pos}
                </span>
                <div className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
                  {activeStep.word.meaning}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {activeStep.options.map((opt) => {
                  const picked = selectedOptionId === opt.id;
                  const answered = Boolean(stepFeedback);
                  let cls =
                    'border-slate-200 border-b-slate-300 bg-white text-slate-900 hover:bg-slate-50';
                  if (answered) {
                    if (opt.isCorrect) {
                      cls = 'border-emerald-500 border-b-emerald-600 bg-emerald-50 text-emerald-900';
                    } else if (picked && !opt.isCorrect) {
                      cls = 'border-rose-400 border-b-rose-500 bg-rose-50 text-rose-900 animate-shake';
                    } else {
                      cls = 'border-slate-200 border-b-slate-200 bg-slate-50 text-slate-400 opacity-70';
                    }
                  }
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answered}
                      onClick={() => handleChooseOption(opt)}
                      className={`min-h-[56px] rounded-2xl border-2 border-b-4 px-3 py-3 text-center text-base font-bold transition active:translate-y-[2px] active:border-b-2 disabled:cursor-default ${cls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE 3: Listen & Choose */}
          {activeStep.type === 'listen_choose' && (
            <div className="space-y-5">
              <div className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                Nghe và chọn đúng từ tiếng Anh
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-6">
                <button
                  type="button"
                  onClick={() => speakWordSafe(activeStep.word, 1.0)}
                  className="inline-flex min-h-[60px] items-center gap-2.5 rounded-2xl border-b-4 border-blue-700 bg-blue-600 px-6 py-3 text-base font-bold text-white shadow-sm transition hover:bg-blue-700 active:translate-y-[2px] active:border-b-2"
                  aria-label="Nghe tốc độ thường 1.0x"
                >
                  <Volume2 className="h-6 w-6" aria-hidden="true" /> Nghe (1.0x)
                </button>
                <button
                  type="button"
                  onClick={() => speakWordSafe(activeStep.word, 0.8)}
                  className="inline-flex min-h-[60px] items-center gap-2 rounded-2xl border-2 border-b-4 border-sky-300 border-b-sky-400 bg-white px-4 py-3 text-sm font-bold text-sky-700 transition hover:bg-sky-50 active:translate-y-[2px] active:border-b-2"
                  aria-label="Nghe chậm 0.8x"
                >
                  <Snail className="h-5 w-5" aria-hidden="true" /> Chậm 0.8x
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {activeStep.options.map((opt) => {
                  const picked = selectedOptionId === opt.id;
                  const answered = Boolean(stepFeedback);
                  let cls =
                    'border-slate-200 border-b-slate-300 bg-white text-slate-900 hover:bg-slate-50';
                  if (answered) {
                    if (opt.isCorrect) {
                      cls = 'border-emerald-500 border-b-emerald-600 bg-emerald-50 text-emerald-900';
                    } else if (picked && !opt.isCorrect) {
                      cls = 'border-rose-400 border-b-rose-500 bg-rose-50 text-rose-900 animate-shake';
                    } else {
                      cls = 'border-slate-200 border-b-slate-200 bg-slate-50 text-slate-400 opacity-70';
                    }
                  }
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answered}
                      onClick={() => handleChooseOption(opt)}
                      className={`min-h-[56px] rounded-2xl border-2 border-b-4 px-3 py-3 text-center text-base font-bold transition active:translate-y-[2px] active:border-b-2 disabled:cursor-default ${cls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE 4: Fill in the blank */}
          {activeStep.type === 'fill_blank' && (
            <div className="space-y-5">
              <div className="text-xs font-bold uppercase tracking-wide text-amber-700">
                Chọn từ điền vào chỗ trống
              </div>

              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-4 sm:p-5">
                <p className="text-lg font-bold leading-relaxed text-slate-900">
                  {activeStep.blankedSentence}
                </p>
                {activeStep.word.exampleVi && (
                  <p className="mt-2 text-sm text-slate-600">
                    Nghĩa: {activeStep.word.exampleVi}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {activeStep.options.map((opt) => {
                  const picked = selectedOptionId === opt.id;
                  const answered = Boolean(stepFeedback);
                  let cls =
                    'border-slate-200 border-b-slate-300 bg-white text-slate-900 hover:bg-slate-50';
                  if (answered) {
                    if (opt.isCorrect) {
                      cls = 'border-emerald-500 border-b-emerald-600 bg-emerald-50 text-emerald-900';
                    } else if (picked && !opt.isCorrect) {
                      cls = 'border-rose-400 border-b-rose-500 bg-rose-50 text-rose-900 animate-shake';
                    } else {
                      cls = 'border-slate-200 border-b-slate-200 bg-slate-50 text-slate-400 opacity-70';
                    }
                  }
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answered}
                      onClick={() => handleChooseOption(opt)}
                      className={`min-h-[56px] rounded-2xl border-2 border-b-4 px-3 py-3 text-center text-base font-bold transition active:translate-y-[2px] active:border-b-2 disabled:cursor-default ${cls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE 5: Match Pairs */}
          {activeStep.type === 'match_pairs' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-purple-700">
                  Chạm nối cặp từ tiếng Anh ↔ nghĩa Việt
                </span>
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-bold text-purple-700">
                  {matchedIds.length}/{activeStep.words.length} cặp
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2.5">
                  {activeStep.leftItems.map((item) => {
                    const isMatched = matchedIds.includes(item.id);
                    const isSelected = selectedLeftId === item.id;
                    const isWrong = mismatchPair?.leftId === item.id;
                    let cls =
                      'border-slate-200 border-b-slate-300 bg-white text-slate-900 hover:bg-slate-50';
                    if (isMatched) {
                      cls = 'border-emerald-300 border-b-emerald-300 bg-emerald-50 text-emerald-700 opacity-65';
                    } else if (isWrong) {
                      cls = 'border-rose-400 border-b-rose-500 bg-rose-50 text-rose-900 animate-shake';
                    } else if (isSelected) {
                      cls = 'border-blue-500 border-b-blue-600 bg-blue-50 text-blue-800';
                    }
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={isMatched || Boolean(stepFeedback)}
                        onClick={() => handleTapLeft(item)}
                        className={`flex min-h-[56px] w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-b-4 px-3 py-2.5 text-center text-sm font-bold transition active:translate-y-[2px] active:border-b-2 disabled:cursor-default ${cls}`}
                      >
                        {isMatched && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2.5">
                  {activeStep.rightItems.map((item) => {
                    const isMatched = matchedIds.includes(item.id);
                    const isSelected = selectedRightId === item.id;
                    const isWrong = mismatchPair?.rightId === item.id;
                    let cls =
                      'border-slate-200 border-b-slate-300 bg-white text-slate-800 hover:bg-slate-50';
                    if (isMatched) {
                      cls = 'border-emerald-300 border-b-emerald-300 bg-emerald-50 text-emerald-700 opacity-65';
                    } else if (isWrong) {
                      cls = 'border-rose-400 border-b-rose-500 bg-rose-50 text-rose-900 animate-shake';
                    } else if (isSelected) {
                      cls = 'border-blue-500 border-b-blue-600 bg-blue-50 text-blue-800';
                    }
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={isMatched || Boolean(stepFeedback)}
                        onClick={() => handleTapRight(item)}
                        className={`flex min-h-[56px] w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-b-4 px-2.5 py-2.5 text-center text-xs font-bold leading-snug transition active:translate-y-[2px] active:border-b-2 disabled:cursor-default sm:text-sm ${cls}`}
                      >
                        {isMatched && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Docked Sticky Bottom Feedback Sheet */}
      {stepFeedback && (
        <div
          className={`sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-20 animate-pop-in rounded-3xl border-2 p-4 shadow-lg lg:bottom-4 ${
            stepFeedback.isCorrect
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-rose-300 bg-rose-50 text-rose-950'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              {stepFeedback.isCorrect ? (
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" aria-hidden="true" />
              )}
              <div className="text-sm">
                <div className="font-bold">
                  {stepFeedback.isCorrect
                    ? `Chính xác!${stepFeedback.xpEarned > 0 ? ` +${stepFeedback.xpEarned} XP` : ''}`
                    : 'Chưa đúng — câu này sẽ quay lại cuối bài nhé!'}
                </div>
                {stepFeedback.word && (
                  <div className="mt-1 text-xs leading-relaxed opacity-90 sm:text-sm">
                    <strong>{stepFeedback.word.word}</strong> ({stepFeedback.word.ipa}) ={' '}
                    <strong>{stepFeedback.word.meaning}</strong>
                    {stepFeedback.word.example && (
                      <div className="mt-0.5 text-xs opacity-80">
                        Ví dụ: {stepFeedback.word.example}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {stepFeedback.word && !stepFeedback.isCorrect && (
              <button
                type="button"
                onClick={() => handleAskWordAi(stepFeedback.word)}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs font-bold text-indigo-700 shadow-sm hover:bg-indigo-50"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Hỏi AI
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleContinue}
            className={`mt-3 min-h-[50px] w-full rounded-2xl border-b-4 px-5 py-3 text-sm font-bold text-white transition active:translate-y-[2px] active:border-b-2 ${
              stepFeedback.isCorrect
                ? 'border-emerald-700 bg-emerald-500 hover:bg-emerald-600'
                : 'border-rose-700 bg-rose-500 hover:bg-rose-600'
            }`}
          >
            {stepFeedback.isCorrect ? 'Tiếp tục' : 'Đã hiểu, tiếp tục'}
          </button>
        </div>
      )}
    </div>
  );
}
