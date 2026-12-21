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
  Flame,
  Volume2,
  VolumeX,
} from 'lucide-react';
import vocabSeed from './data/vocab.json';
import grammarSeed from './data/grammar.json';
import listeningSeed from './data/listening.json';
import readingSeed from './data/reading.json';
import roadmapData from './data/roadmap.json';
import {
  extractShareSettingsFromHash,
  getActiveStreakCount,
  getDefaultState,
  getStageForWeek,
  getTodayKey,
  loadState,
  recordStudyActivity,
  saveState,
  setBusyDayMode,
  toggleEveningMicroStep,
} from './utils/storage';
import { applyRewardEvent, getLevelInfo } from './utils/gamification';
import { rateCard } from './utils/srs';
import {
  playCelebrateSound,
  playCorrectSound,
  playTapSound,
  playWrongSound,
} from './utils/sound';
import { askGeminiTutor } from './utils/gemini';
import Dashboard from './components/Dashboard';
import VocabModule from './components/VocabModule';
import GrammarModule from './components/GrammarModule';
import ListeningModule from './components/ListeningModule';
import SettingsModule from './components/SettingsModule';
import AiTutorDrawer from './components/AiTutorDrawer';
import SelectionAskButton from './components/SelectionAskButton';
import CelebrationOverlay from './components/CelebrationOverlay';

const TABS = [
  { id: 'dashboard', label: 'Lộ trình', icon: LayoutDashboard },
  { id: 'vocab', label: 'Từ vựng', icon: BookOpen },
  { id: 'grammar', label: 'Đọc & NP', icon: FileText },
  { id: 'listening', label: 'Luyện nghe', icon: Headphones },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
];

