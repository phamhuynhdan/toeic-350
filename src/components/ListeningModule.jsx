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
  Keyboard,
  Touchpad,
  Lightbulb,
  RotateCcw,
  ArrowRight,
  Mic,
  ListChecks,
  BookOpen,
  X,
} from 'lucide-react';
import ModalDialog from './ModalDialog';
import {
  buildWordBankTokens,
  compareDictation,
  getNextHintAction,
  shuffleWordBank,
} from '../utils/dictation';
import {
  speakText,
  stopSpeech,
} from '../utils/speech';
import {
  copyTextToClipboard,
  normalizeListeningPart,
  normalizeListeningQuestions,
  normalizeWeek,
} from '../utils/storage';
import { playTapSound } from '../utils/sound';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const LISTENING_JSON_TEMPLATE = JSON.stringify(
  [
    {
      week: 18,
      part: 3,
      title: 'Part 3 - Hội thoại mẫu',
      transcript: 'Woman: Did the supplier ship the parts? Man: Yes, they will arrive this afternoon.',
      translation: 'Nữ: Nhà cung cấp đã gửi linh kiện chưa? Nam: Rồi, hàng sẽ đến chiều nay.',
      keywords: ['supplier', 'parts', 'afternoon'],
      questions: [
        {
          question: 'When will the parts arrive?',
          options: ['Tomorrow morning', 'This afternoon', 'Next Monday', 'Last Friday'],
          correctIndex: 1,
          explanation: 'Người đàn ông xác nhận hàng đến chiều nay (this afternoon).',
          paraphrase: 'ship ↔ send / deliver',
        },
      ],
    },
  ],
  null,
  2
);

