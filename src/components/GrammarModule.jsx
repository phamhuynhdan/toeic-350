import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Sparkles,
  Lightbulb,
  Trash2,
  Upload,
  Copy,
  Check,
  AlertCircle,
  Layers,
  RotateCcw,
  ChevronDown,
  Timer,
  Pause,
  Play,
  Tag,
  CalendarCheck2,
  ArrowRight,
  BookOpen,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import grammarData from '../data/grammar.json';
import ModalDialog from './ModalDialog';
import ReadingPassageSection from './ReadingPassageSection';
import { copyTextToClipboard, normalizeWeek } from '../utils/storage';
import { playCelebrateSound } from '../utils/sound';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export const MISTAKE_REASONS = [
  { id: 'vocab', label: 'Thiếu từ vựng', activeClass: 'bg-sky-600 text-white border-sky-600', pillClass: 'bg-sky-100 text-sky-800' },
  { id: 'grammar', label: 'Hổng ngữ pháp', activeClass: 'bg-indigo-600 text-white border-indigo-600', pillClass: 'bg-indigo-100 text-indigo-800' },
  { id: 'trap', label: 'Bẫy nghe-paraphrase', activeClass: 'bg-amber-500 text-white border-amber-500', pillClass: 'bg-amber-100 text-amber-800' },
  { id: 'time', label: 'Thiếu giờ', activeClass: 'bg-rose-600 text-white border-rose-600', pillClass: 'bg-rose-100 text-rose-800' },
];

const TIMER_PRESETS = [
  { id: 'p56', label: '20p Part 5–6', minutes: 20 },
  { id: 'reading', label: '75p Reading', minutes: 75 },
  { id: 'full', label: '120p Full Test', minutes: 120 },
];

