import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  Headphones,
  Settings,
  Sparkles,
  GraduationCap,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import vocabSeed from './data/vocab.json';
import grammarSeed from './data/grammar.json';
import listeningSeed from './data/listening.json';
import {
  extractShareSettingsFromHash,
  getDefaultState,
  getTodayKey,
  loadState,
  recordStudyActivity,
  saveState,
} from './utils/storage';
import { askGeminiTutor } from './utils/gemini';
import Dashboard from './components/Dashboard';
import VocabModule from './components/VocabModule';
import GrammarModule from './components/GrammarModule';
import ListeningModule from './components/ListeningModule';
import SettingsModule from './components/SettingsModule';
import AiTutorDrawer from './components/AiTutorDrawer';
import SelectionAskButton from './components/SelectionAskButton';

const TABS = [
  { id: 'dashboard', label: 'Lộ trình', icon: LayoutDashboard },
  { id: 'vocab', label: 'Từ vựng', icon: BookOpen },
  { id: 'grammar', label: 'Ngữ pháp', icon: FileText },
  { id: 'listening', label: 'Luyện nghe', icon: Headphones },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
];

export default function App() {
  const [appState, setAppState] = useState(() => loadState());
  const [activeTab, setActiveTab] = useState('dashboard');

  // AI Drawer state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMessages, setAiMessages] = useState([]);
  const [aiInteractionId, setAiInteractionId] = useState(null);
  const [aiContextLabel, setAiContextLabel] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [shareKeyNotice, setShareKeyNotice] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const [sessionAudioUrls, setSessionAudioUrls] = useState({});

  const mainAreaRef = useRef(null);
  const aiRequestIdRef = useRef(0);
  const msgSeqRef = useRef(0);
  const sessionAudioUrlsRef = useRef({});
  sessionAudioUrlsRef.current = sessionAudioUrls;

  useEffect(() => {
    const ok = saveState(appState);
    setStorageWarning(!ok);
  }, [appState]);

  useEffect(() => {
    const cleanupAudioUrls = () => {
      Object.values(sessionAudioUrlsRef.current).forEach((url) => {
        if (typeof url === 'string' && url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      });
    };
    window.addEventListener('beforeunload', cleanupAudioUrls);
    return () => {
      window.removeEventListener('beforeunload', cleanupAudioUrls);
      cleanupAudioUrls();
    };
  }, []);

  // Auto-import Gemini API Key from private share hash (#key=...&model=...)
  useEffect(() => {
    const applyHashKey = () => {
      const patch = extractShareSettingsFromHash(window.location.hash);
      if (!patch) return;
      setAppState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
      setShareKeyNotice(true);
    };

    applyHashKey();
    window.addEventListener('hashchange', applyHashKey);
    return () => window.removeEventListener('hashchange', applyHashKey);
  }, []);

  useEffect(() => {
    if (!shareKeyNotice) return undefined;
    const timer = setTimeout(() => setShareKeyNotice(false), 8000);
    return () => clearTimeout(timer);
  }, [shareKeyNotice]);

  // Active minute tracking while studying in vocab/grammar/listening tabs
  useEffect(() => {
    if (!['vocab', 'grammar', 'listening'].includes(activeTab)) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setAppState((prev) => recordStudyActivity(prev, activeTab, 1));
      }
    }, 60000);
    return () => clearInterval(timer);
  }, [activeTab]);

  const sendStudyNotification = async (title, body) => {
    const options = { body, icon: './icons/icon-192.png' };
    try {
      if ('serviceWorker' in navigator && import.meta.env.PROD) {
        const reg = await navigator.serviceWorker.ready;
        if (reg?.showNotification) {
          await reg.showNotification(title, options);
          return true;
        }
      }
    } catch {
      // Fallback to window Notification below
    }
    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        new Notification(title, options);
        return true;
      }
    } catch {
      // Ignore Notification constructor errors on mobile browsers without SW
    }
    return false;
  };

  // Daily Web Notification schedule check
  useEffect(() => {
    const checkReminder = () => {
      if (!appState.reminder.enabled) return;
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;

      const now = new Date();
      const today = getTodayKey(now);
      if (appState.reminder.lastNotifiedDate === today) return;

      const nowMins = now.getHours() * 60 + now.getMinutes();
      const [th, tm] = String(appState.reminder.time || '20:00').split(':').map(Number);
      const targetMins = (Number.isFinite(th) ? th : 20) * 60 + (Number.isFinite(tm) ? tm : 0);
      if (nowMins >= targetMins) {
        sendStudyNotification(
          'Nhắc học TOEIC 350',
          'Đến giờ học 45 phút hôm nay rồi (15p Từ vựng + 15p Ngữ pháp + 15p Nghe)!'
        );
        setAppState((prev) => ({
          ...prev,
          reminder: { ...prev.reminder, lastNotifiedDate: today },
        }));
      }
    };

    checkReminder();
    const id = setInterval(checkReminder, 30000);
    return () => clearInterval(id);
  }, [appState.reminder.enabled, appState.reminder.time, appState.reminder.lastNotifiedDate]);

  const allVocab = useMemo(
    () => [...vocabSeed, ...(appState.vocab.customItems || [])],
    [appState.vocab.customItems]
  );

  const allListening = useMemo(
    () => [...listeningSeed, ...(appState.listening.customItems || [])],
    [appState.listening.customItems]
  );

  const totalGrammarQuestions = useMemo(
    () =>
      grammarSeed.reduce((acc, l) => acc + l.questions.length, 0) +
      (appState.grammar.customQuestions || []).length,
    [appState.grammar.customQuestions]
  );

  const sendToAi = async (userText, options = {}) => {
    const { resetThread = false, contextLabel = aiContextLabel } = options;
    const reqId = ++aiRequestIdRef.current;
    const baseHistory = resetThread ? [] : aiMessages;
    const prevId = resetThread ? null : aiInteractionId;
    const userMsg = {
      id: `msg-${Date.now()}-${++msgSeqRef.current}`,
      role: 'user',
      text: userText,
    };
    const nextHistory = [...baseHistory, userMsg];

    if (resetThread) setAiInteractionId(null);
    setAiOpen(true);
    setAiContextLabel(contextLabel);
    setAiMessages(nextHistory);
    setAiError('');

    if (!appState.settings.geminiApiKey?.trim()) {
      setAiLoading(false);
      return;
    }

    setAiLoading(true);

    try {
      const reply = await askGeminiTutor({
        apiKey: appState.settings.geminiApiKey,
        model: appState.settings.geminiModel,
        input: userText,
        previousInteractionId: prevId,
        history: baseHistory,
      });
      if (reqId !== aiRequestIdRef.current) return;
      if (reply.interactionId) {
        setAiInteractionId(reply.interactionId);
      }
      setAiMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-${++msgSeqRef.current}`,
          role: 'model',
          text: reply.text,
          fallbackModel: reply.fellBack ? reply.usedModel : '',
        },
      ]);
    } catch (err) {
      if (reqId !== aiRequestIdRef.current) return;
      setAiError(err.message);
    } finally {
      if (reqId === aiRequestIdRef.current) {
        setAiLoading(false);
      }
    }
  };

  const handleAskAiWithContext = (promptText, label) => {
    sendToAi(promptText, { resetThread: true, contextLabel: label });
  };

  const handleRateCard = (wordId, nextRecord) => {
    setAppState((prev) => {
      const updated = recordStudyActivity(prev, 'vocab', 0);
      return {
        ...updated,
        vocab: {
          ...updated.vocab,
          srs: {
            ...updated.vocab.srs,
            [wordId]: nextRecord,
          },
        },
      };
    });
  };

  const handleDeleteCustomVocab = (wordId) => {
    setAppState((prev) => {
      const nextSrs = { ...(prev.vocab.srs || {}) };
      delete nextSrs[wordId];
      return {
        ...prev,
        vocab: {
          ...prev.vocab,
          customItems: (prev.vocab.customItems || []).filter((w) => w.id !== wordId),
          srs: nextSrs,
        },
      };
    });
  };

  const handleAnswerGrammar = (question, selectedIndex) => {
    const isCorrect = selectedIndex === question.correctIndex;
    setAppState((prev) => {
      const updated = recordStudyActivity(prev, 'grammar', 0);
      const prevMistakes = updated.grammar.mistakeIds || [];
      const nextMistakes = !isCorrect
        ? prevMistakes.includes(question.id)
          ? prevMistakes
          : [...prevMistakes, question.id]
        : prevMistakes;

      return {
        ...updated,
        grammar: {
          ...updated.grammar,
          answers: {
            ...updated.grammar.answers,
            [question.id]: {
              selectedIndex,
              isCorrect,
              answeredAt: Date.now(),
            },
          },
          mistakeIds: nextMistakes,
        },
      };
    });
  };

  const handleImportGrammar = (newQuestions) => {
    setAppState((prev) => ({
      ...prev,
      grammar: {
        ...prev.grammar,
        customQuestions: [...(prev.grammar.customQuestions || []), ...newQuestions],
      },
    }));
  };

  const handleDeleteCustomGrammar = (questionId) => {
    setAppState((prev) => {
      const nextAnswers = { ...(prev.grammar.answers || {}) };
      delete nextAnswers[questionId];
      return {
        ...prev,
        grammar: {
          ...prev.grammar,
          customQuestions: (prev.grammar.customQuestions || []).filter((q) => q.id !== questionId),
          answers: nextAnswers,
          mistakeIds: (prev.grammar.mistakeIds || []).filter((id) => id !== questionId),
        },
      };
    });
  };

  const handleRemoveMistake = (questionId) => {
    setAppState((prev) => ({
      ...prev,
      grammar: {
        ...prev.grammar,
        mistakeIds: (prev.grammar.mistakeIds || []).filter((id) => id !== questionId),
      },
    }));
  };

  const handleRegisterSessionAudio = (urlMap) => {
    setSessionAudioUrls((prev) => ({ ...prev, ...urlMap }));
  };

  const handleDeleteCustomListening = (itemId) => {
    setSessionAudioUrls((prev) => {
      const url = prev[itemId];
      if (typeof url === 'string' && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    setAppState((prev) => ({
      ...prev,
      listening: {
        ...prev.listening,
        customItems: (prev.listening.customItems || []).filter((x) => x.id !== itemId),
        completedIds: (prev.listening.completedIds || []).filter((id) => id !== itemId),
      },
    }));
  };

  const handleSaveFlashcardFromAi = ({ word, meaning, example }) => {
    const normalizedWord = String(word || '').toLowerCase().trim();
    if (!normalizedWord) return;
    if (allVocab.some((w) => String(w.word || '').toLowerCase().trim() === normalizedWord)) {
      return;
    }
    const newCard = {
      id: `ai-fc-${Date.now()}`,
      week: appState.currentWeek || 1,
      word,
      ipa: '/.../',
      pos: 'n/v',
      meaning,
      example,
      exampleVi: '',
      isCustom: true,
    };
    setAppState((prev) => ({
      ...prev,
      vocab: {
        ...prev.vocab,
        customItems: [...(prev.vocab.customItems || []), newCard],
      },
    }));
  };

  const handleSaveNotebook = (content, label) => {
    setAppState((prev) => ({
      ...prev,
      notebook: [
        { id: `note-${Date.now()}`, label, content, createdAt: Date.now() },
        ...(prev.notebook || []),
      ],
    }));
  };

  const mistakeCount = (appState.grammar.mistakeIds || []).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">TOEIC 350</div>
            <div className="text-[11px] font-medium text-slate-500">Lộ trình 12 tuần</div>
          </div>
        </div>

        <nav aria-label="Điều hướng chính" className="flex-1 space-y-1 p-3">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </span>
                {tab.id === 'grammar' && mistakeCount > 0 && (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                    {mistakeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95"
          >
            <Sparkles className="h-4 w-4" />
            {aiOpen ? 'Ẩn Gia sư AI' : 'Hỏi Gia sư AI'}
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper (shifts left on desktop when AI Drawer is open so content is never covered) */}
      <div
        className={`flex min-h-screen flex-col transition-all duration-300 lg:pl-60 ${
          aiOpen ? 'lg:pr-[360px] xl:pr-[400px]' : ''
        }`}
      >
        {/* Top Mobile/Tablet Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <GraduationCap className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">TOEIC 350</div>
              <div className="text-[11px] text-slate-500">Tuần {appState.currentWeek}/12</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm"
          >
            <Sparkles className="h-3.5 w-3.5" /> Gia sư AI
          </button>
        </header>

        {/* Desktop Compact Top Bar */}
        <header className="sticky top-0 z-20 hidden items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:flex lg:px-6">
          <div className="min-w-0 truncate text-sm font-semibold text-slate-700">
            {TABS.find((t) => t.id === activeTab)?.label} — Mục tiêu 0 → 350 TOEIC (Nghe & Đọc)
          </div>
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiOpen ? 'Đóng Gia sư AI' : 'Mở Hỏi Gia sư AI'}
          </button>
        </header>

        {/* Study Workspace */}
        <main ref={mainAreaRef} className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-28 lg:px-6 lg:pb-8">
          {storageWarning && (
            <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 shadow-sm sm:text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Bộ nhớ trình duyệt (localStorage) sắp đầy. Hãy vào Cài đặt xuất file sao lưu và xóa bớt ghi chú/đề cũ nếu cần.
              </span>
            </div>
          )}

          {shareKeyNotice && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-sm">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <span>
                  Đã tự động cài đặt Gemini API Key từ link chia sẻ! Bạn có thể bấm &quot;Hỏi Gia sư AI&quot; để dùng ngay.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShareKeyNotice(false)}
                aria-label="Đóng thông báo"
                className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <Dashboard
              appState={appState}
              onNavigate={setActiveTab}
              onSelectWeek={(week) => setAppState((prev) => ({ ...prev, currentWeek: week }))}
              onLogMinutes={(area, mins) =>
                setAppState((prev) => recordStudyActivity(prev, area, mins))
              }
              onUpdateReminder={(patch) =>
                setAppState((prev) => ({
                  ...prev,
                  reminder: { ...prev.reminder, ...patch },
                }))
              }
              onSendNotification={sendStudyNotification}
              totalVocabCount={allVocab.length}
              totalGrammarCount={totalGrammarQuestions}
              totalListeningCount={allListening.length}
            />
          )}

          {activeTab === 'vocab' && (
            <VocabModule
              allVocab={allVocab}
              srsMap={appState.vocab.srs}
              speed={appState.vocab.speed}
              currentWeek={appState.currentWeek}
              onChangeSpeed={(speed) =>
                setAppState((prev) => ({ ...prev, vocab: { ...prev.vocab, speed } }))
              }
              onRateCard={handleRateCard}
              onImportWords={(newWords) =>
                setAppState((prev) => ({
                  ...prev,
                  vocab: {
                    ...prev.vocab,
                    customItems: [...(prev.vocab.customItems || []), ...newWords],
                  },
                }))
              }
              onDeleteWord={handleDeleteCustomVocab}
              onAskAi={handleAskAiWithContext}
            />
          )}

          {activeTab === 'grammar' && (
            <GrammarModule
              grammarState={appState.grammar}
              currentWeek={appState.currentWeek}
              onAnswerQuestion={handleAnswerGrammar}
              onRemoveMistake={handleRemoveMistake}
              onImportQuestions={handleImportGrammar}
              onDeleteQuestion={handleDeleteCustomGrammar}
              onAskAi={handleAskAiWithContext}
            />
          )}

          {activeTab === 'listening' && (
            <ListeningModule
              items={allListening}
              listeningState={appState.listening}
              currentWeek={appState.currentWeek}
              sessionAudioUrls={sessionAudioUrls}
              onRegisterSessionAudio={handleRegisterSessionAudio}
              onUpdatePrefs={(patch) =>
                setAppState((prev) => ({
                  ...prev,
                  listening: { ...prev.listening, ...patch },
                }))
              }
              onMarkCompleted={(itemId) =>
                setAppState((prev) => {
                  const updated = recordStudyActivity(prev, 'listening', 0);
                  const completed = updated.listening.completedIds || [];
                  return {
                    ...updated,
                    listening: {
                      ...updated.listening,
                      completedIds: completed.includes(itemId) ? completed : [...completed, itemId],
                    },
                  };
                })
              }
              onImportListening={(newItems) =>
                setAppState((prev) => ({
                  ...prev,
                  listening: {
                    ...prev.listening,
                    customItems: [...(prev.listening.customItems || []), ...newItems],
                  },
                }))
              }
              onDeleteItem={handleDeleteCustomListening}
              onAskAi={handleAskAiWithContext}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsModule
              appState={appState}
              allSeedData={{ vocab: vocabSeed, grammar: grammarSeed, listening: listeningSeed }}
              onSaveSettings={(patch) =>
                setAppState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, ...patch },
                }))
              }
              onRestoreState={(newState) => setAppState(newState)}
              onResetProgress={() =>
                setAppState((prev) => ({
                  ...getDefaultState(),
                  settings: prev.settings,
                }))
              }
              onDeleteNote={(noteId) =>
                setAppState((prev) => ({
                  ...prev,
                  notebook: (prev.notebook || []).filter((n) => n.id !== noteId),
                }))
              }
            />
          )}
        </main>
      </div>

      {/* Floating Highlight-to-Ask AI Button */}
      <SelectionAskButton
        containerRef={mainAreaRef}
        onAskSelection={handleAskAiWithContext}
      />

      {/* Right Slide-Over AI Tutor Drawer */}
      <AiTutorDrawer
        isOpen={aiOpen}
        onClose={() => setAiOpen(false)}
        messages={aiMessages}
        contextLabel={aiContextLabel}
        isLoading={aiLoading}
        errorMsg={aiError}
        hasApiKey={Boolean(appState.settings.geminiApiKey?.trim())}
        onSendMessage={(txt) => sendToAi(txt, { resetThread: false })}
        onClearChat={() => {
          aiRequestIdRef.current++;
          setAiLoading(false);
          setAiMessages([]);
          setAiInteractionId(null);
          setAiContextLabel('');
          setAiError('');
        }}
        onSaveNotebook={handleSaveNotebook}
        onSaveFlashcard={handleSaveFlashcardFromAi}
        onGoToSettings={() => setActiveTab('settings')}
      />

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Điều hướng di động"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex flex-col items-center justify-center py-2 text-[11px] font-semibold transition ${
                active ? 'text-blue-600' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="mt-0.5">{tab.label}</span>
              {tab.id === 'grammar' && mistakeCount > 0 && (
                <span className="absolute top-1.5 right-3 h-2 w-2 rounded-full bg-rose-500" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
