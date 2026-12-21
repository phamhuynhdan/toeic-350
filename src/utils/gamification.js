import { getTodayKey } from './storage.js';

export const DAILY_ALL_BONUS_XP = 50;

export const DAILY_QUESTS = [
  { id: 'vocab', area: 'vocab', label: 'Ôn 10 câu / thẻ từ vựng', target: 10, xpReward: 20 },
  { id: 'grammar', area: 'grammar', label: 'Đúng 5 câu Part 5', target: 5, xpReward: 20 },
  { id: 'listening', area: 'listening', label: 'Hoàn thành 3 câu Nghe', target: 3, xpReward: 20 },
];

export const LEVELS = [
  { level: 1, minXp: 0, title: 'Nhập môn TOEIC' },
  { level: 2, minXp: 80, title: 'Khởi động từ vựng' },
  { level: 3, minXp: 200, title: 'Người giữ nhịp' },
  { level: 4, minXp: 360, title: 'Thợ săn Part 1' },
  { level: 5, minXp: 560, title: 'Bắt nhịp Part 2' },
  { level: 6, minXp: 820, title: 'Chiến binh Part 5' },
  { level: 7, minXp: 1150, title: 'Vững nền tảng' },
  { level: 8, minXp: 1550, title: 'Tăng tốc 260+' },
  { level: 9, minXp: 2050, title: 'Áp sát mốc 350' },
  { level: 10, minXp: 2650, title: 'Chạm mốc 350 TOEIC' },
  { level: 11, minXp: 3400, title: 'Tăng tốc Part 3-4' },
  { level: 12, minXp: 4300, title: 'Chinh phục 450+' },
  { level: 13, minXp: 5400, title: 'Chạm mốc 550 TOEIC' },
  { level: 14, minXp: 6700, title: 'Thợ săn Paraphrase' },
  { level: 15, minXp: 8200, title: 'Chạm mốc 700 TOEIC' },
  { level: 16, minXp: 10000, title: 'Chiến thần Luyện đề' },
  { level: 17, minXp: 12100, title: 'Đỉnh cao 800+ TOEIC' },
  { level: 18, minXp: 14500, title: 'Kỹ sư ĐTVT Quốc tế 2028' },
];

export const BADGES = [
  {
    id: 'first_step',
    title: 'Bước đầu tiên',
    description: 'Kiếm XP đầu tiên',
    icon: 'sparkles',
  },
  {
    id: 'streak_3',
    title: 'Bền bỉ 3 ngày',
    description: 'Đạt chuỗi học 3 ngày',
    icon: 'flame',
  },
  {
    id: 'streak_7',
    title: 'Chiến thần 7 ngày',
    description: 'Đạt chuỗi học 7 ngày',
    icon: 'crown',
  },
  {
    id: 'streak_30',
    title: 'Bền bỉ 30 ngày',
    description: 'Đạt chuỗi học 30 ngày',
    icon: 'flame',
  },
  {
    id: 'daily_perfect',
    title: 'Trọn vẹn 1 ngày',
    description: 'Hoàn thành nhiệm vụ ngày',
    icon: 'star',
  },
  {
    id: 'vocab_15',
    title: 'Nắm 15 từ vựng',
    description: 'Thuộc 15 từ vựng SRS',
    icon: 'book',
  },
  {
    id: 'vocab_30',
    title: 'Thuộc trọn 30 từ',
    description: 'Thuộc 30 từ vựng SRS',
    icon: 'award',
  },
  {
    id: 'vocab_100',
    title: 'Vốn từ vững chắc',
    description: 'Thuộc 100 từ vựng SRS',
    icon: 'book',
  },
  {
    id: 'grammar_clean',
    title: 'Dọn sạch sổ lỗi',
    description: 'Đúng ≥10 câu Part 5 & 0 lỗi sai',
    icon: 'shield',
  },
  {
    id: 'listening_10',
    title: 'Tai nghe nhạy bén',
    description: 'Hoàn thành 10 câu luyện nghe',
    icon: 'headphones',
  },
  {
    id: 'exam_first_pass',
    title: 'Vượt ải Chặng đầu',
    description: 'Thi thử đạt chuẩn ít nhất 1 chặng',
    icon: 'award',
  },
  {
    id: 'exam_700_plus',
    title: 'Chinh phục 700+',
    description: 'Đạt ≥ 700 điểm thi thử chặng',
    icon: 'crown',
  },
];

