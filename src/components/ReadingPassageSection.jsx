import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  XCircle,
  Sparkles,
  Upload,
  Copy,
  Check,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Trash2,
  ArrowLeftRight,
  Plus,
} from 'lucide-react';
import ModalDialog from './ModalDialog';
import { copyTextToClipboard, normalizeReadingPassage } from '../utils/storage';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const CATEGORY_FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'part6', label: 'Part 6 (Điền đoạn)' },
  { id: 'part7', label: 'Part 7 (Đọc hiểu)' },
  { id: 'datasheet', label: 'Datasheet & Email ĐTVT' },
];

const READING_JSON_TEMPLATE = JSON.stringify(
  [
    {
      week: 28,
      category: 'part7',
      tag: 'toeic',
      docType: 'Email nội bộ',
      title: 'Thay đổi lịch bảo trì',
      passage: 'Please note that the network upgrade has been postponed until Friday at 7 p.m.',
      translation: 'Lưu ý rằng việc nâng cấp mạng đã được dời sang thứ Sáu lúc 19h.',
      paraphrases: [
        { inText: 'postponed', inQuestion: 'pushed back / delayed', meaningVi: 'hoãn lại' },
      ],
      questions: [
        {
          question: 'When will the network upgrade take place?',
          options: ['Monday morning', 'Friday evening', 'Saturday noon', 'Next month'],
          correctIndex: 1,
          explanation: '7 p.m. on Friday tương ứng Friday evening.',
        },
      ],
    },
  ],
  null,
  2
);