function parseShadowSentences(transcript) {
  const clean = String(transcript || '').trim();
  if (!clean) return [];
  const rawParts = clean
    .split(/(?=(?:Woman|Man|Speaker\s*\d+)\s*:)|(?<=[.!?])\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const parts = rawParts.length > 0 ? rawParts : [clean];
  return parts.map((text, idx) => {
    const match = text.match(/^(Woman|Man|Speaker\s*\d+)\s*:\s*(.*)$/i);
    if (match) {
      return { id: idx, speaker: match[1], speakText: match[2].trim() || text, displayText: text };
    }
    return { id: idx, speaker: '', speakText: text, displayText: text };
  });
}

function isCustomListeningItem(item) {
  const id = String(item?.id || '');
  return Boolean(item?.isCustom || id.startsWith('custom-l-') || id.startsWith('pack-l-'));
}

export default function ListeningModule({
  items,
  listeningState,
  currentWeek = 1,
  soundEnabled = true,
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
  const [selectedBankIds, setSelectedBankIds] = useState([]);
  const [diffResult, setDiffResult] = useState(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [audioMsg, setAudioMsg] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [templateCopied, setTemplateCopied] = useState(false);

  // Exercise mode: 'dictation' | 'shadowing' | 'quiz'
  const [exerciseMode, setExerciseMode] = useState('dictation');
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [listenWrongStreak, setListenWrongStreak] = useState(0);

  // Shadowing state
  const [shadowActive, setShadowActive] = useState(false);
  const [shadowPhase, setShadowPhase] = useState('idle'); // 'idle' | 'playing' | 'pause'
  const [shadowCountdown, setShadowCountdown] = useState(0);
  const [shadowScope, setShadowScope] = useState('sentence'); // 'sentence' | 'full'
  const [shadowSentenceIdx, setShadowSentenceIdx] = useState(0);
  const [shadowShowText, setShadowShowText] = useState(true);
  const [shadowAutoNext, setShadowAutoNext] = useState(true);
  const [shadowRep, setShadowRep] = useState(0);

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
  const shadowIntervalRef = useRef(null);
  const shadowActiveRef = useRef(false);
  shadowActiveRef.current = shadowActive;
  const playSessionRef = useRef(0);

  const shadowPauseSec = [3, 5, 8].includes(Number(listeningState.shadowPauseSec))
    ? Number(listeningState.shadowPauseSec)
    : 5;

  const filters = useMemo(
    () => [
      { id: 'all', label: `Tất cả (${items.length})` },
      { id: 'part1', label: 'Part 1 (Tranh)' },
      { id: 'part2', label: 'Part 2 (Hỏi - Đáp)' },
      { id: 'part3', label: 'Part 3 (Hội thoại)' },
      { id: 'part4', label: 'Part 4 (Bài nói)' },
      { id: 'custom', label: 'Đề tự nạp' },
    ],
    [items.length]
  );

  const availableWeeks = useMemo(
    () =>
      Array.from(new Set(items.map((i) => Number(i.week) || 1))).sort((a, b) => a - b),
    [items]
  );

  const clearShadowTimers = () => {
    if (shadowIntervalRef.current) {
      clearInterval(shadowIntervalRef.current);
      shadowIntervalRef.current = null;
    }
  };

  const stopAllAudio = () => {
    playSessionRef.current++;
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    clearShadowTimers();
    shadowActiveRef.current = false;
    setShadowActive(false);
    setShadowPhase('idle');
    setShadowCountdown(0);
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
      clearShadowTimers();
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
    if (filter === 'part3') return byWeek.filter((i) => i.part === 3);
    if (filter === 'part4') return byWeek.filter((i) => i.part === 4);
    if (filter === 'custom') return byWeek.filter((i) => isCustomListeningItem(i));
    return byWeek;
  }, [items, filter, weekFilter]);

  const safeIdx = filteredItems.length > 0 ? Math.min(currentIdx, filteredItems.length - 1) : 0;
  const activeItem = filteredItems[safeIdx] || null;
  const itemQuestions = useMemo(
    () => (Array.isArray(activeItem?.questions) ? activeItem.questions : []),
    [activeItem?.id, activeItem?.questions]
  );
  const hasQuiz = itemQuestions.length > 0;
  const shadowSentences = useMemo(
    () => parseShadowSentences(activeItem?.transcript || ''),
    [activeItem?.id, activeItem?.transcript]
  );
  const inputMode = listeningState.inputMode === 'typing' ? 'typing' : 'wordbank';
  const expectedBankTokens = useMemo(
    () => (activeItem ? buildWordBankTokens(activeItem.transcript) : []),
    [activeItem?.id, activeItem?.transcript]
  );
  const shuffledBankTokens = useMemo(
    () => shuffleWordBank(expectedBankTokens, activeItem?.id || ''),
    [expectedBankTokens, activeItem?.id]
  );
  const bankTokenById = useMemo(
    () => new Map(shuffledBankTokens.map((t) => [t.id, t])),
    [shuffledBankTokens]
  );
  const selectedIdSet = useMemo(() => new Set(selectedBankIds), [selectedBankIds]);

  const effectiveAudioUrl = activeItem
    ? sessionAudioUrls[activeItem.id] ||
      (activeItem.audioUrl && !activeItem.audioUrl.startsWith('blob:') ? activeItem.audioUrl : '')
    : '';

  const resetExercise = (newIdx) => {
    stopAllAudio();
    setCurrentIdx(newIdx);
    setDictationInput('');
    setSelectedBankIds([]);
    setDiffResult(null);
    setShowTranslation(false);
    setAudioMsg('');
  };

  useEffect(() => {
    setSelectedBankIds([]);
    setDiffResult(null);
    setShowTranslation(false);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setShadowSentenceIdx(0);
    setShadowRep(0);
    if (Array.isArray(activeItem?.questions) && activeItem.questions.length > 0) {
      setExerciseMode('quiz');
    } else if (exerciseMode === 'quiz') {
      setExerciseMode('dictation');
    }
  }, [activeItem?.id]);

  const runShadowCycle = (targetIdx, currentRep) => {
    if (!activeItem) return;
    clearShadowTimers();
    const list = shadowSentences;
    const isFull = shadowScope === 'full' || list.length <= 1;
    const safeSentenceIdx = list.length > 0 ? Math.min(Math.max(0, targetIdx), list.length - 1) : 0;
    const spokenText = isFull
      ? list.map((s) => s.speakText).join(' ')
      : list[safeSentenceIdx]?.speakText || activeItem.transcript;

    const sessionId = ++playSessionRef.current;
    shadowActiveRef.current = true;
    setShadowActive(true);
    setShadowPhase('playing');
    setShadowCountdown(0);
    setShadowSentenceIdx(safeSentenceIdx);
    setShadowRep(currentRep);
    setAudioMsg('');

    const presetAudioUrl = isFull
      ? activeItem.audioUrls?.[listeningState.accent] || activeItem.audioUrls?.['en-US'] || ''
      : '';

    speakText(spokenText, {
      rate: listeningState.speed,
      accent: listeningState.accent,
      audioUrl: presetAudioUrl,
      onStart: () => {
        if (sessionId === playSessionRef.current) {
          setIsPlaying(true);
          setShadowPhase('playing');
        }
      },
      onEnd: () => {
        if (sessionId !== playSessionRef.current || !shadowActiveRef.current) return;
        setIsPlaying(false);
        setShadowPhase('pause');
        let remaining = shadowPauseSec;
        setShadowCountdown(remaining);
        clearShadowTimers();
        shadowIntervalRef.current = setInterval(() => {
          if (sessionId !== playSessionRef.current || !shadowActiveRef.current) {
            clearShadowTimers();
            return;
          }
          remaining -= 1;
          setShadowCountdown(Math.max(0, remaining));
          if (remaining <= 0) {
            clearShadowTimers();
            if (!isFull && shadowAutoNext && currentRep >= 2) {
              const nextSentIdx = (safeSentenceIdx + 1) % list.length;
              runShadowCycle(nextSentIdx, 1);
            } else {
              runShadowCycle(safeSentenceIdx, currentRep + 1);
            }
          }
        }, 1000);
      },
      onError: (msg) => {
        if (sessionId === playSessionRef.current) {
          stopAllAudio();
          setAudioMsg(msg);
        }
      },
    });
  };

  const handleSubmitQuiz = () => {
    if (!activeItem || itemQuestions.length === 0) return;
    let correct = 0;
    for (const q of itemQuestions) {
      if (Number(quizAnswers[q.id]) === Number(q.correctIndex)) correct += 1;
    }
    const accuracy = Math.round((correct / itemQuestions.length) * 100);
    setQuizSubmitted(true);
    setShowTranslation(true);
    setListenWrongStreak((s) => (accuracy >= 80 ? 0 : s + 1));
    onMarkCompleted(activeItem.id, accuracy);
  };

  const playCurrent = (overrideSpeed = null) => {
    if (!activeItem) return;
    setAudioMsg('');
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    clearShadowTimers();
    shadowActiveRef.current = false;
    setShadowActive(false);
    setShadowPhase('idle');
    setShadowCountdown(0);

    const effectiveRate =
      typeof overrideSpeed === 'number' && overrideSpeed > 0
        ? overrideSpeed
        : listeningState.speed;
    const sessionId = ++playSessionRef.current;

    const presetAudioUrl =
      activeItem.audioUrls?.[listeningState.accent] ||
      activeItem.audioUrls?.['en-US'] ||
      '';

    const runTts = () => {
      if (sessionId !== playSessionRef.current) return;
      speakText(activeItem.transcript, {
        rate: effectiveRate,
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
      audio.playbackRate = effectiveRate;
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

  const getCurrentAttemptText = () => {
    if (inputMode === 'wordbank') {
      return selectedBankIds
        .map((id) => bankTokenById.get(id)?.display || '')
        .filter(Boolean)
        .join(' ');
    }
    return dictationInput;
  };

  const handleToggleBankChip = (tokenId) => {
    playTapSound(soundEnabled);
    setDiffResult(null);
    setSelectedBankIds((prev) =>
      prev.includes(tokenId) ? prev.filter((id) => id !== tokenId) : [...prev, tokenId]
    );
  };

  const handleHintNextWord = () => {
    if (!activeItem || expectedBankTokens.length === 0) return;
    playTapSound(soundEnabled);
    const { nextSelectedIds } = getNextHintAction(
      expectedBankTokens,
      selectedBankIds,
      shuffledBankTokens
    );
    setSelectedBankIds(nextSelectedIds);
    setDiffResult(null);
    setAudioMsg('');
  };

  const handleCheckDictation = () => {
    if (!activeItem) return;
    const attempt = getCurrentAttemptText();
    if (!attempt.trim()) {
      setAudioMsg(
        inputMode === 'wordbank'
          ? 'Hãy nghe và chạm chọn các từ bên dưới để ghép thành câu trước khi kiểm tra nhé.'
          : 'Hãy nghe và gõ lại những gì bạn nghe được trước khi kiểm tra nhé.'
      );
      return;
    }
    setAudioMsg('');
    const result = compareDictation(activeItem.transcript, attempt);
    setDiffResult(result);
    setListenWrongStreak((s) => (result.accuracy >= 80 ? 0 : s + 1));
    onMarkCompleted(activeItem.id, result.accuracy);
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
    const attempt = getCurrentAttemptText();
    const prompt = `Hãy giải thích câu luyện nghe TOEIC Part ${activeItem.part} này theo đúng chặng học hiện tại của tôi:
- Câu tiếng Anh: "${activeItem.transcript}"
- Nghĩa tiếng Việt: "${activeItem.translation}"
- Học viên đã ghép/gõ được: "${attempt || '(chưa trả lời)'}"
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
        const normalizedQuestions = normalizeListeningQuestions(x?.questions, id);
        normalized.push({
          id,
          week: Number.isFinite(weekNum) ? normalizeWeek(weekNum, currentWeek) : currentWeek,
          part: normalizeListeningPart(x.part),
          title: x.title || `Đề tự nạp #${idx + 1}`,
          transcript,
          questionEn: x.questionEn || '',
          answerEn: x.answerEn || '',
          translation: String(x.translation || '').trim() || 'Chưa có bản dịch.',
          audioUrl: typeof x.audioUrl === 'string' && !x.audioUrl.startsWith('blob:') ? x.audioUrl : '',
          keywords: Array.isArray(x.keywords) ? x.keywords : [],
          ...(normalizedQuestions.length > 0 ? { questions: normalizedQuestions } : {}),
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
    const normalizedPart = normalizeListeningPart(singlePart);
    const newItem = {
      id,
      week: currentWeek,
      part: normalizedPart,
      title: singleTitle.trim() || `Câu tự nạp Part ${normalizedPart}`,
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
            Luyện nghe (Dictation, Shadowing &amp; Part 1–4)
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Đã hoàn thành {listeningState.completedIds.length}/{items.length} bài • Ghép từ, đọc nhại Shadowing và nghe hiểu hội thoại.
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
                onClick={() => playCurrent()}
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

            {/* Speed 0.8x / 0.85x / 1.0x */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              {[0.8, 0.85, 1.0].map((spd) => (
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
                  {spd === 0.85 ? '0.85x' : `${spd.toFixed(1)}x`}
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

          {/* Gentle rescue banner after 2+ consecutive struggles */}
          {listenWrongStreak >= 2 && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs text-amber-950 sm:text-sm">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 font-bold text-amber-900">
                  <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  Đang hơi khó nghe? (Thử chậm lại một chút nhé!)
                </div>
                <p className="text-xs text-amber-900/90">
                  Mẹo: Bắt danh từ &amp; động từ chính trước, đừng cố nghe hết từ nối nhỏ.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePrefs({ speed: 0.85 });
                    playCurrent(0.85);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700"
                >
                  <Play className="h-3 w-3" aria-hidden="true" /> Nghe chậm 0.85x
                </button>
                <button
                  type="button"
                  onClick={handleAskListeningAi}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" /> Hỏi AI chỗ nối âm
                </button>
                <button
                  type="button"
                  onClick={() => setListenWrongStreak(0)}
                  aria-label="Đóng gợi ý"
                  className="rounded-lg p-1.5 text-amber-700 hover:bg-amber-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Exercise Mode Switcher */}
          <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-3">
            {hasQuiz && (
              <button
                type="button"
                aria-pressed={exerciseMode === 'quiz'}
                onClick={() => {
                  stopAllAudio();
                  setExerciseMode('quiz');
                }}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                  exerciseMode === 'quiz'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ListChecks className="h-4 w-4" aria-hidden="true" />
                Nghe hiểu ({itemQuestions.length} câu)
              </button>
            )}
            <button
              type="button"
              aria-pressed={exerciseMode === 'dictation'}
              onClick={() => {
                stopAllAudio();
                setExerciseMode('dictation');
              }}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                exerciseMode === 'dictation'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Chép chính tả (Dictation)
            </button>
            <button
              type="button"
              aria-pressed={exerciseMode === 'shadowing'}
              onClick={() => {
                stopAllAudio();
                setExerciseMode('shadowing');
              }}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                exerciseMode === 'shadowing'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              Đọc nhại (Shadowing)
            </button>
          </div>

          {/* Input Mode Toggle + Exercise */}
          {exerciseMode === 'shadowing' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  {shadowActive ? (
                    <button
                      type="button"
                      onClick={stopAllAudio}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-rose-700"
                    >
                      <Square className="h-4 w-4" aria-hidden="true" /> Dừng Shadowing
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => runShadowCycle(shadowSentenceIdx, 1)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" /> Bắt đầu Shadowing
                    </button>
                  )}

                  <div className="inline-flex rounded-xl border border-emerald-200 bg-white p-1 text-xs font-semibold">
                    {[3, 5, 8].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdatePrefs({ shadowPauseSec: sec })}
                        className={`rounded-lg px-2.5 py-1 transition ${
                          shadowPauseSec === sec
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Nghỉ {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {shadowSentences.length > 1 && (
                    <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          stopAllAudio();
                          setShadowScope('sentence');
                        }}
                        className={`rounded-lg px-2.5 py-1 ${
                          shadowScope === 'sentence' ? 'bg-slate-900 text-white' : 'text-slate-600'
                        }`}
                      >
                        Từng câu
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopAllAudio();
                          setShadowScope('full');
                        }}
                        className={`rounded-lg px-2.5 py-1 ${
                          shadowScope === 'full' ? 'bg-slate-900 text-white' : 'text-slate-600'
                        }`}
                      >
                        Cả đoạn
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShadowShowText((v) => !v)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {shadowShowText ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                    {shadowShowText ? 'Ẩn chữ' : 'Hiện chữ'}
                  </button>
                </div>
              </div>

              {/* Live Phase Indicator */}
              {shadowActive && (
                <div
                  className={`rounded-xl border p-3.5 text-sm font-bold ${
                    shadowPhase === 'playing'
                      ? 'border-blue-200 bg-blue-50 text-blue-900'
                      : 'border-amber-300 bg-amber-50 text-amber-900'
                  }`}
                >
                  {shadowPhase === 'playing' ? (
                    <span>Đang phát mẫu (Lượt {shadowRep}) — Hãy lắng nghe kỹ nối âm &amp; ngữ điệu...</span>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5">
                          <Mic className="h-4 w-4 text-amber-600" aria-hidden="true" />
                          Lượt bạn đọc nhại to lại!
                        </span>
                        <span className="rounded-lg bg-white px-2.5 py-0.5 text-base font-extrabold tabular-nums text-amber-800">
                          {shadowCountdown}s
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                        <div
                          className="h-full rounded-full bg-amber-500 transition-all duration-700"
                          style={{ width: `${Math.max(0, Math.round((shadowCountdown / shadowPauseSec) * 100))}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Sentence List / Script Box */}
              {shadowShowText ? (
                <div className="space-y-2">
                  {shadowSentences.map((s, idx) => {
                    const isFocused = shadowScope === 'full' || idx === shadowSentenceIdx;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setShadowScope('sentence');
                          runShadowCycle(idx, 1);
                        }}
                        className={`flex w-full items-start gap-2.5 rounded-xl border p-3.5 text-left text-sm transition ${
                          isFocused
                            ? 'border-emerald-400 bg-emerald-50/70 font-semibold text-slate-900 shadow-xs'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="mt-0.5 shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-600">
                          {s.speaker || `C${idx + 1}`}
                        </span>
                        <span className="leading-relaxed">{s.speaker ? s.speakText : s.displayText}</span>
                      </button>
                    );
                  })}
                  <p className="rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-600 sm:text-sm">
                    <strong>Nghĩa:</strong> {activeItem.translation}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs font-medium text-slate-500 sm:text-sm">
                  Đã ẩn chữ để luyện nghe-nhại thuần tai. Bấm &quot;Hiện chữ&quot; nếu bạn muốn xem lại từ.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                {shadowSentences.length > 1 && shadowScope === 'sentence' && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={shadowAutoNext}
                      onChange={(e) => setShadowAutoNext(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                    />
                    Tự chuyển câu tiếp theo sau 2 lượt
                  </label>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onMarkCompleted(activeItem.id, 100)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 sm:text-sm"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Đã nhại trôi chảy — Hoàn thành
                  </button>
                  <button
                    type="button"
                    onClick={handleAskListeningAi}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 sm:text-sm"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" /> Hỏi AI nối âm
                  </button>
                </div>
              </div>
            </div>
          ) : exerciseMode === 'quiz' && hasQuiz ? (
            <div className="space-y-4">
              <p className="text-xs font-medium text-slate-500 sm:text-sm">
                Bấm <strong>Nghe câu này</strong> ở trên để nghe đoạn hội thoại/bài nói (ẩn transcript khi đang làm). Chọn đáp án đúng cho {itemQuestions.length} câu hỏi bên dưới:
              </p>

              <div className="space-y-3">
                {itemQuestions.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  const isCorrect = quizSubmitted && Number(chosen) === Number(q.correctIndex);
                  return (
                    <div
                      key={q.id}
                      className={`rounded-xl border p-4 ${
                        quizSubmitted
                          ? isCorrect
                            ? 'border-emerald-200 bg-emerald-50/40'
                            : 'border-rose-200 bg-rose-50/40'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <p className="text-sm font-bold text-slate-900">
                        Câu {qIdx + 1}. {q.question}
                      </p>
                      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oIdx) => {
                          const isPicked = chosen === oIdx;
                          const isRight = oIdx === q.correctIndex;
                          let cls = 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
                          if (quizSubmitted) {
                            if (isRight) cls = 'border-emerald-400 bg-emerald-100 font-semibold text-emerald-950';
                            else if (isPicked && !isRight) cls = 'border-rose-400 bg-rose-100 text-rose-900';
                            else cls = 'border-slate-200 bg-white/70 text-slate-400';
                          } else if (isPicked) {
                            cls = 'border-indigo-500 bg-indigo-50 font-semibold text-indigo-950 ring-1 ring-indigo-500';
                          }
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={quizSubmitted}
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                              className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs transition sm:text-sm ${cls}`}
                            >
                              <strong className="mr-1.5">{OPTION_LETTERS[oIdx]}.</strong>
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && (q.explanation || q.paraphrase) && (
                        <div className="mt-2.5 space-y-1 rounded-lg bg-white p-2.5 text-xs text-slate-700">
                          {q.explanation && <p><strong>Giải thích:</strong> {q.explanation}</p>}
                          {q.paraphrase && (
                            <p className="text-indigo-700">
                              <strong>Paraphrase:</strong> {q.paraphrase}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {!quizSubmitted ? (
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border-b-4 border-emerald-700 bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-600"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Kiểm tra đáp án
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setExerciseMode('shadowing')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 sm:text-sm"
                    >
                      <Mic className="h-4 w-4" aria-hidden="true" /> Chuyển sang Shadowing đoạn này
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuizAnswers({});
                        setQuizSubmitted(false);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" /> Làm lại
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleAskListeningAi}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 sm:text-sm"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" /> Giải thích với AI
                </button>
              </div>

              {quizSubmitted && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 text-xs sm:text-sm">
                  <div className="font-bold text-blue-950">Transcript:</div>
                  <p className="mt-1 text-slate-800">{activeItem.transcript}</p>
                  <p className="mt-1.5 text-slate-600"><strong>Dịch nghĩa:</strong> {activeItem.translation}</p>
                </div>
              )}
            </div>
          ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePrefs({ inputMode: 'wordbank' });
                    setDiffResult(null);
                    setAudioMsg('');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    inputMode === 'wordbank'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Touchpad className="h-3.5 w-3.5" aria-hidden="true" /> Ghép từ (1 tay)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePrefs({ inputMode: 'typing' });
                    setDiffResult(null);
                    setAudioMsg('');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    inputMode === 'typing'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Keyboard className="h-3.5 w-3.5" aria-hidden="true" /> Gõ phím
                </button>
              </div>
              {inputMode === 'wordbank' && (
                <span className="text-xs font-medium text-slate-500">
                  {selectedBankIds.length}/{expectedBankTokens.length} từ đã ghép
                </span>
              )}
            </div>

            {inputMode === 'wordbank' ? (
              <div className="space-y-3">
                {/* Answer Tray */}
                <div
                  aria-label="Câu bạn đang ghép"
                  className="flex min-h-[84px] flex-wrap content-start gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/80 p-3"
                >
                  {selectedBankIds.length === 0 ? (
                    <span className="self-center px-1 text-xs font-medium text-slate-400 sm:text-sm">
                      Nghe và chạm vào các từ bên dưới để ghép thành câu...
                    </span>
                  ) : (
                    selectedBankIds.map((id) => {
                      const tok = bankTokenById.get(id);
                      if (!tok) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleToggleBankChip(id)}
                          className="min-h-[44px] rounded-xl border-2 border-b-4 border-blue-200 border-b-blue-300 bg-white px-3.5 py-2 text-sm font-bold text-blue-800 shadow-xs transition hover:bg-blue-50 active:translate-y-[2px] active:border-b-2"
                        >
                          {tok.display}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Shuffled Word Pool (ghost slots preserve positions under thumb) */}
                <div
                  aria-label="Kho từ gợi ý"
                  className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3"
                >
                  {shuffledBankTokens.map((tok) => {
                    const isUsed = selectedIdSet.has(tok.id);
                    return (
                      <button
                        key={tok.id}
                        type="button"
                        disabled={isUsed}
                        aria-hidden={isUsed || undefined}
                        onClick={() => handleToggleBankChip(tok.id)}
                        className={`min-h-[44px] rounded-xl border-2 px-3.5 py-2 text-sm font-bold transition ${
                          isUsed
                            ? 'pointer-events-none border-dashed border-slate-200 bg-slate-100 text-transparent opacity-45'
                            : 'border-slate-200 border-b-4 border-b-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 active:translate-y-[2px] active:border-b-2'
                        }`}
                      >
                        {tok.display}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    onClick={handleCheckDictation}
                    className="min-h-[48px] w-full whitespace-nowrap rounded-2xl border-b-4 border-emerald-700 bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-600 active:translate-y-[2px] active:border-b-2 sm:w-auto"
                  >
                    Kiểm tra
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleHintNextWord}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100 sm:flex-none sm:text-sm"
                    >
                      <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" /> Gợi ý 1 từ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBankIds([]);
                        setDiffResult(null);
                        setAudioMsg('');
                      }}
                      disabled={selectedBankIds.length === 0}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 sm:flex-none sm:text-sm"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Xóa lại
                    </button>
                  </div>
                </div>
              </div>
            ) : (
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
                    className="min-h-[48px] rounded-2xl border-b-4 border-emerald-700 bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-600 active:translate-y-[2px] active:border-b-2"
                  >
                    Kiểm tra chính tả
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {diffResult && (
                <button
                  type="button"
                  onClick={() => setShowTranslation((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
                >
                  {showTranslation ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  {showTranslation ? 'Ẩn bản dịch' : 'Hiện bản dịch song ngữ'}
                </button>
              )}

              <button
                type="button"
                onClick={handleAskListeningAi}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 sm:text-sm"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" /> Giải thích dễ hiểu với AI
              </button>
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

              {filteredItems.length > 1 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => resetExercise((safeIdx + 1) % filteredItems.length)}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-blue-700 bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 active:translate-y-[2px] active:border-b-2 sm:w-auto"
                  >
                    Câu tiếp theo <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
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
                <option value={3}>Part 3</option>
                <option value={4}>Part 4</option>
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