export function getLevelInfo(rawXp) {
  const xp = Math.max(0, Math.trunc(Number(rawXp) || 0));
  let current = LEVELS[0];
  let next = LEVELS[1] || null;

  for (let i = 0; i < LEVELS.length; i++) {
    if (xp >= LEVELS[i].minXp) {
      current = LEVELS[i];
      next = LEVELS[i + 1] || null;
    } else {
      break;
    }
  }

  if (!next) {
    return {
      level: current.level,
      title: current.title,
      xp,
      currentLevelXp: current.minXp,
      nextLevelXp: current.minXp,
      xpIntoLevel: xp - current.minXp,
      xpForNextLevel: 0,
      progressPct: 100,
      isMax: true,
    };
  }

  const xpIntoLevel = xp - current.minXp;
  const xpForNextLevel = next.minXp - current.minXp;
  const progressPct = Math.min(100, Math.max(0, Math.round((xpIntoLevel / xpForNextLevel) * 100)));

  return {
    level: current.level,
    title: current.title,
    xp,
    currentLevelXp: current.minXp,
    nextLevelXp: next.minXp,
    xpIntoLevel,
    xpForNextLevel,
    progressPct,
    isMax: false,
  };
}

function normalizeDayQuest(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const toCount = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.trunc(Number(v))) : 0);
  const toIdList = (arr) => (Array.isArray(arr) ? [...new Set(arr.filter(Boolean))] : []);

  return {
    vocabCount: toCount(obj.vocabCount),
    grammarCount: toCount(obj.grammarCount),
    listeningCount: toCount(obj.listeningCount),
    claimedIds: toIdList(obj.claimedIds),
    allBonusClaimed: Boolean(obj.allBonusClaimed),
    rewardedVocabIds: toIdList(obj.rewardedVocabIds),
    rewardedGrammarIds: toIdList(obj.rewardedGrammarIds),
    wrongGrammarIds: toIdList(obj.wrongGrammarIds),
    rewardedListeningIds: toIdList(obj.rewardedListeningIds),
  };
}

export function getTodayQuestState(state, todayKey = getTodayKey()) {
  const entry = normalizeDayQuest(state?.gamification?.dailyQuests?.[todayKey]);
  const dayLog = state?.dailyLog?.[todayKey] || {};
  const isBusyDay = Boolean(dayLog.busyMode);
  const vocabMinutes = Number(dayLog.vocabMinutes) || 0;

  const counts = {
    vocab: entry.vocabCount,
    grammar: entry.grammarCount,
    listening: entry.listeningCount,
  };

  const quests = DAILY_QUESTS.map((q) => {
    const current = counts[q.id] || 0;
    const doneByMinutes = isBusyDay && q.id === 'vocab' && vocabMinutes >= 15;
    const done = current >= q.target || doneByMinutes;
    const pct = done ? 100 : Math.min(100, Math.round((current / q.target) * 100));
    const optionalInBusyMode = isBusyDay && q.id !== 'vocab';
    return { ...q, current, done, pct, optionalInBusyMode };
  });

  if (isBusyDay) {
    const vocabQuestDone = quests[0]?.done;
    return {
      ...entry,
      isBusyDay: true,
      requiredCount: 1,
      quests,
      completedCount: vocabQuestDone ? 1 : 0,
      allDone: Boolean(vocabQuestDone),
    };
  }

  return {
    ...entry,
    isBusyDay: false,
    requiredCount: quests.length,
    quests,
    completedCount: quests.filter((q) => q.done).length,
    allDone: quests.every((q) => q.done),
  };
}

export function pruneDailyQuests(dailyQuests, keepDays = 30) {
  const src = dailyQuests && typeof dailyQuests === 'object' ? dailyQuests : {};
  const keys = Object.keys(src).sort();
  if (keys.length <= keepDays) return { ...src };
  const keep = keys.slice(-keepDays);
  const result = {};
  for (const k of keep) {
    result[k] = src[k];
  }
  return result;
}