export default function ReadingPassageSection({
  passages = [],
  answers = {},
  currentWeek = 1,
  onAnswerQuestion,
  onImportPassages,
  onDeletePassage,
  onSaveParaphraseCard,
  onAskAi,
}) {
  const [catFilter, setCatFilter] = useState('all');
  const [activeIdx, setActiveIdx] = useState(0);
  const [showTranslation, setShowTranslation] = useState(false);
  const [savedPairKeys, setSavedPairKeys] = useState({});
  const [showImport, setShowImport] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [importStatus, setImportStatus] = useState(null);
  const [templateCopied, setTemplateCopied] = useState(false);

  const filteredPassages = useMemo(() => {
    if (catFilter === 'all') return passages;
    return passages.filter((p) => p.category === catFilter);
  }, [passages, catFilter]);

  const safeIdx = filteredPassages.length > 0 ? Math.min(activeIdx, filteredPassages.length - 1) : 0;
  const activePassage = filteredPassages[safeIdx] || null;

  const handleSwitchPassage = (nextIdx) => {
    setActiveIdx(nextIdx);
    setShowTranslation(false);
  };

  const handleSavePair = (pair, passage) => {
    const key = `${passage.id}:${pair.inText}`;
    if (savedPairKeys[key]) return;
    onSaveParaphraseCard?.({
      word: pair.inText,
      meaning: pair.meaningVi || pair.inQuestion,
      paraphrase: pair.inQuestion,
      example: `${pair.inText} ↔ ${pair.inQuestion}`,
      exampleVi: pair.meaningVi || '',
      week: passage.week || currentWeek,
      stage: passage.stage || (passage.category === 'datasheet' ? 'stage-5' : 'stage-3'),
      tag: passage.category === 'datasheet' ? 'et-telecom' : 'toeic',
    });
    setSavedPairKeys((prev) => ({ ...prev, [key]: true }));
  };

  const processImportJson = (rawText) => {
    try {
      const parsed = JSON.parse(rawText);
      const list = Array.isArray(parsed) ? parsed : parsed.passages || parsed.items;
      if (!Array.isArray(list) || list.length === 0) {
        setImportStatus({ ok: false, message: 'JSON phải là mảng các bài đọc hợp lệ.' });
        return;
      }

      const existingTitles = new Set(passages.map((p) => String(p.title || '').toLowerCase().trim()));
      const existingIds = new Set(passages.map((p) => p.id));
      const validNew = [];
      let skipped = 0;

      list.forEach((item, idx) => {
        const norm = normalizeReadingPassage(item, `custom-r-${Date.now()}-${idx}`, currentWeek);
        if (!norm || existingTitles.has(norm.title.toLowerCase())) {
          skipped++;
          return;
        }
        existingTitles.add(norm.title.toLowerCase());
        let id = norm.id;
        if (!id || existingIds.has(id)) {
          id = `custom-r-${Date.now()}-${idx}`;
        }
        existingIds.add(id);
        validNew.push({ ...norm, id });
      });

      if (validNew.length === 0) {
        setImportStatus({
          ok: false,
          message: `Không có bài đọc mới nào được thêm (bỏ qua ${skipped} bài trùng hoặc thiếu title/passage/questions).`,
        });
        return;
      }

      onImportPassages?.(validNew);
      setImportStatus({
        ok: true,
        message: `Đã thêm ${validNew.length} bài đọc mới!${skipped ? ` (Bỏ qua ${skipped} bài trùng/lỗi).` : ''}`,
      });
      setJsonInput('');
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

  const handleAskPassageAi = (q = null) => {
    if (!activePassage) return;
    if (q) {
      const saved = answers[q.id];
      const chosenText =
        saved?.selectedIndex !== undefined && q.options[saved.selectedIndex]
          ? `${OPTION_LETTERS[saved.selectedIndex]}. ${q.options[saved.selectedIndex]}`
          : 'Chưa chọn';
      const prompt = `Hãy giải thích câu hỏi đọc hiểu (${activePassage.docType} — "${activePassage.title}"):
- Nội dung văn bản:
"${activePassage.passage}"
- Câu hỏi: "${q.question}"
- Các đáp án: ${q.options.map((o, i) => `${OPTION_LETTERS[i]}. ${o}`).join(' | ')}
- Tôi đã chọn: ${chosenText}
- Đáp án đúng: ${OPTION_LETTERS[q.correctIndex]}. ${q.options[q.correctIndex]}`;
      onAskAi?.(prompt, `${activePassage.docType}: ${activePassage.title}`);
      return;
    }

    const prompt = `Hãy tóm tắt ý chính, chỉ ra 3 cặp từ Paraphrase/thuật ngữ quan trọng nhất và dịch các điểm khó trong tài liệu sau (${activePassage.docType} — "${activePassage.title}"):\n\n${activePassage.passage}`;
    onAskAi?.(prompt, `${activePassage.docType}: ${activePassage.title}`);
  };

  return (
    <div className="space-y-4">
      {/* Category Filters + Import */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {CATEGORY_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={catFilter === f.id}
              onClick={() => {
                setCatFilter(f.id);
                handleSwitchPassage(0);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                catFilter === f.id
                  ? f.id === 'datasheet'
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setImportStatus(null);
            setShowImport(true);
          }}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" /> Nhập JSON Bài đọc
        </button>
      </div>

      {!activePassage ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          Chưa có bài đọc trong mục này. Bấm &quot;Nhập JSON Bài đọc&quot; để thêm dần hoặc tạo thêm bằng AI.
        </div>
      ) : (
        <>
          {/* Passage Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      activePassage.category === 'datasheet'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    {activePassage.docType}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    Tuần {activePassage.week}
                  </span>
                </div>
                <h3 className="mt-2 text-base font-bold text-slate-900 sm:text-lg">
                  {activePassage.title}
                </h3>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <span>
                  Bài {safeIdx + 1}/{filteredPassages.length}
                </span>
                {activePassage.isCustom && onDeletePassage && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Xóa bài đọc tự nạp "${activePassage.title}"?`)) {
                        onDeletePassage(activePassage.id);
                        handleSwitchPassage(Math.max(0, safeIdx - 1));
                      }
                    }}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                    aria-label="Xóa bài đọc tự nạp"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleSwitchPassage((safeIdx - 1 + filteredPassages.length) % filteredPassages.length)
                  }
                  className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                  aria-label="Bài đọc trước"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchPassage((safeIdx + 1) % filteredPassages.length)}
                  className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                  aria-label="Bài đọc tiếp"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Passage Body */}
            <div
              className={`mt-4 whitespace-pre-line rounded-xl border p-4 text-sm leading-relaxed text-slate-800 ${
                activePassage.category === 'datasheet'
                  ? 'border-amber-200 bg-amber-50/40 font-mono text-xs sm:text-sm'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              {activePassage.passage}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {activePassage.translation && (
                <button
                  type="button"
                  onClick={() => setShowTranslation((v) => !v)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {showTranslation ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  {showTranslation ? 'Ẩn bản dịch' : 'Hiện bản dịch'}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleAskPassageAi(null)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {activePassage.category === 'datasheet'
                  ? 'Nhờ AI giải thích Datasheet'
                  : 'Nhờ AI tách Paraphrase bài này'}
              </button>
            </div>

            {showTranslation && activePassage.translation && (
              <div className="mt-3 whitespace-pre-line rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                <strong className="text-blue-900">Bản dịch:</strong> {activePassage.translation}
              </div>
            )}

            {/* Paraphrase / Technical Terms Memory Table */}
            {Array.isArray(activePassage.paraphrases) && activePassage.paraphrases.length > 0 && (
              <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 sm:text-sm">
                  <ArrowLeftRight className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  Bảng ghi nhớ cặp từ {activePassage.category === 'datasheet' ? 'Thuật ngữ kỹ thuật' : 'Paraphrase'}
                </div>
                <div className="mt-2.5 overflow-x-auto">
                  <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-indigo-200 text-indigo-900">
                        <th className="py-1.5 pr-3 font-semibold">Trong bài</th>
                        <th className="py-1.5 pr-3 font-semibold">Trong câu hỏi / Đồng nghĩa</th>
                        <th className="py-1.5 pr-3 font-semibold">Nghĩa tiếng Việt</th>
                        <th className="py-1.5 text-right font-semibold">Lưu ôn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-indigo-100">
                      {activePassage.paraphrases.map((pair, idx) => {
                        const key = `${activePassage.id}:${pair.inText}`;
                        const saved = Boolean(savedPairKeys[key]);
                        return (
                          <tr key={idx}>
                            <td className="py-2 pr-3 font-semibold text-slate-900">{pair.inText}</td>
                            <td className="py-2 pr-3 text-indigo-800">{pair.inQuestion}</td>
                            <td className="py-2 pr-3 text-slate-600">{pair.meaningVi}</td>
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                disabled={saved}
                                onClick={() => handleSavePair(pair, activePassage)}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-700"
                              >
                                {saved ? (
                                  <>
                                    <Check className="h-3 w-3" aria-hidden="true" /> Đã lưu
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" aria-hidden="true" /> Lưu SRS
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Comprehension Questions */}
          <div className="space-y-3">
            {activePassage.questions.map((q, qIdx) => {
              const saved = answers[q.id];
              const isAnswered = saved?.selectedIndex !== undefined;
              const isCorrect = isAnswered && Number(saved.selectedIndex) === Number(q.correctIndex);

              return (
                <div key={q.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-indigo-600">
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      Câu {qIdx + 1}/{activePassage.questions.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAskPassageAi(q)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Hỏi Gia sư AI
                    </button>
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-900 sm:text-base">{q.question}</p>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt, oIdx) => {
                      const isPicked = saved?.selectedIndex === oIdx;
                      const isRight = oIdx === q.correctIndex;
                      let cls = 'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100';
                      if (isAnswered) {
                        if (isRight) cls = 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-900';
                        else if (isPicked && !isRight) cls = 'border-rose-400 bg-rose-50 text-rose-900';
                        else cls = 'border-slate-200 bg-white text-slate-400';
                      }
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => onAnswerQuestion?.(q, oIdx)}
                          className={`flex min-h-[46px] items-center justify-between rounded-xl border px-3.5 py-2 text-left text-xs transition sm:text-sm ${cls}`}
                        >
                          <span>
                            <strong className="mr-1.5">{OPTION_LETTERS[oIdx]}.</strong>
                            {opt}
                          </span>
                          {isAnswered && isRight && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />}
                          {isAnswered && isPicked && !isRight && <XCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>

                  {isAnswered && q.explanation && (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 sm:text-sm">
                      <strong className={isCorrect ? 'text-emerald-700' : 'text-rose-700'}>
                        {isCorrect ? 'Chính xác! ' : 'Chưa đúng. '}
                      </strong>
                      {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Import Reading JSON Modal */}
      <ModalDialog
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Nhập thêm Bài đọc ngắn Part 6/7 hoặc Datasheet ĐTVT (JSON)"
        maxWidthClass="max-w-xl"
      >
        <p className="text-xs text-slate-500">
          Chọn file <code>.json</code> hoặc dán mảng bài đọc (có <code>title</code>, <code>passage</code>, <code>questions</code>, tùy chọn <code>paraphrases</code>). Dùng <code>category: &quot;datasheet&quot;</code> cho tài liệu kỹ thuật ĐTVT.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">
            <Upload className="h-4 w-4" aria-hidden="true" /> Chọn file JSON từ máy
            <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={async () => {
              const ok = await copyTextToClipboard(READING_JSON_TEMPLATE);
              if (ok) {
                setTemplateCopied(true);
                setTimeout(() => setTemplateCopied(false), 2000);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {templateCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {templateCopied ? 'Đã copy mẫu!' : 'Copy mẫu JSON'}
          </button>
        </div>

        <textarea
          rows={6}
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          placeholder={READING_JSON_TEMPLATE}
          className="mt-3 w-full rounded-xl border border-slate-200 p-3 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
        />

        {importStatus && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-xs font-medium ${
              importStatus.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
            }`}
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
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
            Nhập bài đọc
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
