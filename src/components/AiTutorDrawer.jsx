import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Send,
  Sparkles,
  BookmarkPlus,
  Layers,
  Trash2,
  Settings,
  Loader2,
  Check,
} from 'lucide-react';

function renderFormattedLine(line, key) {
  // Support **bold** segments safely without dangerouslySetInnerHTML
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return (
    <span key={key}>
      {parts.map((part, idx) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={idx} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </span>
  );
}

function FormattedAiText({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-700">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="text-blue-600">•</span>
              <div>{renderFormattedLine(trimmed.slice(2), i)}</div>
            </div>
          );
        }
        return <p key={i}>{renderFormattedLine(trimmed, i)}</p>;
      })}
    </div>
  );
}

const STAGE_QUICK_PROMPTS = {
  'stage-1': ['Dịch thật dễ hiểu', 'Cho mẹo nhớ nhanh', 'Cho 1 ví dụ khác'],
  'stage-2': ['Phân tích Collocation', 'Mẹo làm dưới 25s', 'Giải thích bẫy Part 2'],
  'stage-3': ['Chỉ rõ cặp Paraphrase', 'Bẫy lặp từ là gì?', 'Cho 1 cặp đồng nghĩa khác'],
  'stage-4': ['Phân tích bẫy 800+', 'Cấu trúc nâng cao?', 'Mẹo quản lý thời gian'],
  'stage-5': ['Dịch thông số Datasheet', 'Sửa Email kỹ thuật giúp', 'Gợi ý trả lời phỏng vấn'],
};

const STAGE_SUBTITLES = {
  'stage-1': 'Chế độ Chặng 1: Mất gốc 0 → 350',
  'stage-2': 'Chế độ Chặng 2: Bứt tốc 350 → 550',
  'stage-3': 'Chế độ Chặng 3: Paraphrase 550 → 700',
  'stage-4': 'Chế độ Chặng 4: Luyện đề 700 → 800+',
  'stage-5': 'Chế độ Chặng 5: Mentor ĐTVT 2028',
};