function checkBadgeCondition(badgeId, state) {
  const gam = state.gamification || {};
  const maxStreak = Math.max(gam.maxStreak || 0, state.streak?.count || 0);
  const masteredVocab = Object.values(state.vocab?.srs || {}).filter(
    (r) => r?.status === 'mastered'
  ).length;
  const grammarCorrect = Object.values(state.grammar?.answers || {}).filter(
    (a) => a?.isCorrect
  ).length;
  const mistakeCount = (state.grammar?.mistakeIds || []).length;
  const listeningDone = (state.listening?.completedIds || []).length;

  const historyMap = state.stageExams?.history || {};
  let hasPassedAnyExam = false;
  let hasExam700Plus = false;
  for (const attempts of Object.values(historyMap)) {
    if (!Array.isArray(attempts)) continue;
    for (const entry of attempts) {
      if (entry?.passed) hasPassedAnyExam = true;
      if (entry?.scoreType !== 'career' && Number(entry?.score) >= 700) {
        hasExam700Plus = true;
      }
    }
  }

  switch (badgeId) {
    case 'first_step':
      return (gam.xp || 0) > 0;
    case 'streak_3':
      return maxStreak >= 3;
    case 'streak_7':
      return maxStreak >= 7;
    case 'streak_30':
      return maxStreak >= 30;
    case 'daily_perfect':
      return (gam.perfectDays || 0) >= 1;
    case 'vocab_15':
      return masteredVocab >= 15;
    case 'vocab_30':
      return masteredVocab >= 30;
    case 'vocab_100':
      return masteredVocab >= 100;
    case 'grammar_clean':
      return grammarCorrect >= 10 && mistakeCount === 0;
    case 'listening_10':
      return listeningDone >= 10;
    case 'exam_first_pass':
      return hasPassedAnyExam;
    case 'exam_700_plus':
      return hasExam700Plus;
    default:
      return false;
  }
}