function formatTimer(totalSec) {
  const safe = Math.max(0, Math.trunc(totalSec));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

const GRAMMAR_JSON_TEMPLATE = JSON.stringify(
  [
    {
      week: 2,
      sentence: 'Please sign the contract _______ Friday afternoon.',
      options: ['at', 'on', 'in', 'by'],
      correctIndex: 3,
      explanation: {
        translation: 'Vui lòng ký hợp đồng trước chiều thứ Sáu.',
        signal: "Ngữ cảnh hạn chót nộp/ký giấy tờ ('trước lúc...') dùng 'by'.",
        trapReason: 'on dùng cho đúng ngày hôm đó, at dùng cho giờ, in dùng cho tháng/năm.',
        quickTip: 'Hạn chót (deadline) trước thứ/ngày → chọn BY.',
      },
    },
  ],
  null,
  2
);

function QuestionCard({
  question,
  index,
  totalCount = null,
  savedAnswer,
  mistakeTag = '',
  isInMistakes = false,
  retryMode = false,
  onSelectAnswer,
  onTagMistake,
  onAskAi,
  onRemoveMistake,
  onDeleteQuestion,
  showLessonBadge,
}) {
  const [retryChoice, setRetryChoice] = useState(null);
  const selectedIndex = retryMode ? retryChoice : savedAnswer?.selectedIndex ?? null;
  const isAnswered = selectedIndex !== null && selectedIndex !== undefined;
  const isCorrect = isAnswered && selectedIndex === question.correctIndex;

  const handleChoose = (optIdx) => {
    if (retryMode) {
      setRetryChoice(optIdx);
    }
    onSelectAnswer(question, optIdx);
  };

  const handleAsk = () => {
    const chosenText =
      isAnswered && question.options[selectedIndex]
        ? `${OPTION_LETTERS[selectedIndex]}. ${question.options[selectedIndex]}`
        : 'Chưa chọn';
    const correctText = `${OPTION_LETTERS[question.correctIndex]}. ${question.options[question.correctIndex]}`;
    const prompt = `Hãy giải thích câu trắc nghiệm TOEIC Part 5 này theo đúng chặng học hiện tại của tôi:
- Câu hỏi: "${question.sentence}"
- Các đáp án: ${question.options.map((o, i) => `${OPTION_LETTERS[i]}. ${o}`).join(' | ')}
- Đáp án tôi đã chọn: ${chosenText}
- Đáp án đúng: ${correctText}`;
    onAskAi(prompt, `Part 5: ${question.id}`);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wide text-blue-600">
          Câu {index + 1}
          {totalCount ? ` / ${totalCount}` : ''} {showLessonBadge ? `• ${showLessonBadge}` : ''}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {retryMode && isAnswered && !isCorrect && (
            <button
              type="button"
              onClick={() => setRetryChoice(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Thử lại
            </button>
          )}
          {onRemoveMistake && isCorrect && (
            <button
              type="button"
              onClick={() => onRemoveMistake(question.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <Trash2 className="h-3.5 w-3.5" /> Đã hiểu — Xóa khỏi sổ lỗi
            </button>
          )}
          {onDeleteQuestion && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Xóa câu Part 5 tự nạp này?')) {
                  onDeleteQuestion(question.id);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              aria-label="Xóa câu hỏi tự nạp"
              title="Xóa câu hỏi tự nạp"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleAsk}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Sparkles className="h-3.5 w-3.5" /> Giải thích dễ hiểu với AI
          </button>
        </div>
      </div>

      <p className="mt-2.5 text-base font-semibold text-slate-900">{question.sentence}</p>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {question.options.map((opt, idx) => {
          const isPicked = selectedIndex === idx;
          const isRightOption = idx === question.correctIndex;

          let btnStyle = 'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100';
          if (isAnswered) {
            if (isRightOption) {
              btnStyle = 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
            } else if (isPicked && !isRightOption) {
              btnStyle = 'border-rose-400 bg-rose-50 text-rose-900';
            } else {
              btnStyle = 'border-slate-200 bg-white text-slate-400';
            }
          }

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleChoose(idx)}
              className={`flex min-h-[48px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${btnStyle}`}
            >
              <span>
                <strong className="mr-2">{OPTION_LETTERS[idx]}.</strong>
                {opt}
              </span>
              {isAnswered && isRightOption && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
              {isAnswered && isPicked && !isRightOption && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
            </button>
          );
        })}
      </div>

      {/* Mistake Reason Tagging (shown when wrong or inside Sổ lỗi sai) */}
      {(isInMistakes || (isAnswered && !isCorrect)) && onTagMistake && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
            <Tag className="h-3 w-3 text-slate-400" aria-hidden="true" />
            Nguyên nhân sai:
          </span>
          {MISTAKE_REASONS.map((r) => {
            const active = mistakeTag === r.id;
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={active}
                onClick={() => onTagMistake(question.id, active ? '' : r.id)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? r.activeClass
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      )}

      {isAnswered && question.explanation && (question.explanation.translation || question.explanation.signal || question.explanation.trapReason || question.explanation.quickTip) && (
        <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
          <div className="font-semibold text-slate-900">
            {isCorrect ? 'Chính xác!' : 'Chưa đúng — câu này đã được lưu vào Sổ lỗi sai để ôn lại.'}
          </div>
          {question.explanation.translation && (
            <p>
              <strong className="text-slate-900">1. Dịch nghĩa:</strong> {question.explanation.translation}
            </p>
          )}
          {question.explanation.signal && (
            <p>
              <strong className="text-blue-700">2. Dấu hiệu nhận biết:</strong> {question.explanation.signal}
            </p>
          )}
          {question.explanation.trapReason && (
            <p>
              <strong className="text-rose-700">3. Lý do bẫy sai:</strong> {question.explanation.trapReason}
            </p>
          )}
          {question.explanation.quickTip && (
            <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-900">
              <strong>4. Mẹo nhớ 1 dòng:</strong> {question.explanation.quickTip}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function GrammarModule({
  grammarState,
  readingPassages = [],
  readingAnswers = {},
  currentWeek = 1,
  soundEnabled = true,
  subTabIntent = null,
  onClearSubTabIntent,
  onAnswerQuestion,
  onAnswerReading,
  onImportReading,
  onDeleteReading,
  onSaveParaphraseCard,
  onTagMistake,
  onRemoveMistake,
  onImportQuestions,
  onDeleteQuestion,
  onAskAi,
  onNavigateVocab,
}) {
  const [subTab, setSubTab] = useState('lessons'); // 'lessons' | 'reading' | 'custom' | 'mistakes'
  const [wrongStreak, setWrongStreak] = useState(0);
  const [lastWrongHint, setLastWrongHint] = useState(null);
  const [activeLessonId, setActiveLessonId] = useState(grammarData[0].id);
  const [mistakeFilter, setMistakeFilter] = useState('all');
  const [sundayMode, setSundayMode] = useState(false);
  const [sundayIdx, setSundayIdx] = useState(0);
  const [sundayClearedCount, setSundayClearedCount] = useState(0);
  const [sundayDone, setSundayDone] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [importStatus, setImportStatus] = useState(null);
  const [templateCopied, setTemplateCopied] = useState(false);

  // Reading Speed Countdown Timer state
  const [timerPreset, setTimerPreset] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);
  const [sessionStats, setSessionStats] = useState({ answered: 0, correct: 0 });
  const elapsedRef = useRef(0);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    if (!subTabIntent) return;
    if (subTabIntent.subTab) {
      setSubTab(subTabIntent.subTab);
    }
    if (subTabIntent.sundayDrill) {
      setSundayMode(true);
      setSundayIdx(0);
      setSundayDone(false);
      setSundayClearedCount(0);
    }
    onClearSubTabIntent?.();
  }, [subTabIntent, onClearSubTabIntent]);

  useEffect(() => {
    if (!timerRunning || !timerPreset) return undefined;
    const id = setInterval(() => {
      elapsedRef.current += 1;
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, timerPreset]);

  useEffect(() => {
    if (timerRunning && timerPreset && secondsLeft === 0) {
      setTimerRunning(false);
      setTimerFinished(true);
      playCelebrateSound(soundEnabledRef.current);
    }
  }, [secondsLeft, timerRunning, timerPreset]);

  const startTimerPreset = (preset) => {
    setTimerPreset(preset);
    setSecondsLeft(preset.minutes * 60);
    setTimerRunning(true);
    setTimerFinished(false);
    setSessionStats({ answered: 0, correct: 0 });
    elapsedRef.current = 0;
  };

  const stopAndClearTimer = () => {
    setTimerRunning(false);
    setTimerPreset(null);
    setSecondsLeft(0);
    setTimerFinished(false);
    setSessionStats({ answered: 0, correct: 0 });
    elapsedRef.current = 0;
  };

  const resetTimerPreset = () => {
    if (!timerPreset) return;
    setSecondsLeft(timerPreset.minutes * 60);
    setTimerRunning(true);
    setTimerFinished(false);
    setSessionStats({ answered: 0, correct: 0 });
    elapsedRef.current = 0;
  };

  const handleSelectAnswerWithStats = (question, selectedIndex) => {
    const isRight = selectedIndex === question.correctIndex;
    if (timerPreset && timerRunning) {
      setSessionStats((prev) => ({
        answered: prev.answered + 1,
        correct: prev.correct + (isRight ? 1 : 0),
      }));
    }
    if (isRight) {
      setWrongStreak(0);
      setLastWrongHint(null);
    } else {
      setWrongStreak((s) => s + 1);
      setLastWrongHint({
        tip:
          question?.explanation?.quickTip ||
          'Mẹo: Khoanh vùng từ ngay trước & sau chỗ trống để xác định từ loại/cấu trúc trước khi dịch cả câu.',
        prompt: `Tôi vừa sai liên tiếp vài câu. Hãy giải thích ngắn gọn giúp tôi không bị rối:\n- Câu: "${question.sentence}"\n- Đáp án đúng: ${OPTION_LETTERS[question.correctIndex]}. ${question.options[question.correctIndex]}`,
        label: `Gỡ rối Part 5: ${question.id}`,
      });
    }
    onAnswerQuestion(question, selectedIndex);
  };

  const handleAnswerReadingWithStats = (question, selectedIndex) => {
    const isRight = selectedIndex === question.correctIndex;
    if (timerPreset && timerRunning) {
      setSessionStats((prev) => ({
        answered: prev.answered + 1,
        correct: prev.correct + (isRight ? 1 : 0),
      }));
    }
    if (isRight) {
      setWrongStreak(0);
      setLastWrongHint(null);
    } else {
      setWrongStreak((s) => s + 1);
      setLastWrongHint({
        tip:
          question?.explanation ||
          'Mẹo đọc hiểu: Đừng tìm từ giống hệt trong bài — hãy tìm cụm đồng nghĩa (Paraphrase) với đáp án.',
        prompt: `Tôi vừa sai liên tiếp khi đọc hiểu. Hãy chỉ nhanh dấu hiệu quyết định đáp án đúng cho câu: "${question.question}" → Đáp án đúng: ${OPTION_LETTERS[question.correctIndex]}. ${question.options[question.correctIndex]}`,
        label: 'Gỡ rối Đọc hiểu',
      });
    }
    onAnswerReading?.(question, selectedIndex);
  };

  const avgSecPerQuestion =
    sessionStats.answered > 0 && timerPreset
      ? Math.max(1, Math.round((timerPreset.minutes * 60 - secondsLeft) / sessionStats.answered))
      : 0;

  const customQuestions = grammarState.customQuestions || [];
  const mistakeTags = grammarState.mistakeTags || {};
  const mistakeIdSet = useMemo(() => new Set(grammarState.mistakeIds || []), [grammarState.mistakeIds]);

  const activeLesson =
    grammarData.find((l) => l.id === activeLessonId) || grammarData[0];

  const allQuestionsMap = useMemo(() => {
    const map = {};
    for (const lesson of grammarData) {
      for (const q of lesson.questions) {
        map[q.id] = { question: q, lessonShort: lesson.shortTitle };
      }
    }
    for (const q of customQuestions) {
      map[q.id] = {
        question: q,
        lessonShort: q.week ? `Đề tự nạp (T${q.week})` : 'Đề tự nạp',
      };
    }
    return map;
  }, [customQuestions]);

  const mistakeItems = useMemo(() => {
    return (grammarState.mistakeIds || [])
      .map((id) => allQuestionsMap[id])
      .filter(Boolean);
  }, [grammarState.mistakeIds, allQuestionsMap]);

  const mistakeReasonCounts = useMemo(() => {
    const counts = { all: mistakeItems.length, untagged: 0, vocab: 0, grammar: 0, trap: 0, time: 0 };
    for (const entry of mistakeItems) {
      const tag = mistakeTags[entry.question.id];
      if (tag && tag in counts) counts[tag] += 1;
      else counts.untagged += 1;
    }
    return counts;
  }, [mistakeItems, mistakeTags]);

  const topReasonInfo = useMemo(() => {
    let best = null;
    for (const r of MISTAKE_REASONS) {
      const count = mistakeReasonCounts[r.id] || 0;
      if (count > 0 && (!best || count > best.count)) {
        best = { ...r, count };
      }
    }
    return best;
  }, [mistakeReasonCounts]);

  const filteredMistakeItems = useMemo(() => {
    if (mistakeFilter === 'all') return mistakeItems;
    if (mistakeFilter === 'untagged') {
      return mistakeItems.filter((entry) => !mistakeTags[entry.question.id]);
    }
    return mistakeItems.filter((entry) => mistakeTags[entry.question.id] === mistakeFilter);
  }, [mistakeItems, mistakeFilter, mistakeTags]);

  const safeSundayIdx =
    filteredMistakeItems.length > 0 ? Math.min(sundayIdx, filteredMistakeItems.length - 1) : 0;
  const activeSundayItem = filteredMistakeItems[safeSundayIdx] || null;

  const processImportJson = (rawText) => {
    try {
      const parsed = JSON.parse(rawText);
      const list = Array.isArray(parsed) ? parsed : parsed.questions || parsed.items;
      if (!Array.isArray(list) || list.length === 0) {
        setImportStatus({ ok: false, message: 'JSON phải là mảng các câu hỏi Part 5.' });
        return;
      }

      const existingSentences = new Set(
        Object.values(allQuestionsMap).map((x) => String(x.question.sentence || '').toLowerCase().trim())
      );
      const existingIds = new Set(Object.keys(allQuestionsMap));
      const validNew = [];
      let skipped = 0;

      for (const item of list) {
        const sentence = String(item?.sentence || '').trim();
        const options = Array.isArray(item?.options)
          ? item.options.map((o) => String(o || '').trim()).filter(Boolean).slice(0, 4)
          : [];
        const correctIndex = Number(item?.correctIndex);

        if (
          !sentence ||
          options.length < 2 ||
          !Number.isInteger(correctIndex) ||
          correctIndex < 0 ||
          correctIndex >= options.length ||
          existingSentences.has(sentence.toLowerCase())
        ) {
          skipped++;
          continue;
        }
        existingSentences.add(sentence.toLowerCase());

        let id = String(item.id || '').trim();
        if (!id || existingIds.has(id)) {
          id = `custom-g-${Date.now()}-${validNew.length}`;
        }
        existingIds.add(id);

        const weekNum = Number(item.week);
        const exp = item?.explanation && typeof item.explanation === 'object' ? item.explanation : {};
        validNew.push({
          id,
          week: Number.isFinite(weekNum) ? normalizeWeek(weekNum, currentWeek) : currentWeek,
          lessonId: 'custom',
          sentence,
          options,
          correctIndex,
          explanation: {
            translation: String(exp.translation || '').trim(),
            signal: String(exp.signal || '').trim(),
            trapReason: String(exp.trapReason || '').trim(),
            quickTip: String(exp.quickTip || '').trim(),
          },
          isCustom: true,
        });
      }

      if (validNew.length === 0) {
        setImportStatus({
          ok: false,
          message: `Không có câu mới nào được thêm (bỏ qua ${skipped} câu trùng hoặc thiếu sentence/options/correctIndex).`,
        });
        return;
      }

      onImportQuestions?.(validNew);
      setImportStatus({
        ok: true,
        message: `Đã thêm ${validNew.length} câu Part 5 mới!${skipped ? ` (Bỏ qua ${skipped} câu trùng/lỗi).` : ''}`,
      });
      setJsonInput('');
      setSubTab('custom');
    } catch {
      setImportStatus({ ok: false, message: 'JSON sai cú pháp. Hãy kiểm tra lại dấu ngoặc và dấu phẩy.' });
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setJsonInput(text);
    processImportJson(text);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-tab bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
            Ngữ pháp cốt lõi & Luyện Part 5 mức dễ
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            6 chủ điểm nền tảng không thuật ngữ khó • Tự động lưu câu sai vào Sổ lỗi sai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('lessons')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              subTab === 'lessons'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <BookMarked className="h-4 w-4" /> 6 Bài học nền tảng
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reading')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              subTab === 'reading'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Bài đọc Part 6–7 &amp; ĐTVT
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                subTab === 'reading' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {readingPassages.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('custom')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              subTab === 'custom'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="h-4 w-4" /> Đề tự nạp
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                subTab === 'custom' ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {customQuestions.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('mistakes')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              subTab === 'mistakes'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <AlertTriangle className="h-4 w-4" /> Sổ lỗi sai
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                subTab === 'mistakes' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
              }`}
            >
              {mistakeItems.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setImportStatus(null);
              setTemplateCopied(false);
              setShowImport(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" /> Nhập JSON Part 5
          </button>
        </div>
      </div>

      {/* Optional Countdown Speed Timer for Reading */}
      <div
        className={`rounded-2xl border p-3.5 shadow-sm transition ${
          timerPreset
            ? timerFinished
              ? 'sticky top-14 z-10 border-rose-300 bg-rose-50 lg:top-16'
              : 'sticky top-14 z-10 border-blue-200 bg-white/95 backdrop-blur lg:top-16'
            : 'border-slate-200 bg-white'
        }`}
      >
        {!timerPreset ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 sm:text-sm">
              <Timer className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Timer luyện tốc độ Reading (tùy chọn):
            </span>
            <div className="flex flex-wrap gap-2">
              {TIMER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => startTimerPreset(preset)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
                >
                  <Play className="h-3 w-3" aria-hidden="true" />
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-base font-extrabold tabular-nums ${
                  timerFinished || secondsLeft <= 60
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-blue-600 text-white'
                }`}
              >
                <Timer className="h-4 w-4" aria-hidden="true" />
                {formatTimer(secondsLeft)}
              </span>
              <div className="text-xs text-slate-700">
                <div className="font-bold">{timerPreset.label}</div>
                <div>
                  Đã làm <strong>{sessionStats.answered}</strong> • Đúng{' '}
                  <strong className="text-emerald-700">{sessionStats.correct}</strong>
                  {avgSecPerQuestion > 0 ? ` • TB ${avgSecPerQuestion}s/câu` : ''}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!timerFinished && (
                <button
                  type="button"
                  onClick={() => setTimerRunning((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  {timerRunning ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                  {timerRunning ? 'Tạm dừng' : 'Tiếp tục'}
                </button>
              )}
              <button
                type="button"
                onClick={resetTimerPreset}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Đặt lại
              </button>
              <button
                type="button"
                onClick={stopAndClearTimer}
                className="inline-flex min-h-[36px] items-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                Tắt
              </button>
            </div>
            {timerFinished && (
              <p className="w-full text-xs font-semibold text-rose-800">
                Hết giờ! Đừng quên gắn nhãn &quot;Thiếu giờ&quot; cho các câu bạn chưa kịp đọc kỹ để dễ lọc ôn vào Chủ nhật nhé.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Gentle Rescue Hint after 2+ consecutive wrong answers */}
      {wrongStreak >= 2 && lastWrongHint && (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 shadow-sm sm:text-sm">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-amber-900">
              <Lightbulb className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              Hơi bí rồi? (Sai {wrongStreak} câu liên tiếp — đừng nản nhé!)
            </div>
            <p className="text-amber-900/90">{lastWrongHint.tip}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onAskAi?.(lastWrongHint.prompt, lastWrongHint.label)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white hover:bg-indigo-700"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Hỏi Gia sư AI gỡ rối ngay
              </button>
              {timerRunning && (
                <button
                  type="button"
                  onClick={() => setTimerRunning(false)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Tạm dừng Timer
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setWrongStreak(0)}
            aria-label="Đóng gợi ý"
            className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {subTab === 'reading' ? (
        <ReadingPassageSection
          passages={readingPassages}
          answers={readingAnswers}
          currentWeek={currentWeek}
          onAnswerQuestion={handleAnswerReadingWithStats}
          onImportPassages={onImportReading}
          onDeletePassage={onDeleteReading}
          onSaveParaphraseCard={onSaveParaphraseCard}
          onAskAi={onAskAi}
        />
      ) : subTab === 'lessons' ? (
        <>
          {/* 6 Lesson Pills */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {grammarData.map((lesson) => {
              const correctCount = lesson.questions.filter(
                (q) => grammarState.answers[q.id]?.isCorrect
              ).length;
              const isSelected = lesson.id === activeLesson.id;

              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => setActiveLessonId(lesson.id)}
                  className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between text-[11px] font-semibold">
                    <span className={isSelected ? 'text-blue-700' : 'text-slate-400'}>
                      Bài {lesson.order}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                      {correctCount}/{lesson.questions.length}
                    </span>
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs font-bold text-slate-800">
                    {lesson.shortTitle}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Collapsible Theory Card (native <details>, no heading inside <summary>) */}
          <details
            key={activeLesson.id}
            open
            className="theory-details rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 transition hover:bg-slate-50/70">
              <span className="flex min-w-0 items-center gap-2">
                <ChevronDown
                  className="theory-chevron h-4 w-4 shrink-0 text-blue-600 transition-transform duration-200"
                  aria-hidden="true"
                />
                <span className="text-base font-bold text-slate-900 sm:text-lg">
                  {activeLesson.title}
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                Lý thuyết
              </span>
            </summary>

            <div className="border-t border-slate-100 px-5 pt-3 pb-5">
              <p className="text-sm leading-relaxed text-slate-600">{activeLesson.summary}</p>

              {/* Compact Table */}
              {activeLesson.table && (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Bảng tóm tắt ngữ pháp"
                  className="mt-4 overflow-x-auto rounded-xl border border-slate-200"
                >
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-slate-700">
                      <tr>
                        {activeLesson.table.headers.map((h, i) => (
                          <th key={i} className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeLesson.table.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/70">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-3 py-2.5 ${
                                cIdx === 0 ? 'font-semibold text-blue-700' : 'text-slate-700'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Examples */}
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {activeLesson.examples.map((ex, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-sm font-semibold text-slate-900">{ex.en}</div>
                    <div className="mt-0.5 text-xs text-slate-600">{ex.vi}</div>
                    <div className="mt-1 text-xs font-medium text-blue-700">→ {ex.note}</div>
                  </div>
                ))}
              </div>

              {/* Tips */}
              <div className="mt-4 rounded-xl bg-amber-50 p-3.5 text-xs text-amber-900 sm:text-sm">
                <div className="flex items-center gap-1.5 font-bold">
                  <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" /> Mẹo làm nhanh Part 5:
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {activeLesson.tips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          </details>

          {/* Practice Questions */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Thực hành {activeLesson.questions.length} câu Part 5 mức dễ ({activeLesson.shortTitle})
            </h4>
            {activeLesson.questions.map((q, idx) => (
              <QuestionCard
                key={q.id}
                question={q}
                index={idx}
                savedAnswer={grammarState.answers[q.id]}
                mistakeTag={mistakeTags[q.id] || ''}
                isInMistakes={mistakeIdSet.has(q.id)}
                onSelectAnswer={handleSelectAnswerWithStats}
                onTagMistake={onTagMistake}
                onAskAi={onAskAi}
              />
            ))}
          </div>
        </>
      ) : subTab === 'custom' ? (
        /* Đề tự nạp */
        <div className="space-y-4">
          {customQuestions.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <h3 className="text-base font-bold text-slate-900">Chưa có đề Part 5 tự nạp</h3>
              <p className="mt-1 text-sm text-slate-500">
                Bấm nút "Nhập JSON Part 5" ở góc trên để thêm bộ câu hỏi ôn tập riêng hoặc nhận từ bạn học.
              </p>
            </div>
          ) : (
            customQuestions.map((q, idx) => (
              <QuestionCard
                key={q.id}
                question={q}
                index={idx}
                savedAnswer={grammarState.answers[q.id]}
                mistakeTag={mistakeTags[q.id] || ''}
                isInMistakes={mistakeIdSet.has(q.id)}
                onSelectAnswer={handleSelectAnswerWithStats}
                onTagMistake={onTagMistake}
                onAskAi={onAskAi}
                onDeleteQuestion={onDeleteQuestion}
                showLessonBadge={q.week ? `Tuần ${q.week}` : 'Tự nạp'}
              />
            ))
          )}
        </div>
      ) : (
        /* Sổ lỗi sai + Nhãn nguyên nhân + Tổng ôn Chủ nhật */
        <div className="space-y-4">
          {mistakeItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-3 text-base font-bold text-slate-900">Sổ lỗi sai đang trống!</h3>
              <p className="mt-1 text-sm text-slate-500">
                Mọi câu trả lời sai ở các bài học Part 5 sẽ tự động xuất hiện tại đây để bạn gắn nhãn nguyên nhân và tổng ôn vào Chủ nhật.
              </p>
              {onNavigateVocab && (
                <button
                  type="button"
                  onClick={onNavigateVocab}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" /> Chuyển sang ôn Từ vựng SRS
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Filter & Sunday Review Launcher */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                      Phân loại nguyên nhân lỗi sai ({mistakeItems.length} câu)
                    </h3>
                    {topReasonInfo ? (
                      <p className="text-xs text-slate-500">
                        Lỗi hay gặp nhất hiện tại:{' '}
                        <strong className="text-slate-800">
                          {topReasonInfo.label} ({topReasonInfo.count} câu)
                        </strong>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Gắn nhãn từng câu để biết nên ưu tiên bù từ vựng, ngữ pháp hay luyện tốc độ.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-pressed={sundayMode}
                    onClick={() => {
                      const next = !sundayMode;
                      setSundayMode(next);
                      setSundayIdx(0);
                      setSundayDone(false);
                      setSundayClearedCount(0);
                    }}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      sundayMode
                        ? 'bg-amber-500 text-white shadow-sm hover:bg-amber-600'
                        : 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                    {sundayMode ? 'Đang ở Tổng ôn Chủ nhật' : 'Bật Tổng ôn Chủ nhật'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: `Tất cả (${mistakeReasonCounts.all})` },
                    ...MISTAKE_REASONS.map((r) => ({
                      id: r.id,
                      label: `${r.label} (${mistakeReasonCounts[r.id] || 0})`,
                    })),
                    { id: 'untagged', label: `Chưa gắn nhãn (${mistakeReasonCounts.untagged})` },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      aria-pressed={mistakeFilter === chip.id}
                      onClick={() => {
                        setMistakeFilter(chip.id);
                        setSundayIdx(0);
                        setSundayDone(false);
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        mistakeFilter === chip.id
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredMistakeItems.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
                  Không có câu lỗi nào thuộc nhóm đang lọc.
                </div>
              ) : sundayMode ? (
                sundayDone ? (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center shadow-sm">
                    <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
                    <h3 className="mt-2 text-lg font-bold text-emerald-950">
                      Hoàn thành lượt Tổng ôn Chủ nhật!
                    </h3>
                    <p className="mt-1 text-sm text-emerald-900">
                      Bạn đã dọn sạch <strong>{sundayClearedCount}</strong> câu khỏi Sổ lỗi sai trong phiên này.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSundayMode(false);
                          setSundayDone(false);
                        }}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Xem danh sách Sổ lỗi
                      </button>
                      {onNavigateVocab && (
                        <button
                          type="button"
                          onClick={onNavigateVocab}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                        >
                          <BookOpen className="h-4 w-4" aria-hidden="true" /> Ôn tiếp Từ vựng SRS đến hạn
                        </button>
                      )}
                    </div>
                  </div>
                ) : activeSundayItem ? (
                  <div className="space-y-3">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all duration-300"
                        style={{
                          width: `${Math.round(((safeSundayIdx + 1) / filteredMistakeItems.length) * 100)}%`,
                        }}
                      />
                    </div>
                    <QuestionCard
                      key={`sun-${activeSundayItem.question.id}`}
                      question={activeSundayItem.question}
                      index={safeSundayIdx}
                      totalCount={filteredMistakeItems.length}
                      retryMode
                      isInMistakes
                      mistakeTag={mistakeTags[activeSundayItem.question.id] || ''}
                      savedAnswer={grammarState.answers[activeSundayItem.question.id]}
                      onSelectAnswer={handleSelectAnswerWithStats}
                      onTagMistake={onTagMistake}
                      onAskAi={onAskAi}
                      onRemoveMistake={(qId) => {
                        onRemoveMistake(qId);
                        setSundayClearedCount((c) => c + 1);
                        if (filteredMistakeItems.length <= 1) {
                          setSundayDone(true);
                        } else if (safeSundayIdx >= filteredMistakeItems.length - 1) {
                          setSundayIdx(0);
                        }
                      }}
                      showLessonBadge={activeSundayItem.lessonShort}
                    />
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setSundayIdx((i) => (i - 1 + filteredMistakeItems.length) % filteredMistakeItems.length)
                        }
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Câu trước
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (safeSundayIdx + 1 >= filteredMistakeItems.length) {
                            setSundayDone(true);
                          } else {
                            setSundayIdx((i) => i + 1);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600"
                      >
                        {safeSundayIdx + 1 >= filteredMistakeItems.length ? 'Hoàn thành lượt ôn' : 'Câu tiếp theo'}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : null
              ) : (
                filteredMistakeItems.map(({ question, lessonShort }, idx) => (
                  <QuestionCard
                    key={question.id}
                    question={question}
                    index={idx}
                    retryMode
                    isInMistakes
                    mistakeTag={mistakeTags[question.id] || ''}
                    savedAnswer={grammarState.answers[question.id]}
                    onSelectAnswer={handleSelectAnswerWithStats}
                    onTagMistake={onTagMistake}
                    onAskAi={onAskAi}
                    onRemoveMistake={onRemoveMistake}
                    showLessonBadge={lessonShort}
                  />
                ))
              )}
            </>
          )}
        </div>
      )}

      {/* Import Part 5 JSON Modal */}
      <ModalDialog
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Nhập thêm câu hỏi Part 5 (JSON)"
      >
        <p className="text-xs text-slate-500">
          Chọn file <code>.json</code> hoặc dán mảng câu hỏi Part 5 bên dưới. Hệ thống tự bỏ qua câu bị trùng.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">
            <Upload className="h-4 w-4" /> Chọn file JSON từ máy
            <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={async () => {
              const ok = await copyTextToClipboard(GRAMMAR_JSON_TEMPLATE);
              if (ok) {
                setTemplateCopied(true);
                setTimeout(() => setTemplateCopied(false), 2000);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {templateCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {templateCopied ? 'Đã copy mẫu!' : 'Copy mẫu JSON'}
          </button>
        </div>

        <textarea
          rows={6}
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          placeholder={GRAMMAR_JSON_TEMPLATE}
          className="mt-3 w-full rounded-xl border border-slate-200 p-3 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
        />

        {importStatus && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-xs font-medium ${
              importStatus.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
            }`}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{importStatus.message}</span>
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowImport(false)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => processImportJson(jsonInput)}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Nhập câu hỏi
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