export default function AiTutorDrawer({
  isOpen,
  onClose,
  messages,
  contextLabel,
  isLoading,
  errorMsg,
  hasApiKey,
  activeStage = null,
  onSendMessage,
  onClearChat,
  onSaveNotebook,
  onSaveFlashcard,
  onGoToSettings,
}) {
  const stageId = activeStage?.id || 'stage-1';
  const stageSubtitle = STAGE_SUBTITLES[stageId] || STAGE_SUBTITLES['stage-1'];
  const quickPrompts = STAGE_QUICK_PROMPTS[stageId] || STAGE_QUICK_PROMPTS['stage-1'];
  const [input, setInput] = useState('');
  const [savedNoteIds, setSavedNoteIds] = useState({});
  const [flashcardFormIdx, setFlashcardFormIdx] = useState(null);
  const [fcWord, setFcWord] = useState('');
  const [fcMeaning, setFcMeaning] = useState('');
  const [fcExample, setFcExample] = useState('');
  const [fcCollocation, setFcCollocation] = useState('');
  const [fcTag, setFcTag] = useState('toeic');
  const [fcSavedOk, setFcSavedOk] = useState(false);

  const endRef = useRef(null);
  const firstMsgId = messages[0]?.id || null;

  useEffect(() => {
    setFlashcardFormIdx(null);
    if (messages.length === 0) {
      setSavedNoteIds({});
    }
  }, [messages.length, firstMsgId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const openFlashcardSaver = (idx) => {
    setFlashcardFormIdx(idx);
    setFcWord('');
    setFcMeaning('');
    setFcExample('');
    setFcCollocation('');
    setFcTag(stageId === 'stage-5' ? 'et-telecom' : 'toeic');
    setFcSavedOk(false);
  };

  const submitFlashcard = (e) => {
    e.preventDefault();
    if (!fcWord.trim() || !fcMeaning.trim()) return;
    onSaveFlashcard({
      word: fcWord.trim(),
      meaning: fcMeaning.trim(),
      example: fcExample.trim() || `Example with "${fcWord.trim()}".`,
      collocation: fcCollocation.trim(),
      tag: fcTag,
    });
    setFcSavedOk(true);
    setTimeout(() => {
      setFlashcardFormIdx(null);
      setFcSavedOk(false);
    }, 900);
  };

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
        />
      )}
      <aside
        aria-label="Hỏi Gia sư AI"
        inert={!isOpen || undefined}
        className={`fixed top-0 right-0 z-40 flex h-[100dvh] w-full flex-col border-l border-slate-200 bg-white shadow-2xl transition-transform duration-300 sm:w-[360px] xl:w-[400px] ${
          isOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
        }`}
      >
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-3.5 text-white">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5" />
          <div>
            <h2 className="text-sm font-bold">Hỏi Gia sư AI TOEIC</h2>
            <p className="text-[11px] text-blue-100">{stageSubtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              title="Cuộc trò chuyện mới"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
            aria-label="Đóng Gia sư AI"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Active Context Banner */}
      {contextLabel && (
        <div className="border-b border-indigo-100 bg-indigo-50 px-4 py-2 text-xs font-medium text-indigo-800">
          Ngữ cảnh đang hỏi: <span className="font-bold">{contextLabel}</span>
        </div>
      )}

      {/* Missing API Key Banner */}
      {!hasApiKey && (
        <div className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <p className="font-semibold">Chưa có Gemini API Key</p>
          <p className="mt-1">
            Bạn cần dán Gemini API Key cá nhân trong mục Cài đặt để kích hoạt Gia sư AI.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToSettings();
            }}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
          >
            <Settings className="h-3.5 w-3.5" /> Mở Cài đặt nhập Key
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-800">
              Xin chào! Tôi là Gia sư AI ({stageSubtitle}).
            </p>
            <p className="mt-1.5">Bạn có thể:</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>Bấm nút <strong>"Giải thích dễ hiểu với AI"</strong> ở bất kỳ thẻ từ vựng, câu Part 5 hoặc câu luyện nghe nào.</li>
              <li><strong>Bôi đen</strong> từ hoặc cụm tiếng Anh trong bài học rồi bấm nút nổi <strong>"Hỏi AI"</strong>.</li>
              <li>Hoặc gõ câu hỏi trực tiếp ở ô bên dưới.</li>
            </ul>
          </div>
        ) : (
          messages.map((m, idx) => {
            const msgKey = m.id || idx;
            const isNoteSaved = Boolean(savedNoteIds[msgKey]);
            return (
              <div key={msgKey} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm ${
                    m.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  {m.role === 'user' ? (
                    <p className="whitespace-pre-wrap text-xs sm:text-sm">{m.text}</p>
                  ) : (
                    <>
                      {m.fallbackModel && (
                        <div className="mb-1.5 text-[11px] font-medium text-indigo-600">
                          Đang dùng dự phòng: {m.fallbackModel}
                        </div>
                      )}
                      <FormattedAiText text={m.text} />
                    </>
                  )}
                </div>

                {m.role === 'model' && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={isNoteSaved}
                      onClick={() => {
                        if (isNoteSaved) return;
                        onSaveNotebook(m.text, contextLabel || 'Ghi chú AI');
                        setSavedNoteIds((prev) => ({ ...prev, [msgKey]: true }));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-default disabled:border-emerald-200 disabled:bg-emerald-50/60 disabled:text-emerald-700"
                    >
                      {isNoteSaved ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" /> Đã lưu vào Sổ tay
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3 w-3 text-blue-600" /> Lưu vào Sổ tay
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openFlashcardSaver(idx)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <Layers className="h-3 w-3 text-indigo-600" /> Lưu thành Flashcard
                    </button>
                  </div>
                )}

                {flashcardFormIdx === idx && (
                  <form
                    onSubmit={submitFlashcard}
                    className="mt-2 w-full rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs"
                  >
                    <div className="font-bold text-indigo-900">Tạo Flashcard mới từ giải thích này</div>
                    <input
                      type="text"
                      required
                      value={fcWord}
                      onChange={(e) => setFcWord(e.target.value)}
                      placeholder="Từ/cụm tiếng Anh (vd: deadline)"
                      className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      required
                      value={fcMeaning}
                      onChange={(e) => setFcMeaning(e.target.value)}
                      placeholder="Nghĩa tiếng Việt (vd: hạn chót)"
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={fcExample}
                      onChange={(e) => setFcExample(e.target.value)}
                      placeholder="Câu ví dụ ngắn (tùy chọn)"
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={fcCollocation}
                      onChange={(e) => setFcCollocation(e.target.value)}
                      placeholder="Collocation / Paraphrase (tùy chọn)"
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                    />
                    <div className="mt-1.5 flex items-center gap-1.5">
                      {[
                        { id: 'toeic', label: 'TOEIC' },
                        { id: 'et-telecom', label: 'ĐTVT Kỹ thuật' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          aria-pressed={fcTag === t.id}
                          onClick={() => setFcTag(t.id)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            fcTag === t.id
                              ? t.id === 'et-telecom'
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-900 text-white'
                              : 'border border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setFlashcardFormIdx(null)}
                        className="rounded-lg px-2.5 py-1 font-medium text-slate-600 hover:bg-white"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        className="rounded-lg bg-indigo-600 px-3 py-1 font-semibold text-white hover:bg-indigo-700"
                      >
                        {fcSavedOk ? 'Đã lưu!' : 'Lưu thẻ'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })
        )}

        {isLoading && (
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-medium text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            Gia sư AI đang soạn giải thích dễ hiểu cho bạn...
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Chat Input */}
      <form onSubmit={handleSubmit} className="safe-bottom border-t border-slate-200 bg-slate-50 p-3">
        {hasApiKey && !isLoading && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {quickPrompts.map((quickPrompt) => (
              <button
                key={quickPrompt}
                type="button"
                onClick={() => onSendMessage(quickPrompt)}
                className="rounded-full border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-50"
              >
                {quickPrompt}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi tiếp Gia sư AI..."
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            aria-label="Gửi câu hỏi"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </aside>
    </>
  );
}
