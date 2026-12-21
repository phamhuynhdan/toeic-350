import React, { useEffect, useState } from 'react';
import {
  Flame,
  Target,
  Clock,
  Calendar,
  Bell,
  Download,
  CheckCircle2,
  ArrowRight,
  Plus,
  BookOpen,
  FileText,
  Headphones,
  Trophy,
  Star,
  Sparkles,
  Crown,
  Award,
  ShieldCheck,
  Lock,
  Sun,
  Moon,
  Coffee,
  ClipboardCheck,
  Shield,
  Copy,
  Check,
  Zap,
  Cpu,
  Volume2,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import roadmapData from '../data/roadmap.json';
import dtvtBitesData from '../data/dtvtBites.json';
import PwaInstallCard from './PwaInstallCard';
import StageExamPanel from './StageExamPanel';
import QuickCheckPanel from './QuickCheckPanel';
import { downloadICS } from '../utils/ics';
import {
  BADGES,
  DAILY_ALL_BONUS_XP,
  getLevelInfo,
  getTodayQuestState,
} from '../utils/gamification';
import {
  buildWeeklySummaryText,
  calculateEstimatedScore,
  copyTextToClipboard,
  getActiveStreakCount,
  getStageForWeek,
  getTodayKey,
} from '../utils/storage';
import { getStageExam, getStageExamStats } from '../utils/stageExam';
import { speakText } from '../utils/speech';

const BADGE_ICONS = {
  sparkles: Sparkles,
  flame: Flame,
  crown: Crown,
  star: Star,
  book: BookOpen,
  award: Award,
  shield: ShieldCheck,
  headphones: Headphones,
};

const AREA_ICONS = {
  vocab: BookOpen,
  grammar: FileText,
  listening: Headphones,
};

const STAGE_STYLES = {
  blue: {
    badge: 'bg-blue-100 text-blue-700',
    border: 'border-blue-200 bg-blue-50/50',
    accentBorder: 'border-blue-600',
    tabText: 'text-blue-700',
  },
  indigo: {
    badge: 'bg-indigo-100 text-indigo-700',
    border: 'border-indigo-200 bg-indigo-50/50',
    accentBorder: 'border-indigo-600',
    tabText: 'text-indigo-700',
  },
  violet: {
    badge: 'bg-violet-100 text-violet-700',
    border: 'border-violet-200 bg-violet-50/50',
    accentBorder: 'border-violet-600',
    tabText: 'text-violet-700',
  },
  emerald: {
    badge: 'bg-emerald-100 text-emerald-700',
    border: 'border-emerald-200 bg-emerald-50/50',
    accentBorder: 'border-emerald-600',
    tabText: 'text-emerald-700',
  },
  amber: {
    badge: 'bg-amber-100 text-amber-800',
    border: 'border-amber-200 bg-amber-50/60',
    accentBorder: 'border-amber-600',
    tabText: 'text-amber-800',
  },
};

const WEEKLY_EVENING_SCHEDULE = [
  { day: 1, short: 'T2', label: 'Thứ 2', area: 'grammar', title: 'Ngữ pháp / Reading + Sổ lỗi sai', desc: 'Học cấu trúc trọng tâm, giải câu Part 5/6/7 và dọn câu sai.' },
  { day: 2, short: 'T3', label: 'Thứ 3', area: 'listening', title: 'Nghe chuyên sâu (Dictation + Shadowing)', desc: 'Nghe chép chính tả bắt nối âm và nhại lại câu chuẩn tốc độ 1.0x.' },
  { day: 3, short: 'T4', label: 'Thứ 4', area: 'grammar', title: 'Ngữ pháp / Reading + Sổ lỗi sai', desc: 'Luyện tốc độ đọc và ghi chú nguyên nhân các câu hay nhầm.' },
  { day: 4, short: 'T5', label: 'Thứ 5', area: 'listening', title: 'Nghe chuyên sâu (Dictation + Shadowing)', desc: 'Luyện phản xạ hỏi-đáp Part 2 và hội thoại ngắn / Paraphrase.' },
  { day: 5, short: 'T6', label: 'Thứ 6', area: 'grammar', title: 'Ngữ pháp / Reading + Sổ lỗi sai', desc: 'Củng cố Collocation, từ nối và xử lý sạch Sổ lỗi sai tuần này.' },
  { day: 6, short: 'T7', label: 'Thứ 7', area: 'listening', title: 'Nghe chuyên sâu (Dictation + Shadowing)', desc: 'Nghe tốc độ thực tế 1.0x và ôn lại câu nghe khó trong tuần.' },
  { day: 0, short: 'CN', label: 'Chủ nhật', area: 'vocab', title: 'Tổng ôn lỗi sai & Từ vựng tuần', desc: 'Rà toàn bộ thẻ SRS đến hạn, làm lại Sổ lỗi sai và nghỉ nhẹ.' },
];

function getEveningPlanForDay(dayOfWeek, stageId) {
  const base = WEEKLY_EVENING_SCHEDULE.find((item) => item.day === dayOfWeek) || WEEKLY_EVENING_SCHEDULE[0];
  if (dayOfWeek === 0 && stageId === 'stage-4') {
    return {
      ...base,
      area: 'grammar',
      title: 'Full Test 120 phút & Chữa đề',
      desc: 'Giai đoạn luyện đề 700→800+: làm đề áp lực thời gian thật và phân loại kỹ từng lỗi sai.',
      targetMinutes: 120,
    };
  }
  return { ...base, targetMinutes: 60 };
}

function getEveningMicroSteps(dayOfWeek, stageId) {
  if (dayOfWeek === 0) {
    return stageId === 'stage-4'
      ? [
          { id: 'warmup', label: 'Khởi động (5p)', desc: 'Xem lại 3 lỗi sai cũ dễ nhầm nhất', tab: 'grammar', opts: { subTab: 'mistakes' } },
          { id: 'block1', label: 'Phiên 1 (60p)', desc: 'Luyện đề Part 5–6–7 (bấm giờ Reading)', tab: 'grammar', opts: { subTab: 'reading' } },
          { id: 'block2', label: 'Phiên 2 (60p)', desc: 'Chữa sâu đề & Tổng ôn Sổ lỗi sai', tab: 'grammar', opts: { subTab: 'mistakes', sundayDrill: true } },
        ]
      : [
          { id: 'warmup', label: 'Khởi động (5p)', desc: 'Làm nhanh vài thẻ từ vựng dễ lấy đà', tab: 'vocab' },
          { id: 'block1', label: 'Phiên 1 (25p)', desc: 'Tổng ôn Sổ lỗi sai Chủ nhật', tab: 'grammar', opts: { subTab: 'mistakes', sundayDrill: true } },
          { id: 'block2', label: 'Phiên 2 (30p)', desc: 'Đổi gió: Kiểm tra nhanh 10p & Quét SRS tuần', tab: 'vocab' },
        ];
  }
  if ([2, 4, 6].includes(dayOfWeek)) {
    return [
      { id: 'warmup', label: 'Khởi động (5p)', desc: 'Nghe lại 1 câu quen để làm nóng tai', tab: 'listening' },
      { id: 'block1', label: 'Phiên 1 (25p)', desc: 'Chép chính tả (Dictation) bắt nối âm', tab: 'listening' },
      { id: 'block2', label: 'Phiên 2 (30p)', desc: 'Đổi dạng: Đọc nhại Shadowing & Part 3–4', tab: 'listening' },
    ];
  }
  return [
    { id: 'warmup', label: 'Khởi động (5p)', desc: 'Giải 2 câu ngữ pháp dễ lấy đà tự tin', tab: 'grammar', opts: { subTab: 'lessons' } },
    { id: 'block1', label: 'Phiên 1 (25p)', desc: 'Ngữ pháp Part 5 & Xử lý Sổ lỗi sai', tab: 'grammar', opts: { subTab: 'lessons' } },
    { id: 'block2', label: 'Phiên 2 (30p)', desc: 'Đổi dạng: Bài đọc ngắn Part 6–7 / Datasheet', tab: 'grammar', opts: { subTab: 'reading' } },
  ];
}

export default function Dashboard({
  appState,
  allVocab = [],
  onNavigate,
  onSelectWeek,
  onLogMinutes,
  onToggleBusyMode,
  onToggleMicroStep,
  onQuickAddVocab,
  onUpdateReminder,
  onSendNotification,
  onCompleteStageExam,
  onCompleteQuickCheck,
  onAskAi,
  totalVocabCount,
  totalGrammarCount,
  totalListeningCount,
}) {
  const [notifMsg, setNotifMsg] = useState('');
  const [activeExamStageId, setActiveExamStageId] = useState(null);
  const [showQuickCheck, setShowQuickCheck] = useState(false);
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [biteOffset, setBiteOffset] = useState(0);
  const [savedBiteTerms, setSavedBiteTerms] = useState({});

  const todayKey = getTodayKey();
  const displayStreak = getActiveStreakCount(appState.streak, todayKey);
  const todayLog = appState.dailyLog[todayKey] || {
    vocabMinutes: 0,
    grammarMinutes: 0,
    listeningMinutes: 0,
    busyMode: false,
  };
  const isBusyDay = Boolean(todayLog.busyMode);

  const areaMinutes = {
    vocab: todayLog.vocabMinutes || 0,
    grammar: todayLog.grammarMinutes || 0,
    listening: todayLog.listeningMinutes || 0,
  };

  const activeStage = getStageForWeek(appState.currentWeek, roadmapData.stages, roadmapData.weeks) || roadmapData.stages[0];
  const [viewingStageId, setViewingStageId] = useState(activeStage.id);

  useEffect(() => {
    setViewingStageId(activeStage.id);
  }, [activeStage.id]);

  const viewingStage = roadmapData.stages.find((s) => s.id === viewingStageId) || activeStage;
  const activeWeekInfo =
    roadmapData.weeks.find((w) => w.week === appState.currentWeek) || roadmapData.weeks[0];

  const todayDayOfWeek = new Date().getDay();
  const eveningPlan = getEveningPlanForDay(todayDayOfWeek, activeStage.id);
  const eveningMicroSteps = getEveningMicroSteps(todayDayOfWeek, activeStage.id);
  const completedEveningSteps = Array.isArray(todayLog.eveningSteps) ? todayLog.eveningSteps : [];
  const eveningStepDoneCount = eveningMicroSteps.filter((s) => completedEveningSteps.includes(s.id)).length;

  const freezesRemaining = Number.isFinite(Number(appState.streak?.freezesRemaining))
    ? Number(appState.streak.freezesRemaining)
    : 2;
  const frozenDates = Array.isArray(appState.streak?.frozenDates) ? appState.streak.frozenDates : [];
  const yesterdayDt = new Date();
  yesterdayDt.setDate(yesterdayDt.getDate() - 1);
  const wasSavedByFreezeYesterday = frozenDates.includes(getTodayKey(yesterdayDt));

  const quickCheckHistory = Array.isArray(appState.quickChecks?.history) ? appState.quickChecks.history : [];
  const latestQuickCheck = quickCheckHistory[0] || null;
  const prevQuickCheck = quickCheckHistory[1] || null;
  const daysSinceQuickCheck = latestQuickCheck?.takenAt
    ? Math.floor((Date.now() - Number(latestQuickCheck.takenAt)) / 86400000)
    : null;
  const isQuickCheckDue = daysSinceQuickCheck === null || daysSinceQuickCheck >= 14;

  const totalMasteredVocab = Object.values(appState.vocab?.srs || {}).filter(
    (r) => r?.status === 'mastered'
  ).length;

  const biteIdx = ((appState.currentWeek - 1 + biteOffset) % dtvtBitesData.length + dtvtBitesData.length) % dtvtBitesData.length;
  const activeBite = dtvtBitesData[biteIdx] || dtvtBitesData[0];

  const handleCopyWeeklySummary = async () => {
    const text = buildWeeklySummaryText(appState, {
      activeStage,
      estimatedScore,
      totalMasteredVocab,
    });
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setSummaryCopied(true);
      setTimeout(() => setSummaryCopied(false), 2500);
    }
  };

  const existingWordSet = new Set(
    allVocab.map((w) => String(w?.word || '').toLowerCase().trim()).filter(Boolean)
  );

  const handleSaveBiteTerm = (term) => {
    const key = String(term.word || '').toLowerCase().trim();
    if (savedBiteTerms[term.word] || existingWordSet.has(key)) return;
    onQuickAddVocab?.({
      word: term.word,
      ipa: term.ipa,
      pos: term.pos,
      meaning: term.meaning,
      example: activeBite.sampleEn,
      exampleVi: activeBite.sampleVi,
      week: appState.currentWeek,
      stage: 'stage-5',
      tag: 'et-telecom',
    });
    setSavedBiteTerms((prev) => ({ ...prev, [term.word]: true }));
  };
  const eveningMinutes = areaMinutes[eveningPlan.area] || 0;
  const morningVocabDone = areaMinutes.vocab >= 15;
  const morningListeningDone = areaMinutes.listening >= 15;
  const morningTotalMins = Math.min(15, areaMinutes.vocab) + Math.min(15, areaMinutes.listening);
  const rawTotalMinutes = areaMinutes.vocab + areaMinutes.grammar + areaMinutes.listening;
  const dailyGoalMinutes = isBusyDay ? 15 : 30 + eveningPlan.targetMinutes;
  const completedGoalMinutes = isBusyDay
    ? Math.min(15, areaMinutes.vocab)
    : Math.min(dailyGoalMinutes, rawTotalMinutes);

  const estimatedScore = calculateEstimatedScore(
    appState,
    totalVocabCount,
    totalGrammarCount,
    totalListeningCount
  );

  // Stage-specific score bar so learner isn't discouraged by a distant 800 goal
  const stageGoalScore = activeStage.id === 'stage-5' ? 800 : activeStage.targetScore || 350;
  const stagePercent = Math.min(100, Math.round((estimatedScore / stageGoalScore) * 100));

  const examHistoryMap = appState.stageExams?.history || {};
  const activeStageExam = getStageExam(activeStage.id);
  const activeStageExamStats = getStageExamStats(examHistoryMap, activeStage.id);

  const viewingStageExam = getStageExam(viewingStage.id);
  const viewingStageExamStats = getStageExamStats(examHistoryMap, viewingStage.id);
  const viewingStageWeeks = roadmapData.weeks.filter((w) => w.stageId === viewingStage.id);

  const levelInfo = getLevelInfo(appState.gamification?.xp || 0);
  const questState = getTodayQuestState(appState, todayKey);
  const unlockedBadges = new Set(appState.gamification?.unlockedBadges || []);
  const bestCombo = appState.gamification?.bestCombo || 0;

  const morningTime = appState.reminder.morningTime || '05:30';
  const eveningTime = appState.reminder.eveningTime || appState.reminder.time || '20:00';
  const morningEnabled = appState.reminder.morningEnabled !== false;
  const eveningEnabled = appState.reminder.eveningEnabled !== false;

  const handleToggleNotification = async () => {
    setNotifMsg('');
    if (appState.reminder.enabled) {
      onUpdateReminder({ enabled: false });
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifMsg('Trình duyệt này không hỗ trợ Web Notification. Hãy dùng nút Xuất lịch .ics 2 ca bên dưới nhé.');
      return;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm !== 'granted') {
      setNotifMsg('Bạn đã chặn thông báo trình duyệt. Hãy bật lại quyền thông báo hoặc xuất lịch .ics.');
      return;
    }

    onUpdateReminder({ enabled: true });
    setNotifMsg(`Đã bật nhắc học hằng ngày (Sáng ${morningTime} • Tối ${eveningTime}).`);
  };

  const handleTestNotification = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifMsg('Trình duyệt không hỗ trợ Notification.');
      return;
    }
    if (Notification.permission === 'granted') {
      const ok = await onSendNotification?.(
        'Nhắc học TOEIC (2 ca)',
        `Ca sáng ${morningTime} (30p: 15p SRS + 15p Nghe) • Ca tối ${eveningTime} (${eveningPlan.targetMinutes}p: ${eveningPlan.title})`
      );
      setNotifMsg(
        ok
          ? 'Đã gửi thông báo thử nghiệm!'
          : 'Trình duyệt di động không hỗ trợ bắn thông báo trực tiếp. Hãy dùng nút Xuất lịch .ics bên cạnh nhé.'
      );
    } else {
      setNotifMsg('Hãy bật "Bật Web Notification" trước khi thử.');
    }
  };

  const handleJumpToStage = (stageId) => {
    const firstWeek = roadmapData.weeks.find((w) => w.stageId === stageId);
    if (firstWeek) {
      onSelectWeek(firstWeek.week);
    }
    setActiveExamStageId(null);
  };

  if (showQuickCheck) {
    return (
      <QuickCheckPanel
        allVocab={allVocab}
        stageId={activeStage.id}
        previousResult={latestQuickCheck}
        onComplete={(payload) => onCompleteQuickCheck?.(payload)}
        onClose={() => setShowQuickCheck(false)}
        onAskAi={onAskAi}
      />
    );
  }

  if (activeExamStageId) {
    const examObj = getStageExam(activeExamStageId);
    const examStageIdx = roadmapData.stages.findIndex((s) => s.id === activeExamStageId);
    const examStage = roadmapData.stages[examStageIdx] || activeStage;
    const nextStage = examStageIdx >= 0 ? roadmapData.stages[examStageIdx + 1] || null : null;
    return (
      <StageExamPanel
        exam={examObj}
        stage={examStage}
        nextStage={nextStage}
        onCompleteExam={onCompleteStageExam}
        onGoNextStage={handleJumpToStage}
        onClose={() => setActiveExamStageId(null)}
        onAskAi={onAskAi}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Hero: Stage-focused Score & Streak */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                Lộ trình SV ĐTVT 2028: 0 → 800 TOEIC &amp; Chuyên ngành
              </span>
              <h2 className="mt-2.5 text-xl font-bold text-slate-900 sm:text-2xl">
                {activeStage.id === 'stage-5'
                  ? `Điểm TOEIC hiện tại: ${estimatedScore} • Đang học ĐTVT`
                  : `Ước tính hiện tại: ${estimatedScore} / ${stageGoalScore} điểm (${activeStage.shortLabel})`}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Đang ở <strong className="text-slate-700">Tuần {activeWeekInfo.week}/72</strong> ({activeStage.monthRange}): {activeWeekInfo.title}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3.5 py-2 text-right">
              <div className="text-xs text-slate-500">Mốc {activeStage.shortLabel}</div>
              <div className="text-xl font-bold text-blue-600">{stagePercent}%</div>
            </div>
          </div>

          <div className="mt-4">
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${Math.max(4, stagePercent)}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] font-medium text-slate-400">
              <span>0</span>
              <span className={estimatedScore >= 350 ? 'font-bold text-emerald-600' : ''}>350 (C1)</span>
              <span className={estimatedScore >= 550 ? 'font-bold text-emerald-600' : ''}>550 (C2)</span>
              <span className={estimatedScore >= 700 ? 'font-bold text-emerald-600' : ''}>700 (C3)</span>
              <span className={estimatedScore >= 800 ? 'font-bold text-emerald-600' : ''}>800+ (ĐTVT)</span>
            </div>
          </div>

          {/* Quick Mock Test Trigger for Active Stage */}
          {activeStageExam && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5">
              <div className="text-xs text-indigo-950 sm:text-sm">
                <strong className="inline-flex items-center gap-1.5 text-indigo-900">
                  <ClipboardCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  Thi thử {activeStage.shortLabel}:
                </strong>{' '}
                {activeStageExamStats.bestAttempt ? (
                  <span>
                    Điểm cao nhất{' '}
                    <strong>
                      {activeStageExamStats.bestAttempt.scoreType === 'toeic'
                        ? `${activeStageExamStats.bestAttempt.score} TOEIC`
                        : `${activeStageExamStats.bestAttempt.score}/100`}
                    </strong>{' '}
                    ({activeStageExamStats.hasPassed ? 'Đã đạt' : 'Chưa đạt'})
                  </span>
                ) : (
                  <span className="text-indigo-800/80">Chưa làm — thử đo năng lực thực tế ngay!</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveExamStageId(activeStage.id)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
              >
                Thi thử {activeStage.shortLabel} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Compact Level & XP strip */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white shadow-xs">
                {levelInfo.level}
              </span>
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Lv.{levelInfo.level} • {levelInfo.title}
                </div>
                <div className="text-[11px] font-medium text-slate-500">
                  {levelInfo.isMax
                    ? `${levelInfo.xp} XP (Cấp tối đa)`
                    : `${levelInfo.xp} / ${levelInfo.nextLevelXp} XP`}
                </div>
              </div>
            </div>
            <div className="flex w-full items-center gap-2.5 sm:w-auto">
              {bestCombo >= 2 && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-700">
                  <Flame className="h-3 w-3" aria-hidden="true" /> Best x{bestCombo}
                </span>
              )}
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 sm:w-32 sm:flex-none">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                  style={{ width: `${Math.max(4, levelInfo.progressPct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-amber-900">Chuỗi ngày học liên tiếp</span>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <Flame className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="my-3">
            <span className="text-4xl font-bold text-amber-600">{displayStreak}</span>
            <span className="ml-2 text-sm font-medium text-amber-800">ngày</span>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-sky-700"
                title="Tự động bảo vệ chuỗi khi bạn lỡ nghỉ 1-2 ngày mùa thi/đồ án"
              >
                <Shield className="h-3 w-3 text-sky-600" aria-hidden="true" />
                Khiên bảo vệ: {freezesRemaining}/2 tháng này
              </span>
            </div>
          </div>
          <div className="space-y-2.5">
            {wasSavedByFreezeYesterday && (
              <p className="rounded-lg bg-sky-100/80 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900">
                Khiên bảo vệ đã tự động cứu chuỗi cho bạn ngày hôm qua!
              </p>
            )}
            <p className="text-xs text-amber-800/80">
              {appState.streak.lastStudyDate === todayKey
                ? 'Tuyệt vời! Hôm nay bạn đã duy trì chuỗi học.'
                : isBusyDay
                  ? 'Đang bật Chế độ ngày bận: chỉ cần ôn 10 thẻ hoặc 15p SRS để giữ chuỗi.'
                  : displayStreak > 0
                    ? 'Học ít nhất 1 thẻ từ, 1 câu ngữ pháp hoặc 1 câu nghe để giữ chuỗi hôm nay.'
                    : 'Bắt đầu học 1 thẻ từ, 1 câu ngữ pháp hoặc 1 câu nghe để mở chuỗi ngày mới!'}
            </p>
            <button
              type="button"
              onClick={handleCopyWeeklySummary}
              className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white/90 px-3 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-white"
            >
              {summaryCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {summaryCopied ? 'Đã copy! Dán gửi Zalo ngay' : 'Copy tóm tắt tuần gửi Zalo'}
            </button>
          </div>
        </div>
      </div>

      {/* Two-Shift Daily Schedule (Morning 30m + Evening 60m) + Busy Day Mode */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                {isBusyDay
                  ? 'Hôm nay: Chế độ ngày bận (15 phút giữ chuỗi)'
                  : `Lịch học 2 ca hôm nay (${dailyGoalMinutes} phút)`}
              </h3>
              <p className="text-xs text-slate-500">
                {isBusyDay
                  ? 'Mùa thi / làm đồ án: giảm áp lực tối đa, chỉ cần ôn nhẹ SRS buổi sáng.'
                  : `Đã học ${completedGoalMinutes}/${dailyGoalMinutes}p mục tiêu (${rawTotalMinutes}p tổng hôm nay).`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleBusyMode?.(!isBusyDay)}
            aria-pressed={isBusyDay}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              isBusyDay
                ? 'border-amber-400 bg-amber-100 text-amber-900 shadow-xs'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Coffee className="h-4 w-4" aria-hidden="true" />
            {isBusyDay ? 'Đang bật Ngày bận (15p)' : 'Bật Chế độ ngày bận (15p)'}
          </button>
        </div>

        {isBusyDay ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <span className="text-sm font-bold text-amber-950">
                  Mục tiêu tối thiểu hôm nay: 15 phút ôn Từ vựng SRS (hoặc 10 thẻ)
                </span>
              </div>
              {questState.allDone && <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />}
            </div>
            <div className="mt-2.5 flex items-baseline justify-between text-xs text-amber-900">
              <span>
                Đã ôn <strong>{areaMinutes.vocab}</strong> / 15 phút •{' '}
                <strong>{Math.min(questState.vocabCount, 10)}</strong> / 10 thẻ
              </span>
              <span className="font-bold">{Math.min(100, Math.round((areaMinutes.vocab / 15) * 100))}%</span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white">
              <div
                className={`h-full rounded-full transition-all ${
                  areaMinutes.vocab >= 15 || questState.allDone ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(100, Math.round((areaMinutes.vocab / 15) * 100))}%` }}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('vocab')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
              >
                Vào ôn SRS ngay <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onLogMinutes('vocab', 5)}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> 5p tự học
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Morning Shift: 05:30 - 06:00 (30m) */}
              <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                      <Sun className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        Ca sáng • {morningTime} – 06:00 (30p)
                      </div>
                      <div className="text-[11px] font-medium text-slate-600">
                        Khởi động đầu ngày nhẹ nhàng, dễ nhớ lâu
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-sky-700 border border-sky-200">
                    {morningTotalMins}/30p
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {[
                    { id: 'vocab', label: '15p Từ vựng SRS', mins: areaMinutes.vocab, done: morningVocabDone },
                    { id: 'listening', label: '15p Nghe lại / Shadowing', mins: areaMinutes.listening, done: morningListeningDone },
                  ].map((block) => {
                    const Icon = AREA_ICONS[block.id];
                    const pct = Math.min(100, Math.round((block.mins / 15) * 100));
                    return (
                      <div
                        key={block.id}
                        className={`rounded-lg border bg-white p-3 ${
                          block.done ? 'border-emerald-200' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                            <Icon className={`h-3.5 w-3.5 ${block.done ? 'text-emerald-600' : 'text-sky-600'}`} aria-hidden="true" />
                            {block.label}
                          </span>
                          {block.done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />}
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${block.done ? 'bg-emerald-500' : 'bg-sky-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => onNavigate(block.id)}
                            className="inline-flex items-center gap-0.5 text-[11px] font-bold text-blue-600 hover:text-blue-700"
                          >
                            Học ngay <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onLogMinutes(block.id, 5)}
                            className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            <Plus className="h-2.5 w-2.5" aria-hidden="true" />5p
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Evening Shift: 60m auto-suggested by weekday */}
              <div className="flex flex-col justify-between rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                        <Moon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          Ca tối ({eveningPlan.label}) • {eveningTime} ({eveningPlan.targetMinutes}p)
                        </div>
                        <div className="text-[11px] font-semibold text-indigo-700">
                          Gợi ý hôm nay: {eveningPlan.title}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-indigo-700 border border-indigo-200">
                      {eveningMinutes}/{eveningPlan.targetMinutes}p
                    </span>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{eveningPlan.desc}</p>

                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className={`h-full rounded-full transition-all ${
                        eveningMinutes >= eveningPlan.targetMinutes ? 'bg-emerald-500' : 'bg-indigo-600'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((eveningMinutes / eveningPlan.targetMinutes) * 100))}%`,
                      }}
                    />
                  </div>

                  {/* 3 Micro-sessions inside Evening shift to prevent fatigue */}
                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-indigo-900">
                      <span>Chia nhỏ phiên ngắn chống chán nản</span>
                      <span>{eveningStepDoneCount}/{eveningMicroSteps.length} phiên</span>
                    </div>
                    {eveningMicroSteps.map((step) => {
                      const done = completedEveningSteps.includes(step.id);
                      return (
                        <div
                          key={step.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                            done ? 'border-emerald-200 bg-emerald-50/80' : 'border-indigo-100 bg-white/90'
                          }`}
                        >
                          <label className="flex min-w-0 cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              checked={done}
                              onChange={() => onToggleMicroStep?.(step.id)}
                              className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-emerald-600"
                            />
                            <span className={`truncate ${done ? 'text-emerald-800 line-through' : 'text-slate-700'}`}>
                              <strong>{step.label}:</strong> {step.desc}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() => onNavigate(step.tab, step.opts)}
                            className="shrink-0 font-bold text-indigo-600 hover:text-indigo-800"
                          >
                            Mở
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate(eveningPlan.area)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      Vào ca tối ngay <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {todayDayOfWeek === 0 && activeStage.id !== 'stage-4' && (
                      <button
                        type="button"
                        onClick={() => onNavigate('grammar', { subTab: 'mistakes', sundayDrill: true })}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                      >
                        Mở Tổng ôn Chủ nhật
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLogMinutes(eveningPlan.area, 15)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" /> 15p
                    </button>
                    <button
                      type="button"
                      onClick={() => onLogMinutes(eveningPlan.area, 30)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" /> 30p
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Compact 7-day evening rhythm strip */}
            <div className="mt-3 grid grid-cols-7 gap-1.5">
              {WEEKLY_EVENING_SCHEDULE.map((item) => {
                const isToday = item.day === todayDayOfWeek;
                const shortLabel =
                  item.day === 0
                    ? activeStage.id === 'stage-4'
                      ? 'Full 120p'
                      : 'Tổng ôn'
                    : item.area === 'grammar'
                      ? 'Đọc/NP'
                      : 'Nghe sâu';
                return (
                  <div
                    key={item.day}
                    className={`rounded-lg border px-1.5 py-1.5 text-center text-[10px] sm:text-xs ${
                      isToday
                        ? 'border-indigo-400 bg-indigo-600 font-bold text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                    title={`${item.label}: ${item.title}`}
                  >
                    <div>{item.short}</div>
                    <div className={`truncate ${isToday ? 'text-indigo-100' : 'text-slate-400'}`}>
                      {shortLabel}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Daily Quests (Short, Rewarding Goals synced with Busy Mode) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">
              Nhiệm vụ hôm nay
            </h3>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              questState.allDone
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            {questState.isBusyDay
              ? questState.allDone
                ? 'Hoàn thành Ngày bận (1/1) — Giữ chuỗi thành công!'
                : 'Ngày bận: Xong 10 thẻ hoặc 15p SRS là giữ chuỗi'
              : questState.allDone
                ? `Hoàn thành ${questState.completedCount}/3 (+${DAILY_ALL_BONUS_XP} XP)`
                : `${questState.completedCount}/3 xong • Thưởng 3/3: +${DAILY_ALL_BONUS_XP} XP`}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {questState.quests.map((q) => {
            const Icon = AREA_ICONS[q.area] || BookOpen;
            return (
              <div
                key={q.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                  q.done
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : q.optionalInBusyMode
                      ? 'border-slate-100 bg-slate-50/40 opacity-60'
                      : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${q.done ? 'text-emerald-600' : 'text-blue-600'}`}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-bold text-slate-800">{q.label}</span>
                    </div>
                    {q.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    ) : q.optionalInBusyMode ? (
                      <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        Tùy chọn
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        +{q.xpReward} XP
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between text-xs text-slate-600">
                    <span>
                      <strong className="text-sm text-slate-900">{Math.min(q.current, q.target)}</strong> / {q.target}
                    </span>
                    <span className="font-semibold">{q.pct}%</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        q.done ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${q.pct}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(q.area)}
                  className={`mt-3 inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    q.done
                      ? 'bg-emerald-100/80 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {q.done ? 'Luyện thêm' : 'Làm ngay'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5-Stage Roadmap (0 -> 800 & ET-Telecom 2028) + End-of-Stage Mock Exam */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">
              Lộ trình 5 chặng (12 tháng TOEIC + 6 tháng ĐTVT 2028)
            </h3>
            <p className="text-xs text-slate-500 sm:text-sm">
              Chọn chặng để xem tuần học hoặc làm bài thi thử cuối chặng đo điểm thật.
            </p>
          </div>
          <span className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            Đang học: Tuần {appState.currentWeek}/72
          </span>
        </div>

        {/* Single-row scrollable Stage Tabs */}
        <div
          role="tablist"
          aria-label="Chọn chặng lộ trình"
          className="scroller mt-4 flex gap-2 overflow-x-auto border-b border-slate-200 pb-2"
        >
          {roadmapData.stages.map((stage) => {
            const st = STAGE_STYLES[stage.color] || STAGE_STYLES.blue;
            const isSelected = stage.id === viewingStage.id;
            const isCurrent = stage.id === activeStage.id;
            const stageStats = getStageExamStats(examHistoryMap, stage.id);

            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setViewingStageId(stage.id)}
                className={`relative flex flex-none flex-col items-start rounded-xl px-3.5 py-2 text-left transition ${
                  isSelected
                    ? `bg-slate-50 ${st.tabText} border-b-2 ${st.accentBorder}`
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  {stage.shortLabel}
                  {isCurrent && (
                    <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      Đang học
                    </span>
                  )}
                  {stageStats.hasPassed && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  )}
                </span>
                <span className="mt-0.5 text-[11px] font-medium text-slate-500">
                  {stage.scoreGoal}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Stage Details + Weeks Grid + End-of-Stage Exam */}
        {(() => {
          const st = STAGE_STYLES[viewingStage.color] || STAGE_STYLES.blue;
          return (
            <div className={`mt-4 rounded-xl border p-4 ${st.border}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${st.badge}`}>
                      {viewingStage.monthRange} • {viewingStage.weekRange}
                    </span>
                    <span className="text-xs font-bold text-slate-700">{viewingStage.scoreGoal}</span>
                  </div>
                  <h4 className="mt-2 text-base font-bold text-slate-900 sm:text-lg">
                    {viewingStage.shortLabel}: {viewingStage.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {viewingStage.description}
                  </p>
                </div>

                {/* Stage Mock Exam Card */}
                {viewingStageExam && (
                  <div className="w-full rounded-xl border border-white bg-white/95 p-3.5 shadow-xs sm:w-auto sm:min-w-[240px]">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                      <ClipboardCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                      Thi thử cuối {viewingStage.shortLabel}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {viewingStageExam.questions.length} câu • {viewingStageExam.durationMinutes} phút • Đạt:{' '}
                      <strong>
                        {viewingStageExam.scoring.type === 'toeic'
                          ? `${viewingStageExam.scoring.passScore} điểm`
                          : `${viewingStageExam.scoring.passScore}/100`}
                      </strong>
                    </div>
                    {viewingStageExamStats.bestAttempt ? (
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs font-bold">
                        <span
                          className={
                            viewingStageExamStats.hasPassed ? 'text-emerald-700' : 'text-amber-700'
                          }
                        >
                          Cao nhất:{' '}
                          {viewingStageExamStats.bestAttempt.scoreType === 'toeic'
                            ? `${viewingStageExamStats.bestAttempt.score} TOEIC`
                            : `${viewingStageExamStats.bestAttempt.score}/100`}
                        </span>
                        <span className="text-[11px] font-normal text-slate-400">
                          ({viewingStageExamStats.attemptsCount} lần)
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                        Chưa thi thử chặng này.
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveExamStageId(viewingStage.id)}
                      className="mt-2.5 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      {viewingStageExamStats.attemptsCount > 0 ? 'Thi lại đo điểm' : 'Bắt đầu thi thử'}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-4 gap-1.5 sm:grid-cols-6 md:grid-cols-12">
                {viewingStageWeeks.map((w) => {
                  const isCurrent = w.week === appState.currentWeek;
                  return (
                    <button
                      key={w.week}
                      type="button"
                      onClick={() => onSelectWeek(w.week)}
                      className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
                        isCurrent
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                      title={`Tuần ${w.week} — ${w.title}: ${w.focus}`}
                    >
                      T{w.week}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
          <span className="font-semibold text-slate-800">
            Trọng tâm Tuần {activeWeekInfo.week} ({activeWeekInfo.title}):
          </span>{' '}
          <span className="text-slate-600">{activeWeekInfo.focus}</span>
        </div>
      </div>

      {/* Motivation Pair: Bi-weekly 10m Quick Check + Weekly DTVT Bite */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Bi-weekly 10-minute Quick Check */}
        <div className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-teal-50/40 p-5 shadow-sm">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                  <Zap className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                    Kiểm tra nhanh 10 phút
                  </h3>
                  <p className="text-[11px] text-slate-600">Định kỳ mỗi 2 tuần để thấy rõ tiến bộ thật</p>
                </div>
              </div>
              {isQuickCheckDue && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  {latestQuickCheck ? 'Đến kỳ 2 tuần!' : 'Chưa thử lần nào'}
                </span>
              )}
            </div>

            {latestQuickCheck ? (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-white bg-white/90 px-3.5 py-2.5 text-xs">
                <div>
                  <div className="text-slate-500">Gần nhất ({new Date(latestQuickCheck.takenAt).toLocaleDateString('vi-VN')})</div>
                  <div className="text-base font-extrabold text-slate-900">
                    {latestQuickCheck.correctCount}/{latestQuickCheck.totalCount} ({latestQuickCheck.accuracyPct}%)
                  </div>
                </div>
                {prevQuickCheck && (
                  <div className="ml-auto flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {latestQuickCheck.accuracyPct - prevQuickCheck.accuracyPct >= 0 ? '+' : ''}
                    {latestQuickCheck.accuracyPct - prevQuickCheck.accuracyPct}% so với lần trước
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                10 câu trộn nhanh (Từ vựng + Ngữ pháp/Đọc + Nghe) giúp lưu mốc điểm để 2 tuần sau so sánh thấy rõ mình đã tiến bộ bao nhiêu %.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowQuickCheck(true)}
            className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 sm:w-auto"
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            {latestQuickCheck ? 'Làm lượt kiểm tra mới (10p)' : 'Bắt đầu kiểm tra nhanh (10p)'}
          </button>
        </div>

        {/* Weekly DTVT Micro-Bite Corner (available from Stage 1!) */}
        <div className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/70 to-orange-50/40 p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                  <Cpu className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                    Đổi gió ĐTVT tuần này
                  </h3>
                  <p className="text-[11px] font-medium text-amber-900/80">{activeBite.topic}</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBiteOffset((o) => o - 1)}
                  className="rounded-lg border border-amber-200 bg-white p-1 text-amber-900 hover:bg-amber-100"
                  aria-label="Chủ đề ĐTVT trước"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setBiteOffset((o) => o + 1)}
                  className="rounded-lg border border-amber-200 bg-white p-1 text-amber-900 hover:bg-amber-100"
                  aria-label="Chủ đề ĐTVT tiếp"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mt-3 space-y-1.5">
              {activeBite.terms.map((t) => {
                const alreadyExists = existingWordSet.has(String(t.word || '').toLowerCase().trim());
                const isSaved = Boolean(savedBiteTerms[t.word]) || alreadyExists;
                return (
                  <div
                    key={t.word}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white bg-white/90 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900">{t.word}</span>{' '}
                      <span className="text-slate-400">{t.ipa}</span>
                      <div className="text-slate-600">{t.meaning}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => speakText(t.word, { rate: 0.95 })}
                        className="rounded-lg bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100"
                        aria-label={`Nghe ${t.word}`}
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => handleSaveBiteTerm(t)}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-amber-200 bg-white px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-50 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-700"
                      >
                        {isSaved ? <Check className="h-3 w-3" aria-hidden="true" /> : <Plus className="h-3 w-3" aria-hidden="true" />}
                        {savedBiteTerms[t.word] ? 'Đã lưu' : alreadyExists ? 'Đã có' : 'SRS'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-start justify-between gap-2 rounded-lg bg-white/75 px-3 py-2 text-[11px] text-slate-700">
              <div>
                <p className="font-medium text-slate-900">{activeBite.sampleEn}</p>
                <p className="mt-0.5 text-slate-500">{activeBite.sampleVi}</p>
              </div>
              <button
                type="button"
                onClick={() => speakText(activeBite.sampleEn, { rate: 0.95 })}
                className="shrink-0 rounded-lg bg-amber-100 p-1.5 text-amber-800 hover:bg-amber-200"
                aria-label="Nghe câu mẫu ĐTVT"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Milestone Badges */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">
              Huy hiệu cột mốc
            </h3>
          </div>
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
            Đã mở {unlockedBadges.size}/{BADGES.length}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {BADGES.map((badge) => {
            const unlocked = unlockedBadges.has(badge.id);
            const Icon = BADGE_ICONS[badge.icon] || Award;
            return (
              <div
                key={badge.id}
                className={`flex flex-col items-center rounded-2xl border p-3 text-center transition ${
                  unlocked
                    ? 'border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50/70 shadow-xs'
                    : 'border-slate-200 bg-slate-50/70 opacity-65'
                }`}
              >
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    unlocked ? 'bg-amber-400 text-white shadow-xs' : 'bg-slate-200 text-slate-400'
                  }`}
                >
                  {unlocked ? (
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div className={`mt-2 text-xs font-bold ${unlocked ? 'text-slate-900' : 'text-slate-500'}`}>
                  {badge.title}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-slate-500">
                  {badge.description}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PWA Install Card (dismissible) */}
      <PwaInstallCard compact />

      {/* Daily 2-Shift Reminder & .ics Export */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-blue-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-slate-900 sm:text-lg">
            Nhắc học hằng ngày (2 ca cố định)
          </h3>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Chỉnh khung giờ Ca sáng &amp; Ca tối để trình duyệt báo nhắc, hoặc tải 1 file <code>.ics</code> thêm vào Google Calendar / Lịch điện thoại để luôn báo chuông kể cả khi tắt web.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/50 px-3.5 py-2.5">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={morningEnabled}
                onChange={(e) => onUpdateReminder({ morningEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <Sun className="h-4 w-4 text-sky-600" aria-hidden="true" />
              Ca sáng (30p)
            </label>
            <input
              type="time"
              value={morningTime}
              onChange={(e) => onUpdateReminder({ morningTime: e.target.value })}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 px-3.5 py-2.5">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={eveningEnabled}
                onChange={(e) => onUpdateReminder({ eveningEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Ca tối (60p)
            </label>
            <input
              type="time"
              value={eveningTime}
              onChange={(e) => onUpdateReminder({ eveningTime: e.target.value, time: e.target.value })}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleNotification}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              appState.reminder.enabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {appState.reminder.enabled ? 'Đang bật Web Notification' : 'Bật Web Notification'}
          </button>

          {appState.reminder.enabled && (
            <button
              type="button"
              onClick={handleTestNotification}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Thử thông báo
            </button>
          )}

          <button
            type="button"
            onClick={() => downloadICS({ morningTime, eveningTime, morningEnabled, eveningEnabled })}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Xuất lịch 2 ca (.ics)
          </button>
        </div>

        {notifMsg && (
          <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
            {notifMsg}
          </p>
        )}
      </div>
    </div>
  );
}