export function applyRewardEvent(state, event, todayKey = getTodayKey()) {
  const prevGam = state.gamification || {};
  const prevXp = Math.max(0, Math.trunc(Number(prevGam.xp) || 0));
  const prevCombo = Math.max(0, Math.trunc(Number(prevGam.combo) || 0));
  const prevBestCombo = Math.max(0, Math.trunc(Number(prevGam.bestCombo) || 0));
  const prevMaxStreak = Math.max(prevGam.maxStreak || 0, state.streak?.count || 0);
  let perfectDays = Math.max(0, Math.trunc(Number(prevGam.perfectDays) || 0));
  const unlockedBadges = Array.isArray(prevGam.unlockedBadges) ? [...prevGam.unlockedBadges] : [];

  const oldLevelInfo = getLevelInfo(prevXp);
  const day = normalizeDayQuest(prevGam.dailyQuests?.[todayKey]);

  let xpGained = 0;
  let combo = prevCombo;
  let comboBonus = 0;
  let playSound = null;
  let triggerConfetti = false;

  const incrementCombo = () => {
    combo += 1;
    if (combo === 3) {
      comboBonus = 5;
      xpGained += comboBonus;
    } else if (combo >= 5 && combo % 5 === 0) {
      comboBonus = 10;
      xpGained += comboBonus;
    }
  };

  if (event?.type === 'vocab_card') {
    const { itemId, rating } = event;
    const alreadyRewarded = itemId && day.rewardedVocabIds.includes(itemId);
    if (rating === 'forgot') {
      combo = 0;
      xpGained += alreadyRewarded ? 2 : 3;
      playSound = 'tap';
    } else if (rating === 'hard') {
      xpGained += alreadyRewarded ? 2 : 5;
      playSound = 'correct';
    } else {
      xpGained += alreadyRewarded ? 2 : 10;
      if (!alreadyRewarded) {
        incrementCombo();
      }
      playSound = 'correct';
    }
    if (itemId && !alreadyRewarded) {
      day.rewardedVocabIds.push(itemId);
      day.vocabCount += 1;
    }
  } else if (event?.type === 'vocab_duo_step') {
    const { isCorrect, isRetry, isMatchPairs } = event;
    if (isCorrect) {
      xpGained += isMatchPairs ? 15 : isRetry ? 5 : 10;
      day.vocabCount += isMatchPairs ? 2 : 1;
      incrementCombo();
      playSound = 'correct';
    } else {
      combo = 0;
      playSound = 'wrong';
    }
  } else if (event?.type === 'vocab_duo_complete') {
    const { accuracy } = event;
    xpGained += 25 + (accuracy === 100 ? 10 : 0);
    triggerConfetti = true;
    playSound = 'celebrate';
  } else if (event?.type === 'grammar_answer') {
    const { itemId, isCorrect } = event;
    const alreadyRewarded = itemId && day.rewardedGrammarIds.includes(itemId);
    if (isCorrect) {
      if (itemId && !alreadyRewarded) {
        day.rewardedGrammarIds.push(itemId);
        xpGained += 15;
        day.grammarCount += 1;
        incrementCombo();
      }
      playSound = 'correct';
    } else {
      combo = 0;
      if (itemId && !alreadyRewarded && !day.wrongGrammarIds.includes(itemId)) {
        day.wrongGrammarIds.push(itemId);
        xpGained += 2;
      }
      playSound = 'wrong';
    }
  } else if (event?.type === 'listening_complete') {
    const { itemId, accuracy } = event;
    const alreadyRewarded = itemId && day.rewardedListeningIds.includes(itemId);
    if (accuracy >= 80) {
      if (itemId && !alreadyRewarded) {
        day.rewardedListeningIds.push(itemId);
        xpGained += 20 + (accuracy === 100 ? 5 : 0);
        day.listeningCount += 1;
        incrementCombo();
        if (accuracy === 100) {
          triggerConfetti = true;
        }
      }
      playSound = accuracy === 100 ? 'celebrate' : 'correct';
    } else {
      combo = 0;
      playSound = 'wrong';
    }
  } else if (event?.type === 'stage_exam_complete') {
    xpGained += 40 + (event.passed ? 30 : 0);
    if (event.passed) {
      triggerConfetti = true;
      playSound = 'celebrate';
    } else {
      playSound = 'correct';
    }
  } else if (event?.type === 'reading_answer') {
    const { itemId, isCorrect } = event;
    const rewardKey = itemId ? `read:${itemId}` : '';
    const alreadyRewarded = rewardKey && day.rewardedGrammarIds.includes(rewardKey);
    if (isCorrect) {
      if (rewardKey && !alreadyRewarded) {
        day.rewardedGrammarIds.push(rewardKey);
        xpGained += 15;
        day.grammarCount += 1;
        incrementCombo();
      }
      playSound = 'correct';
    } else {
      combo = 0;
      playSound = 'wrong';
    }
  } else if (event?.type === 'quick_check_complete') {
    const highAccuracy = Number(event.accuracyPct) >= 80;
    xpGained += 35 + (highAccuracy ? 15 : 0);
    if (highAccuracy || event.improved) {
      triggerConfetti = true;
      playSound = 'celebrate';
    } else {
      playSound = 'correct';
    }
  }

  // Evaluate newly completed daily quests
  const counts = {
    vocab: day.vocabCount,
    grammar: day.grammarCount,
    listening: day.listeningCount,
  };
  const completedQuests = [];
  for (const q of DAILY_QUESTS) {
    if ((counts[q.id] || 0) >= q.target && !day.claimedIds.includes(q.id)) {
      day.claimedIds.push(q.id);
      xpGained += q.xpReward;
      completedQuests.push(q);
    }
  }

  let allQuestsJustCompleted = false;
  if (day.claimedIds.length === DAILY_QUESTS.length && !day.allBonusClaimed) {
    day.allBonusClaimed = true;
    allQuestsJustCompleted = true;
    xpGained += DAILY_ALL_BONUS_XP;
    perfectDays += 1;
    triggerConfetti = true;
    playSound = 'celebrate';
  }

  const nextXp = prevXp + xpGained;
  const newLevelInfo = getLevelInfo(nextXp);
  const leveledUp = newLevelInfo.level > oldLevelInfo.level;
  if (leveledUp) {
    triggerConfetti = true;
    playSound = 'celebrate';
  }

  const prunedQuests = pruneDailyQuests({
    ...(prevGam.dailyQuests || {}),
    [todayKey]: day,
  });

  const nextState = {
    ...state,
    gamification: {
      xp: nextXp,
      combo,
      bestCombo: Math.max(prevBestCombo, combo),
      maxStreak: prevMaxStreak,
      perfectDays,
      unlockedBadges,
      dailyQuests: prunedQuests,
    },
  };

  // Evaluate milestone badges against updated state
  const newBadges = [];
  for (const badge of BADGES) {
    if (!unlockedBadges.includes(badge.id) && checkBadgeCondition(badge.id, nextState)) {
      unlockedBadges.push(badge.id);
      newBadges.push(badge);
    }
  }
  if (newBadges.length > 0) {
    nextState.gamification.unlockedBadges = unlockedBadges;
    triggerConfetti = true;
    playSound = 'celebrate';
  }

  return {
    nextState,
    rewardSummary: {
      xpGained,
      combo,
      comboBonus,
      leveledUp,
      newLevelInfo,
      completedQuests,
      allQuestsJustCompleted,
      newBadges,
      playSound,
      triggerConfetti,
    },
  };
}
