import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  Repeat,
  CheckCircle2,
  Eye,
  EyeOff,
  Sparkles,
  Upload,
  Volume2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Trash2,
  Copy,
  Check,
} from 'lucide-react';
import ModalDialog from './ModalDialog';
import { compareDictation } from '../utils/dictation';
import {
  speakText,
  stopSpeech,
} from '../utils/speech';
import { copyTextToClipboard } from '../utils/storage';

const LISTENING_JSON_TEMPLATE = JSON.stringify(
  [
    {
      week: 2,
      part: 1,
      title: 'Part 1 - Văn phòng #1',
      transcript: 'He is reading a book at the desk.',
      translation: 'Anh ấy đang đọc sách tại bàn làm việc.',
      keywords: ['reading', 'book', 'desk'],
    },
  ],
  null,
  2
);

function isCustomListeningItem(item) {
  const id = String(item?.id || '');
  return Boolean(item?.isCustom || id.startsWith('custom-l-') || id.startsWith('pack-l-'));
}

export default function ListeningModule({
  items,
  listeningState,
  currentWeek = 1,
  sessionAudioUrls = {},
  onRegisterSessionAudio,
  onUpdatePrefs,
  onMarkCompleted,
  onImportListening,
  onDeleteItem,
  onAskAi,
}) {
  const [filter, setFilter] = useState('all');
  const [weekFilter, setWeekFilter] = useState('all');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [dictationInput, setDictationInput] = useState('');
  const [diffResult, setDiffResult] = useState(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [audioMsg, setAudioMsg] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [templateCopied, setTemplateCopied] = useState(false);

  // Import modal states
  const [jsonText, setJsonText] = useState('');
  const [mp3FilesMap, setMp3FilesMap] = useState({});
  const [singleTitle, setSingleTitle] = useState('');
  const [singleTranscript, setSingleTranscript] = useState('');
  const [singleTranslation, setSingleTranslation] = useState('');
  const [singlePart, setSinglePart] = useState(1);
  const [singleAudioUrl, setSingleAudioUrl] = useState('');
  const [importFeedback, setImportFeedback] = useState(null);

  const audioRef = useRef(null);
  const loopRef = useRef(false);
  loopRef.current = isLooping;
  const loopTimerRef = useRef(null);
  const playSessionRef = useRef(0);

  const filters = useMemo(
    () => [
      { id: 'all', label: `Tất cả (${items.length})` },
      { id: 'part1', label: 'Part 1 (Mô tả tranh)' },
      { id: 'part2', label: 'Part 2 (Hỏi - Đáp)' },
      { id: 'custom', label: 'Đề tự nạp' },
    ],
    [items.length]
  );

  const availableWeeks = useMemo(
    () =>
      Array.from(new Set(items.map((i) => Number(i.week) || 1))).sort((a, b) => a - b),
    [items]
  );

  const stopAllAudio = () => {
    playSessionRef.current++;
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    stopSpeech();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      playSessionRef.current++;
      if (loopTimerRef.current) {
        clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = listeningState.speed;
      audioRef.current.loop = isLooping;
    }
  }, [listeningState.speed, isLooping]);

  const filteredItems = useMemo(() => {
    const byWeek =
      weekFilter === 'all'
        ? items
        : items.filter((i) => (Number(i.week) || 1) === Number(weekFilter));
    if (filter === 'part1') return byWeek.filter((i) => i.part === 1);
    if (filter === 'part2') return byWeek.filter((i) => i.part === 2);
    if (filter === 'custom') return byWeek.filter((i) => isCustomListeningItem(i));
    return byWeek;
  }, [items, filter, weekFilter]);

  const safeIdx = filteredItems.length > 0 ? Math.min(currentIdx, filteredItems.length - 1) : 0;
  const activeItem = filteredItems[safeIdx] || null;
  const effectiveAudioUrl = activeItem
    ? sessionAudioUrls[activeItem.id] ||
      (activeItem.audioUrl && !activeItem.audioUrl.startsWith('blob:') ? activeItem.audioUrl : '')
    : '';

  const resetExercise = (newIdx) => {
    stopAllAudio();
    setCurrentIdx(newIdx);
    setDictationInput('');
    setDiffResult(null);
    setShowTranslation(false);
    setAudioMsg('');
  };

  const playCurrent = () => {
    if (!activeItem) return;
    setAudioMsg('');
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    const sessionId = ++playSessionRef.current;

    const presetAudioUrl =
      activeItem.audioUrls?.[listeningState.accent] ||
      activeItem.audioUrls?.['en-US'] ||
      '';

    const runTts = () => {
      if (sessionId !== playSessionRef.current) return;
      speakText(activeItem.transcript, {
        rate: listeningState.speed,
        accent: listeningState.accent,
        audioUrl: presetAudioUrl,
        onStart: () => {
          if (sessionId === playSessionRef.current) {
            setIsPlaying(true);
          }
        },
        onEnd: () => {
          if (sessionId !== playSessionRef.current) return;
          if (loopRef.current) {
            loopTimerRef.current = setTimeout(() => {
              loopTimerRef.current = null;
              if (sessionId === playSessionRef.current && loopRef.current) {
                runTts();
              }
            }, 600);
          } else {
            setIsPlaying(false);
          }
        },
        onError: (msg) => {
          if (sessionId === playSessionRef.current) {
            setIsPlaying(false);
            setAudioMsg(msg);
          }
        },
      });
    };

    if (effectiveAudioUrl) {
      const audio = audioRef.current;
      if (!audio) return;
      stopSpeech();
      audio.src = effectiveAudioUrl;
      audio.playbackRate = listeningState.speed;
      audio.loop = isLooping;
      audio
        .play()
        .then(() => {
          if (sessionId === playSessionRef.current) {
            setIsPlaying(true);
          }
        })
        .catch(() => {
          if (sessionId !== playSessionRef.current) return;
          setAudioMsg('Không phát được file MP3 đính kèm, đang chuyển sang giọng đọc AI trình duyệt.');
          runTts();
        });
      return;
    }

    runTts();
  };

  const handleCheckDictation = () => {
    if (!activeItem) return;
    if (!dictationInput.trim()) {
      setAudioMsg('Hãy nghe và gõ lại những gì bạn nghe được trước khi kiểm tra nhé.');
      return;
    }
    setAudioMsg('');
    const result = compareDictation(activeItem.transcript, dictationInput);
    setDiffResult(result);
    if (result.accuracy >= 80) {
      onMarkCompleted(activeItem.id);
    }
  };

  const handleDeleteCustom = (item) => {
    if (!onDeleteItem || !isCustomListeningItem(item)) return;
    if (window.confirm(`Xóa câu luyện nghe "${item.title}"?`)) {
      resetExercise(Math.max(0, safeIdx - 1));
      onDeleteItem(item.id);
    }
  };

  const handleAskListeningAi = () => {
    if (!activeItem) return;
    const prompt = `Hãy giải thích câu luyện nghe TOEIC Part ${activeItem.part} này cho người mới bắt đầu:
- Câu tiếng Anh: "${activeItem.transcript}"
- Nghĩa tiếng Việt: "${activeItem.translation}"
- Học viên đã gõ được: "${dictationInput || '(chưa gõ)'}"
Hãy giải thích: (1) Cách nối âm/lướt âm dễ nghe nhầm trong câu này, (2) Từ khóa quan trọng cần bắt khi nghe, (3) Mẹo phản xạ nhanh cho Part ${activeItem.part}.`;
    onAskAi(prompt, `Nghe Part ${activeItem.part}: ${activeItem.id}`);
  };

  const handleMp3Pick = (e) => {
    const files = Array.from(e.target.files || []);
    const nextMap = { ...mp3FilesMap };
    for (const f of files) {
      const url = URL.createObjectURL(f);
      nextMap[f.name] = url;
      if (files.length === 1) {
        setSingleAudioUrl(url);
        if (!singleTitle) setSingleTitle(f.name.replace(/\.mp3$/i, ''));
      }
    }
    setMp3FilesMap(nextMap);
    setImportFeedback({
      ok: true,
      message: `Đã nạp ${files.length} file MP3 vào phiên học hiện tại.`,
    });
  };

  const handleImportJsonPack = () => {
    try {
      const parsed = JSON.parse(jsonText);
      const list = Array.isArray(parsed) ? parsed : parsed.items;
      if (!Array.isArray(list) || list.length === 0) {
        setImportFeedback({ ok: false, message: 'JSON phải là mảng các câu luyện nghe.' });
        return;
      }
      const existingIds = new Set(items.map((x) => x.id));
      const existingTranscripts = new Set(
        items.map((x) => String(x.transcript || '').toLowerCase().trim())
      );
      const sessionMap = {};
      const normalized = [];
      let skipped = 0;

      list.forEach((x, idx) => {
        const transcript = String(x?.transcript || '').trim();
        if (!transcript || existingTranscripts.has(transcript.toLowerCase())) {
          skipped++;
          return;
        }
        existingTranscripts.add(transcript.toLowerCase());

        let id = String(x.id || '').trim();
        if (!id || existingIds.has(id)) {
          id = `custom-l-${Date.now()}-${idx}`;
        }
        existingIds.add(id);

        const audioFile = x.audioFile || x.audioName || '';
        const matchedBlob = mp3FilesMap[audioFile] || '';
        if (matchedBlob) {
          sessionMap[id] = matchedBlob;
        }
        const weekNum = Number(x.week);
        normalized.push({
          id,
          week: Number.isFinite(weekNum) ? Math.min(12, Math.max(1, Math.trunc(weekNum))) : currentWeek,
          part: Number(x.part) === 2 ? 2 : 1,
          title: x.title || `Đề tự nạp #${idx + 1}`,
          transcript,
          questionEn: x.questionEn || '',
          answerEn: x.answerEn || '',
          translation: String(x.translation || '').trim() || 'Chưa có bản dịch.',
          audioUrl: typeof x.audioUrl === 'string' && !x.audioUrl.startsWith('blob:') ? x.audioUrl : '',
          keywords: Array.isArray(x.keywords) ? x.keywords : [],
          isCustom: true,
        });
      });

      if (normalized.length === 0) {
        setImportFeedback({
          ok: false,
          message: `Không thêm được câu mới (bỏ qua ${skipped} câu trùng hoặc thiếu transcript).`,
        });
        return;
      }
      if (Object.keys(sessionMap).length > 0) {
        onRegisterSessionAudio?.(sessionMap);
      }
      onImportListening(normalized);
      setImportFeedback({
        ok: true,
        message: `Đã thêm ${normalized.length} câu luyện nghe mới!${skipped ? ` (Bỏ qua ${skipped} câu trùng/lỗi).` : ''}`,
      });
      setJsonText('');
    } catch {
      setImportFeedback({ ok: false, message: 'JSON sai cú pháp. Hãy kiểm tra lại.' });
    }
  };

  const handleAddSingleItem = () => {
    if (!singleTranscript.trim()) {
      setImportFeedback({ ok: false, message: 'Vui lòng nhập câu tiếng Anh (Transcript).' });
      return;
    }
    const id = `custom-l-${Date.now()}`;
    if (singleAudioUrl && singleAudioUrl.startsWith('blob:')) {
      onRegisterSessionAudio?.({ [id]: singleAudioUrl });
    }
    const newItem = {
      id,
      week: currentWeek,
      part: Number(singlePart) === 2 ? 2 : 1,
      title: singleTitle.trim() || `Câu tự nạp Part ${singlePart}`,
      transcript: singleTranscript.trim(),
      translation: singleTranslation.trim() || 'Chưa có bản dịch.',
      audioUrl: singleAudioUrl && !singleAudioUrl.startsWith('blob:') ? singleAudioUrl : '',
      keywords: [],
      isCustom: true,
    };
    onImportListening([newItem]);
    setImportFeedback({ ok: true, message: 'Đã thêm câu luyện nghe mới vào mục Đề tự nạp!' });
    setSingleTitle('');
    setSingleTranscript('');
    setSingleTranslation('');
    setSingleAudioUrl('');
  };

  return (
    <div className="space-y-5">
      <audio
        ref={audioRef}
        onEnded={() => {
          if (!isLooping) setIsPlaying(false);
        }}
      />

      {/* Top Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
            Luyện nghe cơ bản (Dictation Part 1 & Part 2)
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Đã hoàn thành {listeningState.completedIds.length}/{items.length} câu • Nghe và gõ lại từng chữ.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setImportFeedback(null);
            setShowImport(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Upload className="h-3.5 w-3.5" /> Nạp thêm MP3 + JSON
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilter(f.id);
                resetExercise(0);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                filter === f.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {availableWeeks.length > 1 && (
          <select
            value={weekFilter}
            onChange={(e) => {
              setWeekFilter(e.target.value);
              resetExercise(0);
            }}
            aria-label="Lọc bài nghe theo tuần"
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

      {!activeItem ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-600">
            Chưa có đề tự nạp nào. Bấm "Nạp thêm MP3 + JSON" ở góc trên để thêm bài nghe riêng.
          </p>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {/* Sentence Header + Nav */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
                Part {activeItem.part}
              </span>
              <span className="text-sm font-bold text-slate-900">{activeItem.title}</span>
              {listeningState.completedIds.includes(activeItem.id) && (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>
                Câu {safeIdx + 1}/{filteredItems.length}
              </span>
              {isCustomListeningItem(activeItem) && (
                <button
                  type="button"
                  onClick={() => handleDeleteCustom(activeItem)}
                  className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                  aria-label="Xóa câu nghe tự nạp"
                  title="Xóa câu nghe tự nạp"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => resetExercise((safeIdx - 1 + filteredItems.length) % filteredItems.length)}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                aria-label="Câu trước"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => resetExercise((safeIdx + 1) % filteredItems.length)}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                aria-label="Câu tiếp"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Audio Player Bar */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            {!isPlaying ? (
              <button
                type="button"
                onClick={playCurrent}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
              >
                <Play className="h-4 w-4" /> Nghe câu này
              </button>
            ) : (
              <button
                type="button"
                onClick={stopAllAudio}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-rose-700"
              >
                <Square className="h-4 w-4" /> Dừng
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsLooping((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                isLooping
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" /> Lặp lại: {isLooping ? 'Bật' : 'Tắt'}
            </button>

            {/* Speed 0.8x / 1.0x */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              {[0.8, 1.0].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onUpdatePrefs({ speed: spd })}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    listeningState.speed === spd
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {spd.toFixed(1)}x
                </button>
              ))}
            </div>

            {/* Accent / Voice Selector */}
            {!effectiveAudioUrl && (
              <div className="flex items-center gap-1.5 text-xs">
                <Volume2 className="h-4 w-4 text-slate-400" />
                <select
                  value={listeningState.accent}
                  onChange={(e) => onUpdatePrefs({ accent: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
                  aria-label="Chọn giọng đọc"
                >
                  <option value="en-US">Giọng Anh - Mỹ (US)</option>
                  <option value="en-GB">Giọng Anh - Anh (UK)</option>
                </select>
              </div>
            )}
          </div>

          {audioMsg && (
            <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              {audioMsg}
            </div>
          )}

          {/* Dictation Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 sm:text-sm">
              Gõ lại những gì bạn nghe được (không phân biệt chữ hoa/thường hay dấu chấm):
            </label>
            <textarea
              rows={2}
              value={dictationInput}
              onChange={(e) => setDictationInput(e.target.value)}
              placeholder="Ví dụ: A woman is typing on a laptop."
              className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCheckDictation}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Kiểm tra chính tả
              </button>

              {diffResult && (
                <button
                  type="button"
                  onClick={() => setShowTranslation((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {showTranslation ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  {showTranslation ? 'Ẩn bản dịch song ngữ' : 'Hiện bản dịch song ngữ'}
                </button>
              )}

              <button
                type="button"
                onClick={handleAskListeningAi}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Sparkles className="h-4 w-4" /> Giải thích dễ hiểu với AI
              </button>
            </div>
          </div>

          {/* Word-by-Word Diff Result */}
          {diffResult && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900">
                  Kết quả chính tả: {diffResult.correctCount}/{diffResult.totalExpected} từ đúng ({diffResult.accuracy}%)
                </span>
                <span className="text-xs text-slate-500">
                  <span className="font-semibold text-emerald-700">Xanh: đúng</span> •{' '}
                  <span className="font-semibold text-rose-600">Đỏ: thiếu hoặc gõ sai</span>
                </span>
              </div>
              {diffResult.accuracy < 80 && (
                <p className="text-xs font-medium text-amber-700">
                  Gõ đúng từ 80% trở lên để đánh dấu hoàn thành câu này nhé.
                </p>
              )}

              <div className="flex flex-wrap gap-1.5 text-sm">
                {diffResult.tokens.map((tok, i) => {
                  if (tok.status === 'correct') {
                    return (
                      <span
                        key={i}
                        className="rounded-lg bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800"
                      >
                        {tok.expected}
                      </span>
                    );
                  }
                  if (tok.status === 'missing') {
                    return (
                      <span
                        key={i}
                        className="rounded-lg border border-rose-300 bg-rose-100 px-2 py-0.5 font-semibold text-rose-700"
                        title="Từ bị thiếu"
                      >
                        {tok.expected}
                      </span>
                    );
                  }
                  return (
                    <span
                      key={i}
                      className="rounded-lg bg-rose-200/70 px-2 py-0.5 text-rose-800 line-through"
                      title="Từ gõ dư hoặc sai"
                    >
                      {tok.actual}
                    </span>
                  );
                })}
              </div>

              {showTranslation && (
                <div className="mt-2 rounded-xl border border-blue-200 bg-white p-3.5 text-sm">
                  {activeItem.questionEn && activeItem.answerEn ? (
                    <div className="space-y-1 font-semibold text-slate-900">
                      <div>Hỏi: {activeItem.questionEn}</div>
                      <div className="text-blue-700">Đáp: {activeItem.answerEn}</div>
                    </div>
                  ) : (
                    <div className="font-semibold text-slate-900">
                      Đáp án chuẩn: {activeItem.transcript}
                    </div>
                  )}
                  <div className="mt-1 text-slate-600">Dịch nghĩa: {activeItem.translation}</div>
                  {activeItem.keywords?.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-slate-500">Từ khóa cần nghe:</span>
                      {activeItem.keywords.map((kw, idx) => (
                        <span key={idx} className="rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                          {kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Import MP3 + JSON Modal */}
      <ModalDialog
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Nạp thêm đề nghe (MP3 + JSON)"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          {/* Step A: MP3 upload */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs font-bold text-slate-800">
              Cách 1: Thêm nhanh 1 file MP3 + câu chép chính tả
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">
                <Upload className="h-3.5 w-3.5" /> Chọn file MP3
                <input type="file" accept="audio/*" multiple onChange={handleMp3Pick} className="hidden" />
              </label>
              <select
                value={singlePart}
                onChange={(e) => setSinglePart(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value={1}>Part 1</option>
                <option value={2}>Part 2</option>
              </select>
            </div>
            <input
              type="text"
              value={singleTitle}
              onChange={(e) => setSingleTitle(e.target.value)}
              placeholder="Tiêu đề ngắn (ví dụ: Part 1 - Tuần 2 câu 1)"
              className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={singleTranscript}
              onChange={(e) => setSingleTranscript(e.target.value)}
              placeholder="Câu tiếng Anh chuẩn (Transcript) *"
              className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={singleTranslation}
              onChange={(e) => setSingleTranslation(e.target.value)}
              placeholder="Dịch nghĩa tiếng Việt"
              className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleAddSingleItem}
              className="mt-2.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Thêm câu này
            </button>
          </div>

          {/* Step B: JSON pack */}
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800">
                Cách 2: Dán mảng JSON hàng loạt (khớp tên file audioFile nếu có MP3)
              </div>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextToClipboard(LISTENING_JSON_TEMPLATE);
                  if (ok) {
                    setTemplateCopied(true);
                    setTimeout(() => setTemplateCopied(false), 2000);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                {templateCopied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {templateCopied ? 'Đã copy mẫu!' : 'Copy mẫu JSON'}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Lưu ý: File MP3 chọn từ máy chỉ phát trong phiên hiện tại; khi tải lại trang, câu vẫn tự động đọc bằng giọng AI trình duyệt.
            </p>
            <textarea
              rows={4}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder='[{"part": 1, "title": "Câu 1", "transcript": "He is reading a book.", "translation": "Anh ấy đang đọc sách.", "audioFile": "cau1.mp3"}]'
              className="mt-2 w-full rounded-lg border border-slate-200 p-2.5 font-mono text-xs"
            />
            <button
              type="button"
              onClick={handleImportJsonPack}
              className="mt-2 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Nạp danh sách JSON
            </button>
          </div>

          {importFeedback && (
            <div
              className={`flex items-center gap-2 rounded-xl p-3 text-xs font-medium ${
                importFeedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
              }`}
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{importFeedback.message}</span>
            </div>
          )}
        </div>
      </ModalDialog>
    </div>
  );
}
