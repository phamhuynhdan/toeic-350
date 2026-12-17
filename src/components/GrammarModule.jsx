import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Sparkles,
  Lightbulb,
  Trash2,
} from 'lucide-react';
import grammarData from '../data/grammar.json';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function QuestionCard({
  question,
  index,
  savedAnswer,
  onSelectAnswer,
  onAskAi,
  onRemoveMistake,
  showLessonBadge,
}) {
  const [localChoice, setLocalChoice] = useState(
    savedAnswer ? savedAnswer.selectedIndex : null
  );
  const selectedIndex = savedAnswer ? savedAnswer.selectedIndex : localChoice;
  const isAnswered = selectedIndex !== null && selectedIndex !== undefined;
  const isCorrect = isAnswered && selectedIndex === question.correctIndex;

  const handleChoose = (optIdx) => {
    setLocalChoice(optIdx);
    onSelectAnswer(question, optIdx);
  };

  const handleAsk = () => {
    const chosenText =
      isAnswered && question.options[selectedIndex]
        ? `${OPTION_LETTERS[selectedIndex]}. ${question.options[selectedIndex]}`
        : 'Chưa chọn';
    const correctText = `${OPTION_LETTERS[question.correctIndex]}. ${question.options[question.correctIndex]}`;
    const prompt = `Hãy giải thích câu trắc nghiệm TOEIC Part 5 này cho người mất gốc:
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
          Câu {index + 1} {showLessonBadge ? `• ${showLessonBadge}` : ''}
        </span>
        <div className="flex items-center gap-2">
          {onRemoveMistake && isCorrect && (
            <button
              type="button"
              onClick={() => onRemoveMistake(question.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <Trash2 className="h-3.5 w-3.5" /> Đã hiểu — Xóa khỏi sổ lỗi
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
              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${btnStyle}`}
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

      {isAnswered && question.explanation && (
        <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
          <div className="font-semibold text-slate-900">
            {isCorrect ? 'Chính xác!' : 'Chưa đúng — câu này đã được lưu vào Sổ lỗi sai để ôn lại.'}
          </div>
          <p>
            <strong className="text-slate-900">1. Dịch nghĩa:</strong> {question.explanation.translation}
          </p>
          <p>
            <strong className="text-blue-700">2. Dấu hiệu nhận biết:</strong> {question.explanation.signal}
          </p>
          <p>
            <strong className="text-rose-700">3. Lý do bẫy sai:</strong> {question.explanation.trapReason}
          </p>
          <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-900">
            <strong>4. Mẹo nhớ 1 dòng:</strong> {question.explanation.quickTip}
          </p>
        </div>
      )}
    </div>
  );
}

export default function GrammarModule({
  grammarState,
  onAnswerQuestion,
  onRemoveMistake,
  onAskAi,
}) {
  const [subTab, setSubTab] = useState('lessons'); // 'lessons' | 'mistakes'
  const [activeLessonId, setActiveLessonId] = useState(grammarData[0].id);

  const activeLesson =
    grammarData.find((l) => l.id === activeLessonId) || grammarData[0];

  const allQuestionsMap = useMemo(() => {
    const map = {};
    for (const lesson of grammarData) {
      for (const q of lesson.questions) {
        map[q.id] = { question: q, lessonShort: lesson.shortTitle };
      }
    }
    return map;
  }, []);

  const mistakeItems = useMemo(() => {
    return (grammarState.mistakeIds || [])
      .map((id) => allQuestionsMap[id])
      .filter(Boolean);
  }, [grammarState.mistakeIds, allQuestionsMap]);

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

        <div className="flex gap-2">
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
        </div>
      </div>

      {subTab === 'lessons' ? (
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

          {/* Theory Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">
              {activeLesson.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{activeLesson.summary}</p>

            {/* Compact Table */}
            {activeLesson.table && (
              <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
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
                <Lightbulb className="h-4 w-4 text-amber-600" /> Mẹo làm nhanh Part 5:
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {activeLesson.tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 5 Part 5 Practice Questions */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Thực hành 5 câu Part 5 mức dễ ({activeLesson.shortTitle})
            </h4>
            {activeLesson.questions.map((q, idx) => (
              <QuestionCard
                key={q.id}
                question={q}
                index={idx}
                savedAnswer={grammarState.answers[q.id]}
                onSelectAnswer={onAnswerQuestion}
                onAskAi={onAskAi}
              />
            ))}
          </div>
        </>
      ) : (
        /* Sổ lỗi sai */
        <div className="space-y-4">
          {mistakeItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-bold text-slate-900">Sổ lỗi sai đang trống!</h3>
              <p className="mt-1 text-sm text-slate-500">
                Mọi câu trả lời sai ở 6 bài học Part 5 sẽ tự động xuất hiện tại đây để bạn luyện lại.
              </p>
            </div>
          ) : (
            mistakeItems.map(({ question, lessonShort }, idx) => (
              <QuestionCard
                key={question.id}
                question={question}
                index={idx}
                savedAnswer={grammarState.answers[question.id]}
                onSelectAnswer={onAnswerQuestion}
                onAskAi={onAskAi}
                onRemoveMistake={onRemoveMistake}
                showLessonBadge={lessonShort}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
