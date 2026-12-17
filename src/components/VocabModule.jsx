import React, { useEffect, useMemo, useState } from 'react';
import {
  Volume2,
  RotateCw,
  Sparkles,
  Upload,
  List,
  Layers,
  ChevronLeft,
  ChevronRight,
  Check,
  AlertCircle,
  Trash2,
  Copy,
} from 'lucide-react';
import ModalDialog from './ModalDialog';
import { getNextLabel, isCardDue, rateCard } from '../utils/srs';
import { speakText, stopSpeech } from '../utils/speech';
import { copyTextToClipboard } from '../utils/storage';

const FILTER_LABELS = [
  { id: 'due', label: 'Cần ôn hôm nay' },
  { id: 'all', label: 'Tất cả từ' },
  { id: 'mastered', label: 'Đã thuộc' },
];

const VOCAB_JSON_TEMPLATE = JSON.stringify(
  [
    {
      week: 2,
      word: 'agenda',
      ipa: '/əˈdʒen.də/',
      pos: 'n',
      meaning: 'chương trình họp',
      example: 'Let us check the meeting agenda.',
      exampleVi: 'Hãy xem chương trình cuộc họp.',
    },
  ],
  null,
  2
);

function isCustomVocabItem(item) {
  const id = String(item?.id || '');
  return Boolean(
    item?.isCustom || id.startsWith('custom-') || id.startsWith('ai-fc-') || id.startsWith('pack-')
  );
}