export default function App() {
  const [appState, setAppState] = useState(() => loadState());
  const [activeTab, setActiveTab] = useState('dashboard');
  const [grammarSubTabIntent, setGrammarSubTabIntent] = useState(null);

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
  const [confettiKey, setConfettiKey] = useState(0);
  const [rewardToast, setRewardToast] = useState(null);

  const mainAreaRef = useRef(null);
  const appStateRef = useRef(appState);
  appStateRef.current = appState;
  const aiRequestIdRef = useRef(0);
  const msgSeqRef = useRef(0);
  const toastSeqRef = useRef(0);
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

  const activeStage = useMemo(
    () => getStageForWeek(appState.currentWeek, roadmapData.stages, roadmapData.weeks) || roadmapData.stages[0],
    [appState.currentWeek]
  );

  const prevStageIdRef = useRef(activeStage.id);
  useEffect(() => {
    if (prevStageIdRef.current !== activeStage.id) {
      prevStageIdRef.current = activeStage.id;
      setAiInteractionId(null);
    }
  }, [activeStage.id]);

  // Daily Web Notification schedule check (2 shifts: morning & evening)
  useEffect(() => {
    const checkReminder = () => {
      if (!appState.reminder.enabled) return;
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;

      const now = new Date();
      const today = getTodayKey(now);
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const isBusyToday = Boolean(appState.dailyLog?.[today]?.busyMode);

      const parseHm = (str, fh, fm) => {
        const [th, tm] = String(str || '').split(':').map(Number);
        return (Number.isFinite(th) ? th : fh) * 60 + (Number.isFinite(tm) ? tm : fm);
      };

      const morningEnabled = appState.reminder.morningEnabled !== false;
      const eveningEnabled = appState.reminder.eveningEnabled !== false;
      const morningTarget = parseHm(appState.reminder.morningTime || '05:30', 5, 30);
      const eveningTarget = parseHm(appState.reminder.eveningTime || appState.reminder.time || '20:00', 20, 0);

      // Morning shift window (3 hours from configured time)
      if (
        morningEnabled &&
        appState.reminder.lastNotifiedMorning !== today &&
        nowMins >= morningTarget &&
        nowMins < morningTarget + 180
      ) {
        sendStudyNotification(
          'Ca sáng TOEIC (30 phút)',
          isBusyToday
            ? 'Ngày bận: chỉ cần 15 phút ôn Từ vựng SRS để giữ chuỗi hôm nay!'
            : 'Đến giờ Ca sáng rồi: 15p Từ vựng SRS + 15p Nghe lại / Shadowing!'
        );
        setAppState((prev) => ({
          ...prev,
          reminder: { ...prev.reminder, lastNotifiedMorning: today },
        }));
      }

      // Evening shift (skip automatically when Busy Day mode is enabled)
      if (
        eveningEnabled &&
        !isBusyToday &&
        appState.reminder.lastNotifiedEvening !== today &&
        appState.reminder.lastNotifiedDate !== today &&
        nowMins >= eveningTarget &&
        nowMins < eveningTarget + 180
      ) {
        sendStudyNotification(
          'Ca tối TOEIC (60 phút)',
          'Đến giờ Ca tối rồi! Vào làm bài theo lịch thứ hôm nay nhé.'
        );
        setAppState((prev) => ({
          ...prev,
          reminder: {
            ...prev.reminder,
            lastNotifiedEvening: today,
            lastNotifiedDate: today,
          },
        }));
      }
    };

    checkReminder();
    const id = setInterval(checkReminder, 30000);
    return () => clearInterval(id);
  }, [
    appState.reminder.enabled,
    appState.reminder.morningEnabled,
    appState.reminder.morningTime,
    appState.reminder.eveningEnabled,
    appState.reminder.eveningTime,
    appState.reminder.time,
    appState.reminder.lastNotifiedMorning,
    appState.reminder.lastNotifiedEvening,
    appState.reminder.lastNotifiedDate,
    appState.dailyLog,
  ]);

  const allVocab = useMemo(
    () => [...vocabSeed, ...(appState.vocab.customItems || [])],
    [appState.vocab.customItems]
  );

  const allListening = useMemo(
    () => [...listeningSeed, ...(appState.listening.customItems || [])],
    [appState.listening.customItems]
  );

  const allReading = useMemo(
    () => [...readingSeed, ...(appState.reading?.customPassages || [])],
    [appState.reading?.customPassages]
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
        stageId: activeStage.id,
        week: appState.currentWeek,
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

  const triggerRewardEffects = (summary, soundEnabled) => {
    if (!summary) return;
    if (summary.playSound === 'celebrate') {
      playCelebrateSound(soundEnabled);
    } else if (summary.playSound === 'correct') {
      playCorrectSound(soundEnabled, summary.combo || 1);
    } else if (summary.playSound === 'wrong') {
      playWrongSound(soundEnabled);
    } else if (summary.playSound === 'tap') {
      playTapSound(soundEnabled);
    }

    if (summary.triggerConfetti) {
      setConfettiKey((k) => k + 1);
    }

    // Show concise toast for notable milestones (prioritize biggest celebration)
    let toastPayload = null;
    if (summary.leveledUp) {
      toastPayload = {
        kind: 'level',
        title: `Lên cấp Lv.${summary.newLevelInfo.level}!`,
        subtitle: `${summary.newLevelInfo.title} • +${summary.xpGained} XP`,
      };
    } else if (summary.allQuestsJustCompleted) {
      toastPayload = {
        kind: 'quest',
        title: 'Hoàn thành 3/3 nhiệm vụ hôm nay!',
        subtitle: `Nhận thưởng trọn ngày (+${summary.xpGained} XP)`,
      };
    } else if (summary.newBadges?.length > 0) {
      const badge = summary.newBadges[0];
      toastPayload = {
        kind: 'badge',
        title: `Mở khóa huy hiệu: ${badge.title}`,
        subtitle: badge.description,
      };
    } else if (summary.completedQuests?.length > 0) {
      const q = summary.completedQuests[0];
      toastPayload = {
        kind: 'quest',
        title: `Xong nhiệm vụ: ${q.label}`,
        subtitle: `Thưởng +${q.xpReward} XP`,
      };
    } else if (summary.comboBonus > 0) {
      toastPayload = {
        kind: 'combo',
        title: `Combo x${summary.combo} liên tiếp!`,
        subtitle: `Thưởng nóng +${summary.comboBonus} XP`,
      };
    }

    if (toastPayload) {
      setRewardToast({ id: ++toastSeqRef.current, ...toastPayload });
    }
  };

  const commitStateAndRewards = (updaterFn, rewardEvent) => {
    const baseState = updaterFn(appStateRef.current);
    if (!rewardEvent) {
      appStateRef.current = baseState;
      setAppState(baseState);
      return null;
    }
    const { nextState, rewardSummary } = applyRewardEvent(baseState, rewardEvent);
    appStateRef.current = nextState;
    setAppState(nextState);
    triggerRewardEffects(rewardSummary, nextState.settings?.soundEnabled !== false);
    return rewardSummary;
  };

  const handleRateCard = (wordId, nextRecord, rating = 'good') => {
    commitStateAndRewards(
      (prev) => {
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
      },
      { type: 'vocab_card', itemId: wordId, rating }
    );
  };

  const handleDuoStepOutcome = ({ isCorrect, isRetry, isMatchPairs }) => {
    return commitStateAndRewards(
      (prev) => recordStudyActivity(prev, 'vocab', 0),
      { type: 'vocab_duo_step', isCorrect, isRetry, isMatchPairs }
    );
  };

  const handleDuoLessonComplete = (wordResults, { accuracy }) => {
    const summary = commitStateAndRewards(
      (prev) => {
        const updated = recordStudyActivity(prev, 'vocab', 2);
        const nextSrs = { ...(updated.vocab.srs || {}) };
        for (const entry of wordResults || []) {
          if (!entry?.wordId) continue;
          nextSrs[entry.wordId] = rateCard(nextSrs[entry.wordId], entry.rating);
        }
        return {
          ...updated,
          vocab: {
            ...updated.vocab,
            srs: nextSrs,
          },
        };
      },
      { type: 'vocab_duo_complete', accuracy }
    );
    return summary?.xpGained || 0;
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
    commitStateAndRewards(
      (prev) => {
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
      },
      { type: 'grammar_answer', itemId: question.id, isCorrect }
    );
  };

  const handleListeningCheck = (itemId, accuracy) => {
    commitStateAndRewards(
      (prev) => {
        const updated = recordStudyActivity(prev, 'listening', 0);
        if (accuracy < 80) return updated;
        const completed = updated.listening.completedIds || [];
        return {
          ...updated,
          listening: {
            ...updated.listening,
            completedIds: completed.includes(itemId) ? completed : [...completed, itemId],
          },
        };
      },
      { type: 'listening_complete', itemId, accuracy }
    );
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

  const handleNavigate = (tabId, options = {}) => {
    setActiveTab(tabId);
    if (tabId === 'grammar' && options?.subTab) {
      setGrammarSubTabIntent({ subTab: options.subTab, sundayDrill: Boolean(options.sundayDrill) });
    }
  };

  const handleToggleIpaMastered = (ipaId) => {
    setAppState((prev) => {
      const updated = recordStudyActivity(prev, 'vocab', 0);
      const currentList = Array.isArray(updated.vocab?.masteredIpaIds) ? updated.vocab.masteredIpaIds : [];
      const exists = currentList.includes(ipaId);
      const nextList = exists ? currentList.filter((id) => id !== ipaId) : [...currentList, ipaId];
      return {
        ...updated,
        vocab: {
          ...updated.vocab,
          masteredIpaIds: nextList,
        },
      };
    });
  };

  const handleTagMistake = (questionId, reasonId) => {
    setAppState((prev) => {
      const nextTags = { ...(prev.grammar?.mistakeTags || {}) };
      if (!reasonId) {
        delete nextTags[questionId];
      } else {
        nextTags[questionId] = reasonId;
      }
      return {
        ...prev,
        grammar: {
          ...prev.grammar,
          mistakeTags: nextTags,
        },
      };
    });
  };

  const handleDeleteCustomGrammar = (questionId) => {
    setAppState((prev) => {
      const nextAnswers = { ...(prev.grammar.answers || {}) };
      delete nextAnswers[questionId];
      const nextTags = { ...(prev.grammar.mistakeTags || {}) };
      delete nextTags[questionId];
      return {
        ...prev,
        grammar: {
          ...prev.grammar,
          customQuestions: (prev.grammar.customQuestions || []).filter((q) => q.id !== questionId),
          answers: nextAnswers,
          mistakeIds: (prev.grammar.mistakeIds || []).filter((id) => id !== questionId),
          mistakeTags: nextTags,
        },
      };
    });
  };

  const handleRemoveMistake = (questionId) => {
    setAppState((prev) => {
      const nextTags = { ...(prev.grammar.mistakeTags || {}) };
      delete nextTags[questionId];
      return {
        ...prev,
        grammar: {
          ...prev.grammar,
          mistakeIds: (prev.grammar.mistakeIds || []).filter((id) => id !== questionId),
          mistakeTags: nextTags,
        },
      };
    });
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

  const handleQuickAddVocabCard = (card) => {
    const normalizedWord = String(card?.word || '').toLowerCase().trim();
    if (!normalizedWord) return;
    if (allVocab.some((w) => String(w.word || '').toLowerCase().trim() === normalizedWord)) {
      return;
    }
    const newCard = {
      id: `quick-fc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      week: card.week || appState.currentWeek || 1,
      word: String(card.word).trim(),
      ipa: String(card.ipa || '').trim() || '/.../',
      pos: String(card.pos || 'n/v').trim(),
      meaning: String(card.meaning || '').trim() || normalizedWord,
      example: String(card.example || `We use "${card.word}" in practice.`).trim(),
      exampleVi: String(card.exampleVi || '').trim(),
      collocation: String(card.collocation || '').trim(),
      paraphrase: String(card.paraphrase || '').trim(),
      stage: card.stage || activeStage.id,
      tag: card.tag === 'et-telecom' ? 'et-telecom' : 'toeic',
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

  const handleAnswerReading = (question, selectedIndex) => {
    const isCorrect = selectedIndex === question.correctIndex;
    commitStateAndRewards(
      (prev) => {
        const updated = recordStudyActivity(prev, 'grammar', 0);
        return {
          ...updated,
          reading: {
            ...(updated.reading || { answers: {}, customPassages: [] }),
            answers: {
              ...(updated.reading?.answers || {}),
              [question.id]: {
                selectedIndex,
                isCorrect,
                answeredAt: Date.now(),
              },
            },
          },
        };
      },
      { type: 'reading_answer', itemId: question.id, isCorrect }
    );
  };

  const handleImportReading = (newPassages) => {
    setAppState((prev) => ({
      ...prev,
      reading: {
        ...(prev.reading || { answers: {}, customPassages: [] }),
        customPassages: [...(prev.reading?.customPassages || []), ...newPassages],
      },
    }));
  };

  const handleDeleteReading = (passageId) => {
    setAppState((prev) => ({
      ...prev,
      reading: {
        ...(prev.reading || { answers: {}, customPassages: [] }),
        customPassages: (prev.reading?.customPassages || []).filter((p) => p.id !== passageId),
      },
    }));
  };

  const handleCompleteQuickCheck = (checkResult) => {
    const mins = Math.max(1, Math.round((checkResult?.durationSec || 60) / 60));
    commitStateAndRewards(
      (prev) => {
        const updated = recordStudyActivity(prev, 'grammar', mins);
        const prevList = Array.isArray(updated.quickChecks?.history) ? updated.quickChecks.history : [];
        return {
          ...updated,
          quickChecks: {
            history: [checkResult, ...prevList].slice(0, 20),
          },
        };
      },
      {
        type: 'quick_check_complete',
        accuracyPct: checkResult?.accuracyPct || 0,
        improved: checkResult?.deltaPct !== null && Number(checkResult?.deltaPct) > 0,
      }
    );
  };

  const handleSaveFlashcardFromAi = ({ word, meaning, example, collocation = '', tag = 'toeic' }) => {
    handleQuickAddVocabCard({
      word,
      meaning,
      example,
      collocation,
      tag,
      week: appState.currentWeek || 1,
      stage: activeStage.id,
    });
  };

  const handleCompleteStageExam = (stageId, examResult) => {
    const durationMins = Math.max(1, Math.round((examResult?.durationSec || 60) / 60));
    commitStateAndRewards(
      (prev) => {
        const updated = recordStudyActivity(prev, 'grammar', durationMins);
        const prevHistory = updated.stageExams?.history || {};
        const prevList = Array.isArray(prevHistory[stageId]) ? prevHistory[stageId] : [];
        return {
          ...updated,
          stageExams: {
            history: {
              ...prevHistory,
              [stageId]: [examResult, ...prevList].slice(0, 10),
            },
          },
        };
      },
      { type: 'stage_exam_complete', stageId, passed: Boolean(examResult?.passed) }
    );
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
  const displayStreak = getActiveStreakCount(appState.streak, getTodayKey());
  const levelInfo = getLevelInfo(appState.gamification?.xp || 0);
  const soundEnabled = appState.settings.soundEnabled !== false;
  const toggleSound = () => {
    setAppState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        soundEnabled: !(prev.settings.soundEnabled !== false),
      },
    }));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">TOEIC 0→800</div>
            <div className="text-[11px] font-medium text-slate-500">Lộ trình ĐTVT 2028</div>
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
        <header className="safe-top sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3.5 py-2.5 backdrop-blur lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-slate-900">TOEIC 0→800</div>
              <div className="text-[11px] font-semibold text-indigo-600">
                Lv.{levelInfo.level} • {levelInfo.xp} XP
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className="inline-flex items-center gap-0.5 rounded-xl bg-amber-50 px-2 py-1.5 text-xs font-bold text-amber-700 ring-1 ring-amber-200"
              title="Chuỗi ngày học liên tiếp"
            >
              <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              {displayStreak}
            </span>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAiOpen((o) => !o)}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-indigo-600 px-2.5 text-xs font-semibold text-white shadow-sm"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> AI
            </button>
          </div>
        </header>

        {/* Desktop Compact Top Bar */}
        <header className="sticky top-0 z-20 hidden items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:flex lg:px-6">
          <div className="min-w-0 truncate text-sm font-semibold text-slate-700">
            {TABS.find((t) => t.id === activeTab)?.label} — {activeStage.shortLabel}: {activeStage.scoreGoal} (Mục tiêu 800 &amp; ĐTVT 2028)
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700">
              Lv.{levelInfo.level} • {levelInfo.xp} XP
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-700 ring-1 ring-amber-200"
              title="Chuỗi ngày học liên tiếp"
            >
              <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              {displayStreak} ngày
            </span>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
              title={soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAiOpen((o) => !o)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {aiOpen ? 'Đóng Gia sư AI' : 'Mở Hỏi Gia sư AI'}
            </button>
          </div>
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
              allVocab={allVocab}
              onNavigate={handleNavigate}
              onSelectWeek={(week) => setAppState((prev) => ({ ...prev, currentWeek: week }))}
              onLogMinutes={(area, mins) =>
                setAppState((prev) => recordStudyActivity(prev, area, mins))
              }
              onToggleBusyMode={(busy) =>
                setAppState((prev) => setBusyDayMode(prev, busy))
              }
              onToggleMicroStep={(stepId) =>
                setAppState((prev) => toggleEveningMicroStep(prev, stepId))
              }
              onQuickAddVocab={handleQuickAddVocabCard}
              onUpdateReminder={(patch) =>
                setAppState((prev) => ({
                  ...prev,
                  reminder: { ...prev.reminder, ...patch },
                }))
              }
              onSendNotification={sendStudyNotification}
              onCompleteStageExam={handleCompleteStageExam}
              onCompleteQuickCheck={handleCompleteQuickCheck}
              onAskAi={handleAskAiWithContext}
              totalVocabCount={allVocab.length}
              totalGrammarCount={totalGrammarQuestions}
              totalListeningCount={allListening.length}
            />
          )}

          {activeTab === 'vocab' && (
            <VocabModule
              allVocab={allVocab}
              srsMap={appState.vocab.srs}
              masteredIpaIds={appState.vocab.masteredIpaIds || []}
              speed={appState.vocab.speed}
              autoPlayAudio={appState.vocab.autoPlayAudio !== false}
              soundEnabled={soundEnabled}
              combo={appState.gamification?.combo || 0}
              currentWeek={appState.currentWeek}
              onChangeSpeed={(speed) =>
                setAppState((prev) => ({ ...prev, vocab: { ...prev.vocab, speed } }))
              }
              onToggleAutoPlay={() =>
                setAppState((prev) => ({
                  ...prev,
                  vocab: {
                    ...prev.vocab,
                    autoPlayAudio: !(prev.vocab.autoPlayAudio !== false),
                  },
                }))
              }
              onToggleIpaMastered={handleToggleIpaMastered}
              onRateCard={handleRateCard}
              onDuoStepOutcome={handleDuoStepOutcome}
              onDuoLessonComplete={handleDuoLessonComplete}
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
              onGoDashboard={() => setActiveTab('dashboard')}
            />
          )}

          {activeTab === 'grammar' && (
            <GrammarModule
              grammarState={appState.grammar}
              readingPassages={allReading}
              readingAnswers={appState.reading?.answers || {}}
              currentWeek={appState.currentWeek}
              soundEnabled={soundEnabled}
              subTabIntent={grammarSubTabIntent}
              onClearSubTabIntent={() => setGrammarSubTabIntent(null)}
              onAnswerQuestion={handleAnswerGrammar}
              onAnswerReading={handleAnswerReading}
              onImportReading={handleImportReading}
              onDeleteReading={handleDeleteReading}
              onSaveParaphraseCard={handleQuickAddVocabCard}
              onTagMistake={handleTagMistake}
              onRemoveMistake={handleRemoveMistake}
              onImportQuestions={handleImportGrammar}
              onDeleteQuestion={handleDeleteCustomGrammar}
              onAskAi={handleAskAiWithContext}
              onNavigateVocab={() => setActiveTab('vocab')}
            />
          )}

          {activeTab === 'listening' && (
            <ListeningModule
              items={allListening}
              listeningState={appState.listening}
              currentWeek={appState.currentWeek}
              soundEnabled={soundEnabled}
              sessionAudioUrls={sessionAudioUrls}
              onRegisterSessionAudio={handleRegisterSessionAudio}
              onUpdatePrefs={(patch) =>
                setAppState((prev) => ({
                  ...prev,
                  listening: { ...prev.listening, ...patch },
                }))
              }
              onMarkCompleted={handleListeningCheck}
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
              allSeedData={{
                vocab: vocabSeed,
                grammar: grammarSeed,
                listening: listeningSeed,
                reading: readingSeed,
              }}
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
        activeStage={activeStage}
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

      {/* Celebration Confetti & Reward Toast */}
      <CelebrationOverlay
        confettiKey={confettiKey}
        toast={rewardToast}
        onDismissToast={() => setRewardToast(null)}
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