export default function VocabModule({
  allVocab,
  srsMap,
  speed,
  currentWeek = 1,
  onChangeSpeed,
  onRateCard,
  onImportWords,
  onDeleteWord,
  onAskAi,
}) {
  const [filter, setFilter] = useState('due');
  const [weekFilter, setWeekFilter] = useState('all');
  const [viewMode, setViewMode] = useState('card'); // 'card' | 'list'
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [importStatus, setImportStatus] = useState(null);
  const [templateCopied, setTemplateCopied] = useState(false);
  const [speechError, setSpeechError] = useState('');

  useEffect(() => () => stopSpeech(), []);

  useEffect(() => {
    if (!templateCopied) return undefined;
    const t = setTimeout(() => setTemplateCopied(false), 2000);
    return () => clearTimeout(t);
  }, [templateCopied]);

  const availableWeeks = useMemo(
    () =>
      Array.from(new Set(allVocab.map((w) => Number(w.week) || 1))).sort((a, b) => a - b),
    [allVocab]
  );

  const stats = useMemo(() => {
    let due = 0;
    let mastered = 0;
    for (const w of allVocab) {
      const rec = srsMap[w.id];
      if (rec?.status === 'mastered') mastered++;
      if (isCardDue(rec)) due++;
    }
    return { total: allVocab.length, due, mastered };
  }, [allVocab, srsMap]);

  const filteredWords = useMemo(() => {
    const byWeek =
      weekFilter === 'all'
        ? allVocab
        : allVocab.filter((w) => (Number(w.week) || 1) === Number(weekFilter));
    if (filter === 'due') return byWeek.filter((w) => isCardDue(srsMap[w.id]));
    if (filter === 'mastered') return byWeek.filter((w) => srsMap[w.id]?.status === 'mastered');
    return byWeek;
  }, [allVocab, srsMap, filter, weekFilter]);

  const safeIndex = filteredWords.length > 0 ? Math.min(currentIndex, filteredWords.length - 1) : 0;
  const activeWord = filteredWords[safeIndex] || null;

  const handleSpeak = (text, e, audioUrl = '') => {
    if (e) e.stopPropagation();
    setSpeechError('');
    speakText(text, {
      rate: speed,
      audioUrl,
      onError: (msg) => setSpeechError(msg),
    });
  };

  const handleRate = (rating) => {
    if (!activeWord) return;
    stopSpeech();
    const prev = srsMap[activeWord.id];
    const nextRec = rateCard(prev, rating);
    onRateCard(activeWord.id, nextRec);
    setFlipped(false);
    const leavesCurrentFilter =
      (filter === 'due' && rating !== 'forgot') ||
      (filter === 'mastered' && rating !== 'good');
    if (leavesCurrentFilter) {
      setCurrentIndex((idx) => (idx >= filteredWords.length - 1 ? 0 : idx));
    } else {
      setCurrentIndex((idx) => (idx + 1 >= filteredWords.length ? 0 : idx + 1));
    }
  };

  const handleDeleteCustom = (item, e) => {
    if (e) e.stopPropagation();
    if (!onDeleteWord || !isCustomVocabItem(item)) return;
    if (window.confirm(`Xóa từ "${item.word}" khỏi danh sách tự thêm?`)) {
      stopSpeech();
      setFlipped(false);
      onDeleteWord(item.id);
    }
  };

  const handleCardClick = (e) => {
    if (e.target.closest('button')) return;
    const selected = window.getSelection?.()?.toString().trim();
    if (selected) return;
    setFlipped((f) => !f);
  };

  const handleAskVocabAi = (item, e) => {
    if (e) e.stopPropagation();
    const prompt = `Hãy giải thích thật dễ hiểu cho người mất gốc từ vựng TOEIC sau:
- Từ: "${item.word}" (${item.pos}) ${item.ipa}
- Nghĩa tiếng Việt: ${item.meaning}
- Câu ví dụ: "${item.example}" (${item.exampleVi})
Hãy cho tôi: (1) Cách đọc mẹo bằng tiếng Việt gần gũi, (2) 1 mẹo nhớ nhanh từ này, (3) 1 cụm từ hay đi kèm trong văn phòng/TOEIC.`;
    onAskAi(prompt, `Từ vựng: ${item.word}`);
  };

  const processImportJson = (rawText) => {
    try {
      const parsed = JSON.parse(rawText);
      const list = Array.isArray(parsed) ? parsed : parsed.words || parsed.items;
      if (!Array.isArray(list) || list.length === 0) {
        setImportStatus({ ok: false, message: 'JSON phải là một mảng danh sách từ vựng hợp lệ.' });
        return;
      }

      const existingSet = new Set(allVocab.map((w) => w.word.toLowerCase().trim()));
      const existingIds = new Set(allVocab.map((w) => w.id));
      const validNew = [];
      let skipped = 0;

      for (const item of list) {
        const word = String(item?.word || '').trim();
        const meaning = String(item?.meaning || '').trim();
        if (!word || !meaning) {
          skipped++;
          continue;
        }
        if (existingSet.has(word.toLowerCase())) {
          skipped++;
          continue;
        }
        existingSet.add(word.toLowerCase());
        let id = String(item.id || '').trim();
        if (!id || existingIds.has(id)) {
          id = `custom-${Date.now()}-${validNew.length}`;
        }
        existingIds.add(id);
        const weekNum = Number(item.week);
        validNew.push({
          id,
          week: Number.isFinite(weekNum) ? Math.min(12, Math.max(1, Math.trunc(weekNum))) : currentWeek,
          word,
          ipa: String(item.ipa || '').trim() || '/.../',
          pos: String(item.pos || 'n').trim(),
          meaning,
          example: String(item.example || `We use "${word}" at the office.`).trim(),
          exampleVi: String(item.exampleVi || '').trim(),
          isCustom: true,
        });
      }

      if (validNew.length === 0) {
        setImportStatus({
          ok: false,
          message: `Không có từ mới nào được thêm (bỏ qua ${skipped} từ trùng hoặc thiếu trường word/meaning).`,
        });
        return;
      }

      onImportWords(validNew);
      setImportStatus({
        ok: true,
        message: `Đã thêm thành công ${validNew.length} từ mới!${skipped ? ` (Bỏ qua ${skipped} từ trùng/lỗi).` : ''}`,
      });
      setJsonInput('');
    } catch {
      setImportStatus({ ok: false, message: 'Lỗi cú pháp JSON. Hãy kiểm tra lại dấu ngoặc và dấu phẩy.' });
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
      {/* Header & Stats */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">Từ vựng nền tảng (Flashcard SRS)</h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Tổng {stats.total} từ • <span className="font-semibold text-blue-600">{stats.due} cần ôn hôm nay</span> •{' '}
            <span className="font-semibold text-emerald-600">{stats.mastered} đã thuộc</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Speed Toggle */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[0.8, 1.0].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  speed === spd ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {spd.toFixed(1)}x
              </button>
            ))}
          </div>

          {/* View Mode */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                viewMode === 'card' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> Thẻ
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                viewMode === 'list' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              <List className="h-3.5 w-3.5" /> Danh sách
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setImportStatus(null);
              setShowImport(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" /> Nhập JSON từ vựng
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {FILTER_LABELS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                stopSpeech();
                setFilter(tab.id);
                setCurrentIndex(0);
                setFlipped(false);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                filter === tab.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {availableWeeks.length > 1 && (
          <select
            value={weekFilter}
            onChange={(e) => {
              stopSpeech();
              setWeekFilter(e.target.value);
              setCurrentIndex(0);
              setFlipped(false);
            }}
            aria-label="Lọc từ vựng theo tuần"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none sm:text-sm"
          >
            <option value="all">Tất cả tuần</option>
            {availableWeeks.map((wk) => (
              <option key={wk} value={String(wk)}>
                Tuần {wk}{wk === currentWeek ? ' (đang học)' : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {speechError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
          {speechError}
        </div>
      )}

      {/* Main Card or List */}
      {filteredWords.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <Check className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900">
            {filter === 'due' ? 'Bạn đã ôn hết thẻ cần học hôm nay!' : 'Chưa có từ nào trong mục này.'}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Bạn có thể chuyển sang tab "Tất cả từ" để xem lại hoặc nhập thêm bộ từ mới.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Xem tất cả từ
          </button>
        </div>
      ) : viewMode === 'card' && activeWord ? (
        <div className="mx-auto max-w-xl space-y-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>
              Thẻ {safeIndex + 1} / {filteredWords.length} (Tuần {activeWord.week})
            </span>
            <div className="flex items-center gap-1">
              {isCustomVocabItem(activeWord) && (
                <button
                  type="button"
                  onClick={(e) => handleDeleteCustom(activeWord, e)}
                  className="mr-1 rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                  aria-label="Xóa từ tự thêm"
                  title="Xóa từ tự thêm"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  setFlipped(false);
                  setCurrentIndex((i) => (i - 1 + filteredWords.length) % filteredWords.length);
                }}
                className="rounded-lg border border-slate-200 bg-white p-1.5 hover:bg-slate-50"
                aria-label="Thẻ trước"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  setFlipped(false);
                  setCurrentIndex((i) => (i + 1) % filteredWords.length);
                }}
                className="rounded-lg border border-slate-200 bg-white p-1.5 hover:bg-slate-50"
                aria-label="Thẻ tiếp"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Flip Flashcard */}
          <div
            onClick={handleCardClick}
            className="perspective-1000 cursor-pointer select-text"
          >
            <div
              className={`relative grid w-full transition-transform duration-500 preserve-3d ${
                flipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front */}
              <div
                inert={flipped || undefined}
                className="backface-hidden col-start-1 row-start-1 flex min-h-[290px] flex-col items-center justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                    {activeWord.pos}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => handleSpeak(activeWord.word, e, activeWord.audioUrl)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <Volume2 className="h-4 w-4" /> Nghe ({speed.toFixed(1)}x)
                  </button>
                </div>

                <div className="my-4 text-center">
                  <div className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                    {activeWord.word}
                  </div>
                  <div className="mt-2 text-base font-medium text-slate-500">{activeWord.ipa}</div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFlipped(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                >
                  <RotateCw className="h-3.5 w-3.5" /> Chạm vào thẻ để xem nghĩa tiếng Việt
                </button>
              </div>

              {/* Back */}
              <div
                inert={!flipped || undefined}
                className="backface-hidden rotate-y-180 col-start-1 row-start-1 flex min-h-[290px] flex-col justify-between gap-4 rounded-2xl border border-blue-200 bg-gradient-to-br from-white to-blue-50/40 p-6 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-bold text-slate-900">{activeWord.word}</span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        {activeWord.pos}
                      </span>
                    </div>
                    <div className="mt-1 text-2xl font-bold text-blue-700">{activeWord.meaning}</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleSpeak(activeWord.word, e, activeWord.audioUrl)}
                    className="rounded-xl bg-white p-2 text-blue-600 shadow-sm hover:bg-blue-50"
                    title="Nghe từ"
                    aria-label="Nghe phát âm từ"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-800">{activeWord.example}</p>
                    <button
                      type="button"
                      onClick={(e) => handleSpeak(activeWord.example, e, activeWord.exampleAudioUrl)}
                      className="shrink-0 rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200"
                      title="Nghe câu ví dụ"
                      aria-label="Nghe câu ví dụ"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                  {activeWord.exampleVi && (
                    <p className="mt-1.5 text-xs text-slate-500">{activeWord.exampleVi}</p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFlipped(false);
                    }}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-white/70 hover:text-slate-700"
                  >
                    Lật mặt trước
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleAskVocabAi(activeWord, e)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Giải thích dễ hiểu với AI
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3 SRS Rating Buttons */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => handleRate('forgot')}
              className="flex flex-col items-center rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-rose-700 transition hover:bg-rose-100"
            >
              <span className="text-sm font-bold">Quên</span>
              <span className="mt-0.5 text-[11px] text-rose-600">
                {getNextLabel(srsMap[activeWord.id], 'forgot')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleRate('hard')}
              className="flex flex-col items-center rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-amber-800 transition hover:bg-amber-100"
            >
              <span className="text-sm font-bold">Khó</span>
              <span className="mt-0.5 text-[11px] text-amber-700">
                {getNextLabel(srsMap[activeWord.id], 'hard')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleRate('good')}
              className="flex flex-col items-center rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-emerald-700 transition hover:bg-emerald-100"
            >
              <span className="text-sm font-bold">Nhớ</span>
              <span className="mt-0.5 text-[11px] text-emerald-600">
                {getNextLabel(srsMap[activeWord.id], 'good')}
              </span>
            </button>
          </div>
        </div>
      ) : (
        /* List Mode */
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredWords.map((item) => {
            const rec = srsMap[item.id];
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-slate-900">{item.word}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                          {item.pos}
                        </span>
                        {rec?.status === 'mastered' && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            Đã thuộc
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">{item.ipa}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      {isCustomVocabItem(item) && (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteCustom(item, e)}
                          className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Xóa từ ${item.word}`}
                          title="Xóa từ tự thêm"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleSpeak(item.word, e, item.audioUrl)}
                        className="rounded-lg bg-blue-50 p-2 text-blue-600 hover:bg-blue-100"
                        aria-label={`Nghe phát âm ${item.word}`}
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-blue-700">{item.meaning}</p>
                  <p className="mt-2 text-xs text-slate-700">{item.example}</p>
                  {item.exampleVi && <p className="mt-0.5 text-xs text-slate-500">{item.exampleVi}</p>}
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => handleAskVocabAi(item, e)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Giải thích dễ hiểu với AI
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Import JSON Modal */}
      <ModalDialog
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Nhập thêm từ vựng bằng JSON"
      >
        <p className="text-xs text-slate-500">
          Chọn file <code>.json</code> hoặc dán trực tiếp mảng JSON theo đúng cấu trúc của{' '}
          <code>src/data/vocab.json</code>. Hệ thống tự bỏ qua từ bị trùng.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">
            <Upload className="h-4 w-4" /> Chọn file JSON từ máy
            <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={async () => {
              const ok = await copyTextToClipboard(VOCAB_JSON_TEMPLATE);
              if (ok) setTemplateCopied(true);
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
          placeholder='[{"word": "agenda", "ipa": "/əˈdʒen.də/", "pos": "n", "meaning": "chương trình họp", "example": "Let us check the agenda.", "exampleVi": "Hãy xem chương trình họp.", "week": 2}]'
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
            Nhập từ vựng
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
