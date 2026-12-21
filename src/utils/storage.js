export const STORAGE_KEY = 'toeic350_app_state_v1';
export const MAX_ROADMAP_WEEK = 72;

export const GEMINI_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (Khuyên dùng - Miễn phí, cân bằng)', freeTier: true },
  { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (Miễn phí - Siêu nhanh, ít quá tải)', freeTier: true },
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash (Miễn phí - Thông minh, ổn định)', freeTier: true },
  { id: 'gemini-4-neon', label: 'gemini-4-neon (Gói trả phí - Giải thích chuyên sâu)', freeTier: false },
];

export const ALLOWED_GEMINI_MODELS = GEMINI_MODELS.map((m) => m.id);

export function extractShareSettingsFromHash(hashString) {
  const raw = String(hashString || '').replace(/^#/, '');
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const key = (params.get('key') || '').trim();
  if (!key) return null;
  const model = (params.get('model') || '').trim();
  const patch = { geminiApiKey: key };
  if (ALLOWED_GEMINI_MODELS.includes(model)) {
    patch.geminiModel = model;
  }
  return patch;
}

export function buildShareKeyUrl(apiKey, model) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) return '';
  const params = new URLSearchParams({ key: cleanKey });
  if (ALLOWED_GEMINI_MODELS.includes(model)) {
    params.set('model', model);
  }
  return `${window.location.origin}${window.location.pathname}#${params.toString()}`;
}

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultState() {
  return {
    version: 1,
    currentWeek: 1,
    streak: {
      count: 0,
      lastStudyDate: null,
      studyDates: [],
      freezeMonth: null,
      freezesRemaining: 2,
      frozenDates: [],
    },
    dailyLog: {},
    reminder: {
      enabled: false,
      morningEnabled: true,
      morningTime: '05:30',
      eveningEnabled: true,
      eveningTime: '20:00',
      time: '20:00',
      lastNotifiedDate: null,
      lastNotifiedMorning: null,
      lastNotifiedEvening: null,
    },
    stageExams: {
      history: {},
    },
    vocab: {
      srs: {},
      customItems: [],
      masteredIpaIds: [],
      speed: 1.0,
      autoPlayAudio: true,
    },
    grammar: {
      answers: {},
      mistakeIds: [],
      mistakeTags: {},
      customQuestions: [],
    },
    reading: {
      answers: {},
      customPassages: [],
    },
    quickChecks: {
      history: [],
    },
    listening: {
      completedIds: [],
      customItems: [],
      speed: 1.0,
      accent: 'en-US',
      inputMode: 'wordbank',
      shadowPauseSec: 5,
    },
    gamification: {
      xp: 0,
      combo: 0,
      bestCombo: 0,
      maxStreak: 0,
      perfectDays: 0,
      unlockedBadges: [],
      dailyQuests: {},
    },
    settings: {
      geminiApiKey: '',
      geminiModel: 'gemini-4-hydrogen',
      soundEnabled: true,
    },
    notebook: [],
  };
}

function stripBlobAudioUrl(item) {
  if (!item || typeof item !== 'object') return item;
  if (typeof item.audioUrl === 'string' && item.audioUrl.startsWith('blob:')) {
    return { ...item, audioUrl: '' };
  }
  return item;
}

export function normalizeWeek(value, fallback = 1) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(MAX_ROADMAP_WEEK, Math.max(1, Math.trunc(num)));
}

export function inferStageIdFromWeek(week) {
  const wk = normalizeWeek(week, 1);
  if (wk <= 12) return 'stage-1';
  if (wk <= 24) return 'stage-2';
  if (wk <= 36) return 'stage-3';
  if (wk <= 48) return 'stage-4';
  return 'stage-5';
}

export function normalizeVocabTag(tag) {
  const clean = String(tag || '').toLowerCase().trim();
  if (clean === 'et-telecom') return 'et-telecom';
  return 'toeic';
}

export function normalizeListeningPart(part) {
  const num = Math.trunc(Number(part));
  if (num >= 1 && num <= 4) return num;
  return 1;
}

export function normalizeListeningQuestions(rawQuestions, itemIdPrefix = 'lq') {
  if (!Array.isArray(rawQuestions)) return [];
  const result = [];
  rawQuestions.forEach((q, idx) => {
    const question = String(q?.question || '').trim();
    const options = Array.isArray(q?.options)
      ? q.options.map((o) => String(o || '').trim()).filter(Boolean).slice(0, 4)
      : [];
    const correctIndex = Number(q?.correctIndex);
    if (
      !question ||
      options.length < 2 ||
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex >= options.length
    ) {
      return;
    }
    result.push({
      id: String(q?.id || `${itemIdPrefix}-q${idx + 1}`).trim(),
      question,
      options,
      correctIndex,
      explanation: String(q?.explanation || '').trim(),
      paraphrase: String(q?.paraphrase || '').trim(),
    });
  });
  return result;
}

export function normalizeReadingPassage(item, fallbackId = 'r-custom', fallbackWeek = 20) {
  if (!item || typeof item !== 'object') return null;
  const title = String(item.title || '').trim();
  const passage = String(item.passage || '').trim();
  if (!title || !passage) return null;

  const id = String(item.id || fallbackId).trim() || fallbackId;
  const weekNum = Number(item.week);
  const week = Number.isFinite(weekNum) ? normalizeWeek(weekNum, fallbackWeek) : fallbackWeek;
  const rawCat = String(item.category || '').toLowerCase().trim();
  const category = ['part6', 'part7', 'datasheet'].includes(rawCat) ? rawCat : 'part7';
  const tag = category === 'datasheet' ? 'et-telecom' : normalizeVocabTag(item.tag);

  const paraphrases = Array.isArray(item.paraphrases)
    ? item.paraphrases
        .map((p) => ({
          inText: String(p?.inText || '').trim(),
          inQuestion: String(p?.inQuestion || '').trim(),
          meaningVi: String(p?.meaningVi || '').trim(),
        }))
        .filter((p) => p.inText && (p.inQuestion || p.meaningVi))
    : [];

  const questions = normalizeListeningQuestions(item.questions, id);
  if (questions.length === 0) return null;

  return {
    id,
    week,
    stage: String(item.stage || '').trim() || inferStageIdFromWeek(week),
    category,
    tag,
    docType:
      String(item.docType || '').trim() ||
      (category === 'datasheet' ? 'Datasheet ĐTVT' : category === 'part6' ? 'Part 6' : 'Part 7'),
    title,
    passage,
    translation: String(item.translation || '').trim(),
    paraphrases,
    questions,
    isCustom: true,
  };
}

export function getStageForWeek(week, stages = [], weeks = []) {
  const wkNum = normalizeWeek(week, 1);
  const weekEntry = Array.isArray(weeks) ? weeks.find((w) => Number(w?.week) === wkNum) : null;
  if (weekEntry?.stageId && Array.isArray(stages)) {
    const matched = stages.find((s) => s.id === weekEntry.stageId);
    if (matched) return matched;
  }
  return Array.isArray(stages) && stages.length > 0 ? stages[0] : null;
}

function normalizeSpeed(value, fallback = 1.0) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

export function mergeWithDefault(parsed) {
  const def = getDefaultState();
  if (!parsed || typeof parsed !== 'object') return def;
  const savedModel = parsed.settings?.geminiModel || def.settings.geminiModel;
  const normalizedModel = ALLOWED_GEMINI_MODELS.includes(savedModel)
    ? savedModel
    : def.settings.geminiModel;

  const rawListeningCustom = Array.isArray(parsed.listening?.customItems)
    ? parsed.listening.customItems
    : [];

  const streakCount = Number.isFinite(Number(parsed.streak?.count))
    ? Math.max(0, Number(parsed.streak.count))
    : 0;
  const rawGam = parsed.gamification && typeof parsed.gamification === 'object' ? parsed.gamification : {};
  const toNonNegInt = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.trunc(Number(v))) : 0);

  const rawReminder = parsed.reminder && typeof parsed.reminder === 'object' ? parsed.reminder : {};
  const legacyEveningTime = typeof rawReminder.time === 'string' && rawReminder.time.trim()
    ? rawReminder.time.trim()
    : def.reminder.eveningTime;
  const resolvedEveningTime =
    typeof rawReminder.eveningTime === 'string' && rawReminder.eveningTime.trim()
      ? rawReminder.eveningTime.trim()
      : legacyEveningTime;
  const resolvedMorningTime =
    typeof rawReminder.morningTime === 'string' && rawReminder.morningTime.trim()
      ? rawReminder.morningTime.trim()
      : def.reminder.morningTime;

  const rawStageExamHistory =
    parsed.stageExams?.history && typeof parsed.stageExams.history === 'object' && !Array.isArray(parsed.stageExams.history)
      ? { ...parsed.stageExams.history }
      : {};

  return {
    ...def,
    ...parsed,
    currentWeek: normalizeWeek(parsed.currentWeek, def.currentWeek),
    streak: {
      ...def.streak,
      ...(parsed.streak || {}),
      count: streakCount,
      studyDates: Array.isArray(parsed.streak?.studyDates) ? parsed.streak.studyDates : [],
      freezeMonth: typeof parsed.streak?.freezeMonth === 'string' ? parsed.streak.freezeMonth : null,
      freezesRemaining: Number.isFinite(Number(parsed.streak?.freezesRemaining))
        ? Math.min(2, Math.max(0, Math.trunc(Number(parsed.streak.freezesRemaining))))
        : 2,
      frozenDates: Array.isArray(parsed.streak?.frozenDates)
        ? parsed.streak.frozenDates.filter((d) => typeof d === 'string' && d)
        : [],
    },
    dailyLog: parsed.dailyLog && typeof parsed.dailyLog === 'object' ? { ...parsed.dailyLog } : {},
    reminder: {
      ...def.reminder,
      ...rawReminder,
      morningEnabled: typeof rawReminder.morningEnabled === 'boolean' ? rawReminder.morningEnabled : true,
      eveningEnabled: typeof rawReminder.eveningEnabled === 'boolean' ? rawReminder.eveningEnabled : true,
      morningTime: resolvedMorningTime,
      eveningTime: resolvedEveningTime,
      time: resolvedEveningTime,
    },
    stageExams: {
      history: rawStageExamHistory,
    },
    vocab: {
      ...def.vocab,
      ...(parsed.vocab || {}),
      speed: normalizeSpeed(parsed.vocab?.speed, def.vocab.speed),
      autoPlayAudio: typeof parsed.vocab?.autoPlayAudio === 'boolean' ? parsed.vocab.autoPlayAudio : true,
      srs: parsed.vocab?.srs && typeof parsed.vocab.srs === 'object' ? { ...parsed.vocab.srs } : {},
      customItems: Array.isArray(parsed.vocab?.customItems) ? parsed.vocab.customItems : [],
      masteredIpaIds: Array.isArray(parsed.vocab?.masteredIpaIds)
        ? parsed.vocab.masteredIpaIds.filter((id) => typeof id === 'string' && id)
        : [],
    },
    grammar: {
      ...def.grammar,
      ...(parsed.grammar || {}),
      answers: parsed.grammar?.answers && typeof parsed.grammar.answers === 'object' ? { ...parsed.grammar.answers } : {},
      mistakeIds: Array.isArray(parsed.grammar?.mistakeIds) ? parsed.grammar.mistakeIds : [],
      mistakeTags:
        parsed.grammar?.mistakeTags &&
        typeof parsed.grammar.mistakeTags === 'object' &&
        !Array.isArray(parsed.grammar.mistakeTags)
          ? { ...parsed.grammar.mistakeTags }
          : {},
      customQuestions: Array.isArray(parsed.grammar?.customQuestions) ? parsed.grammar.customQuestions : [],
    },
    listening: {
      ...def.listening,
      ...(parsed.listening || {}),
      speed: normalizeSpeed(parsed.listening?.speed, def.listening.speed),
      inputMode: parsed.listening?.inputMode === 'typing' ? 'typing' : 'wordbank',
      shadowPauseSec: [3, 5, 8].includes(Number(parsed.listening?.shadowPauseSec))
        ? Number(parsed.listening.shadowPauseSec)
        : 5,
      completedIds: Array.isArray(parsed.listening?.completedIds) ? parsed.listening.completedIds : [],
      customItems: rawListeningCustom.map(stripBlobAudioUrl),
    },
    gamification: {
      ...def.gamification,
      xp: toNonNegInt(rawGam.xp),
      combo: toNonNegInt(rawGam.combo),
      bestCombo: toNonNegInt(rawGam.bestCombo),
      maxStreak: Math.max(toNonNegInt(rawGam.maxStreak), streakCount),
      perfectDays: toNonNegInt(rawGam.perfectDays),
      unlockedBadges: Array.isArray(rawGam.unlockedBadges)
        ? rawGam.unlockedBadges.filter((id) => typeof id === 'string' && id.trim())
        : [],
      dailyQuests:
        rawGam.dailyQuests && typeof rawGam.dailyQuests === 'object' && !Array.isArray(rawGam.dailyQuests)
          ? { ...rawGam.dailyQuests }
          : {},
    },
    settings: {
      ...def.settings,
      ...(parsed.settings || {}),
      geminiModel: normalizedModel,
      soundEnabled: typeof parsed.settings?.soundEnabled === 'boolean' ? parsed.settings.soundEnabled : true,
    },
    reading: {
      answers:
        parsed.reading?.answers && typeof parsed.reading.answers === 'object' && !Array.isArray(parsed.reading.answers)
          ? { ...parsed.reading.answers }
          : {},
      customPassages: Array.isArray(parsed.reading?.customPassages) ? parsed.reading.customPassages : [],
    },
    quickChecks: {
      history: Array.isArray(parsed.quickChecks?.history) ? parsed.quickChecks.history.slice(0, 20) : [],
    },
    notebook: Array.isArray(parsed.notebook) ? parsed.notebook : [],
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return reconcileStreakFreeze(getDefaultState(), getTodayKey());
    return reconcileStreakFreeze(mergeWithDefault(JSON.parse(raw)), getTodayKey());
  } catch {
    return reconcileStreakFreeze(getDefaultState(), getTodayKey());
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function diffCalendarDays(fromKey, toKey) {
  if (!fromKey || !toKey) return Infinity;
  const [fy, fm, fd] = String(fromKey).split('-').map(Number);
  const [ty, tm, td] = String(toKey).split('-').map(Number);
  if (![fy, fm, fd, ty, tm, td].every(Number.isFinite)) return Infinity;
  const fromDate = new Date(fy, fm - 1, fd);
  const toDate = new Date(ty, tm - 1, td);
  return Math.round((toDate - fromDate) / 86400000);
}

function addDaysToKey(dateKey, offsetDays) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offsetDays);
  return getTodayKey(dt);
}

export function reconcileStreakFreeze(state, todayKey = getTodayKey()) {
  const currentMonth = String(todayKey || getTodayKey()).slice(0, 7);
  const prevStreak = state?.streak || {};
  let freezeMonth = prevStreak.freezeMonth || null;
  let freezesRemaining = Number.isFinite(Number(prevStreak.freezesRemaining))
    ? Math.min(2, Math.max(0, Math.trunc(Number(prevStreak.freezesRemaining))))
    : 2;
  let frozenDates = Array.isArray(prevStreak.frozenDates) ? [...prevStreak.frozenDates] : [];
  const studyDates = Array.isArray(prevStreak.studyDates) ? prevStreak.studyDates : [];
  let changed = false;

  if (freezeMonth !== currentMonth) {
    freezeMonth = currentMonth;
    freezesRemaining = 2;
    changed = true;
  }

  // Auto-consume Streak Freeze shield if user missed 1-2 days with an active streak
  if ((prevStreak.count || 0) > 0 && prevStreak.lastStudyDate) {
    const gap = diffCalendarDays(prevStreak.lastStudyDate, todayKey);
    if (gap >= 2 && gap <= 3) {
      const missingDays = [];
      for (let i = 1; i < gap; i++) {
        const midKey = addDaysToKey(prevStreak.lastStudyDate, i);
        if (!frozenDates.includes(midKey) && !studyDates.includes(midKey)) {
          missingDays.push(midKey);
        }
      }
      if (missingDays.length > 0 && missingDays.length <= freezesRemaining) {
        freezesRemaining -= missingDays.length;
        frozenDates = [...frozenDates, ...missingDays].slice(-30);
        changed = true;
      }
    }
  }

  if (!changed) return state;
  return {
    ...state,
    streak: {
      ...prevStreak,
      freezeMonth,
      freezesRemaining,
      frozenDates,
    },
  };
}

export function getActiveStreakCount(streak, todayKey = getTodayKey()) {
  if (!streak?.count || !streak?.lastStudyDate) return 0;
  const gap = diffCalendarDays(streak.lastStudyDate, todayKey);
  if (gap <= 1 && gap >= 0) {
    return streak.count;
  }
  if (gap >= 2 && gap <= 3) {
    const frozenSet = new Set(Array.isArray(streak.frozenDates) ? streak.frozenDates : []);
    const studySet = new Set(Array.isArray(streak.studyDates) ? streak.studyDates : []);
    for (let i = 1; i < gap; i++) {
      const midKey = addDaysToKey(streak.lastStudyDate, i);
      if (!frozenSet.has(midKey) && !studySet.has(midKey)) {
        return 0;
      }
    }
    return streak.count;
  }
  return 0;
}

export function recordStudyActivity(state, area, minutesToAdd = 1) {
  const today = getTodayKey();
  const reconciled = reconcileStreakFreeze(state, today);
  const prevDay = reconciled.dailyLog[today] || {
    vocabMinutes: 0,
    grammarMinutes: 0,
    listeningMinutes: 0,
  };

  const fieldMap = {
    vocab: 'vocabMinutes',
    grammar: 'grammarMinutes',
    listening: 'listeningMinutes',
  };
  const field = fieldMap[area];
  const updatedDay = field
    ? { ...prevDay, [field]: Math.min(180, (prevDay[field] || 0) + minutesToAdd) }
    : prevDay;

  let nextStreak = reconciled.streak;
  if (reconciled.streak.lastStudyDate !== today) {
    const activeBeforeToday = getActiveStreakCount(reconciled.streak, today);
    const count = activeBeforeToday > 0 ? activeBeforeToday + 1 : 1;
    const studyDates = reconciled.streak.studyDates.includes(today)
      ? reconciled.streak.studyDates
      : [...reconciled.streak.studyDates.slice(-89), today];
    nextStreak = {
      ...reconciled.streak,
      count,
      lastStudyDate: today,
      studyDates,
    };
  }

  const prevMaxStreak = Math.max(reconciled.gamification?.maxStreak || 0, reconciled.streak?.count || 0);
  const nextMaxStreak = Math.max(prevMaxStreak, nextStreak.count || 0);

  return {
    ...reconciled,
    streak: nextStreak,
    gamification: {
      ...(reconciled.gamification || {}),
      maxStreak: nextMaxStreak,
    },
    dailyLog: {
      ...reconciled.dailyLog,
      [today]: updatedDay,
    },
  };
}

export function toggleEveningMicroStep(state, stepId, todayKey = getTodayKey()) {
  const prevDay = state.dailyLog?.[todayKey] || {
    vocabMinutes: 0,
    grammarMinutes: 0,
    listeningMinutes: 0,
  };
  const prevSteps = Array.isArray(prevDay.eveningSteps) ? prevDay.eveningSteps : [];
  const nextSteps = prevSteps.includes(stepId)
    ? prevSteps.filter((id) => id !== stepId)
    : [...prevSteps, stepId];
  return {
    ...state,
    dailyLog: {
      ...(state.dailyLog || {}),
      [todayKey]: {
        ...prevDay,
        eveningSteps: nextSteps,
      },
    },
  };
}

export function buildWeeklySummaryText(state, { activeStage, estimatedScore = 0, totalMasteredVocab = 0 } = {}) {
  const today = new Date();
  let totalMinutes = 0;
  let activeDays = 0;
  for (let i = 0; i < 7; i++) {
    const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = getTodayKey(dt);
    const log = state?.dailyLog?.[key];
    const dayMins = (log?.vocabMinutes || 0) + (log?.grammarMinutes || 0) + (log?.listeningMinutes || 0);
    totalMinutes += dayMins;
    if (dayMins > 0 || (state?.streak?.studyDates || []).includes(key)) {
      activeDays += 1;
    }
  }
  const streakCount = getActiveStreakCount(state?.streak, getTodayKey(today));
  const latestQc = state?.quickChecks?.history?.[0] || null;
  const stageText = activeStage ? `${activeStage.shortLabel} (${activeStage.scoreGoal})` : 'Chặng 1';
  const lines = [
    `Báo cáo học TOEIC 0→800 & ĐTVT 2028 (7 ngày qua)`,
    `- Đang học: Tuần ${state?.currentWeek || 1}/72 • ${stageText}`,
    `- Số ngày giữ nhịp: ${activeDays}/7 ngày (Chuỗi hiện tại: ${streakCount} ngày)`,
    `- Tổng thời gian: ${totalMinutes} phút`,
    `- Từ vựng SRS đã thuộc: ${totalMasteredVocab} từ`,
    `- Điểm ước tính: ${estimatedScore} TOEIC`,
  ];
  if (latestQc) {
    lines.push(`- Kiểm tra nhanh 10p gần nhất: ${latestQc.correctCount}/${latestQc.totalCount} (${latestQc.accuracyPct}%)`);
  }
  lines.push(`Cùng giữ chuỗi nhé!`);
  return lines.join('\n');
}

export function setBusyDayMode(state, busyMode, todayKey = getTodayKey()) {
  const prevDay = state.dailyLog?.[todayKey] || {
    vocabMinutes: 0,
    grammarMinutes: 0,
    listeningMinutes: 0,
  };
  return {
    ...state,
    dailyLog: {
      ...(state.dailyLog || {}),
      [todayKey]: {
        ...prevDay,
        busyMode: Boolean(busyMode),
      },
    },
  };
}

export function calculateEstimatedScore(state, totalVocabCount, totalGrammarCount, totalListeningCount) {
  const srsValues = Object.values(state.vocab?.srs || {});
  const masteredVocab = srsValues.filter((r) => r?.status === 'mastered').length;
  const learningVocab = srsValues.filter((r) => r?.status === 'learning').length;
  const effectiveVocab = masteredVocab + learningVocab * 0.45;

  const grammarCorrect =
    Object.values(state.grammar?.answers || {}).filter((a) => a?.isCorrect).length +
    Object.values(state.reading?.answers || {}).filter((a) => a?.isCorrect).length;
  const listeningDone = (state.listening?.completedIds || []).length;

  // Keep Stage 1 (0 -> 350) baseline identical to the original app formula so existing users keep their score
  const baseVocab = Math.min(totalVocabCount || 30, 30);
  const baseGrammar = Math.min(totalGrammarCount || 30, 30);
  const baseListening = Math.min(totalListeningCount || 15, 15);

  const vocabBaseRatio = baseVocab > 0 ? Math.min(1, effectiveVocab / baseVocab) : 0;
  const grammarBaseRatio = baseGrammar > 0 ? Math.min(1, grammarCorrect / baseGrammar) : 0;
  const listeningBaseRatio = baseListening > 0 ? Math.min(1, listeningDone / baseListening) : 0;

  const baseScore = vocabBaseRatio * 120 + grammarBaseRatio * 120 + listeningBaseRatio * 110;

  // Bonus progress beyond Stage 1 towards 800 TOEIC (+450 points)
  const extraVocabRatio = Math.min(1, Math.max(0, effectiveVocab - baseVocab) / 270);
  const extraGrammarRatio = Math.min(1, Math.max(0, grammarCorrect - baseGrammar) / 180);
  const extraListeningRatio = Math.min(1, Math.max(0, listeningDone - baseListening) / 120);
  const extraScore = extraVocabRatio * 150 + extraGrammarRatio * 150 + extraListeningRatio * 150;

  const studyScore = Math.round(baseScore + extraScore);

  // Use best TOEIC stage mock test score (stage-1 .. stage-4) if higher
  const historyMap = state.stageExams?.history || {};
  let bestMockToeic = 0;
  for (const stageId of ['stage-1', 'stage-2', 'stage-3', 'stage-4']) {
    const attempts = Array.isArray(historyMap[stageId]) ? historyMap[stageId] : [];
    for (const attempt of attempts) {
      if (attempt?.scoreType !== 'career' && Number(attempt?.score) > bestMockToeic) {
        bestMockToeic = Number(attempt.score);
      }
    }
  }

  return Math.min(865, Math.max(0, Math.max(studyScore, bestMockToeic)));
}

function downloadJsonFile(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportBackupJson(state) {
  downloadJsonFile(
    {
      app: 'TOEIC-800-DTVT',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    `toeic-800-backup-${getTodayKey()}.json`
  );
}

export function exportContentPackJson(state) {
  downloadJsonFile(
    {
      app: 'TOEIC-800-Content-Pack',
      exportedAt: new Date().toISOString(),
      content: {
        vocab: state.vocab?.customItems || [],
        grammar: state.grammar?.customQuestions || [],
        listening: (state.listening?.customItems || []).map(stripBlobAudioUrl),
        reading: state.reading?.customPassages || [],
      },
    },
    `toeic-800-bo-de-${getTodayKey()}.json`
  );
}

export function mergeContentPack(
  currentState,
  parsed,
  existingSeeds = { vocab: [], grammar: [], listening: [], reading: [] }
) {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'File JSON không hợp lệ.' };
  }

  let rawVocab = [];
  let rawGrammar = [];
  let rawListening = [];
  let rawReading = [];

  if (parsed.content && typeof parsed.content === 'object') {
    rawVocab = Array.isArray(parsed.content.vocab) ? parsed.content.vocab : [];
    rawGrammar = Array.isArray(parsed.content.grammar) ? parsed.content.grammar : [];
    rawListening = Array.isArray(parsed.content.listening) ? parsed.content.listening : [];
    rawReading = Array.isArray(parsed.content.reading) ? parsed.content.reading : [];
  } else {
    const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    const hasPackFields =
      candidate.vocab?.customItems ||
      candidate.grammar?.customQuestions ||
      candidate.listening?.customItems ||
      candidate.reading?.customPassages;
    if (!hasPackFields) {
      return { ok: false, error: 'File không đúng định dạng bộ đề TOEIC.' };
    }
    rawVocab = Array.isArray(candidate.vocab?.customItems) ? candidate.vocab.customItems : [];
    rawGrammar = Array.isArray(candidate.grammar?.customQuestions) ? candidate.grammar.customQuestions : [];
    rawListening = Array.isArray(candidate.listening?.customItems) ? candidate.listening.customItems : [];
    rawReading = Array.isArray(candidate.reading?.customPassages) ? candidate.reading.customPassages : [];
  }

  const seedVocab = Array.isArray(existingSeeds.vocab) ? existingSeeds.vocab : [];
  const seedGrammarRaw = Array.isArray(existingSeeds.grammar) ? existingSeeds.grammar : [];
  const seedGrammar = seedGrammarRaw.flatMap((entry) =>
    Array.isArray(entry?.questions) ? entry.questions : entry?.sentence ? [entry] : []
  );
  const seedListening = Array.isArray(existingSeeds.listening) ? existingSeeds.listening : [];

  const curVocab = currentState.vocab?.customItems || [];
  const curGrammar = currentState.grammar?.customQuestions || [];
  const curListening = currentState.listening?.customItems || [];

  const now = Date.now();
  let skipped = 0;

  // Vocab deduplication
  const existingWords = new Set(
    [...seedVocab, ...curVocab].map((w) => String(w?.word || '').toLowerCase().trim()).filter(Boolean)
  );
  const existingVocabIds = new Set([...seedVocab, ...curVocab].map((w) => w?.id).filter(Boolean));
  const addedVocab = [];

  rawVocab.forEach((item, idx) => {
    const word = String(item?.word || '').trim();
    const meaning = String(item?.meaning || '').trim();
    const key = word.toLowerCase();
    if (!word || !meaning || existingWords.has(key)) {
      skipped++;
      return;
    }
    existingWords.add(key);
    let id = String(item?.id || '').trim();
    if (!id || existingVocabIds.has(id)) {
      id = `pack-v-${now}-${idx}`;
    }
    existingVocabIds.add(id);
    const normalizedWeek = normalizeWeek(item?.week, 1);
    addedVocab.push({
      id,
      week: normalizedWeek,
      word,
      ipa: String(item?.ipa || '').trim() || '/.../',
      pos: String(item?.pos || 'n').trim(),
      meaning,
      example: String(item?.example || `We use "${word}" at the office.`).trim(),
      exampleVi: String(item?.exampleVi || '').trim(),
      collocation: String(item?.collocation || '').trim(),
      paraphrase: String(item?.paraphrase || '').trim(),
      stage: String(item?.stage || '').trim() || inferStageIdFromWeek(normalizedWeek),
      tag: normalizeVocabTag(item?.tag),
      isCustom: true,
    });
  });

  // Grammar Part 5 deduplication
  const existingSentences = new Set(
    [...seedGrammar, ...curGrammar].map((q) => String(q?.sentence || '').toLowerCase().trim()).filter(Boolean)
  );
  const existingGrammarIds = new Set([...seedGrammar, ...curGrammar].map((q) => q?.id).filter(Boolean));
  const addedGrammar = [];

  rawGrammar.forEach((item, idx) => {
    const sentence = String(item?.sentence || '').trim();
    const options = Array.isArray(item?.options)
      ? item.options.map((o) => String(o || '').trim()).filter(Boolean).slice(0, 4)
      : [];
    const correctIndex = Number(item?.correctIndex);
    const key = sentence.toLowerCase();
    if (
      !sentence ||
      options.length < 2 ||
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex >= options.length ||
      existingSentences.has(key)
    ) {
      skipped++;
      return;
    }
    existingSentences.add(key);
    let id = String(item?.id || '').trim();
    if (!id || existingGrammarIds.has(id)) {
      id = `pack-g-${now}-${idx}`;
    }
    existingGrammarIds.add(id);
    const exp = item?.explanation && typeof item.explanation === 'object' ? item.explanation : {};
    addedGrammar.push({
      id,
      week: normalizeWeek(item?.week, 1),
      lessonId: 'custom',
      sentence,
      options,
      correctIndex,
      explanation: {
        translation: String(exp.translation || '').trim(),
        signal: String(exp.signal || '').trim(),
        trapReason: String(exp.trapReason || '').trim(),
        quickTip: String(exp.quickTip || '').trim(),
      },
      isCustom: true,
    });
  });

  // Listening deduplication
  const existingTranscripts = new Set(
    [...seedListening, ...curListening].map((x) => String(x?.transcript || '').toLowerCase().trim()).filter(Boolean)
  );
  const existingListeningIds = new Set([...seedListening, ...curListening].map((x) => x?.id).filter(Boolean));
  const addedListening = [];

  rawListening.forEach((item, idx) => {
    const transcript = String(item?.transcript || '').trim();
    const key = transcript.toLowerCase();
    if (!transcript || existingTranscripts.has(key)) {
      skipped++;
      return;
    }
    existingTranscripts.add(key);
    let id = String(item?.id || '').trim();
    if (!id || existingListeningIds.has(id)) {
      id = `pack-l-${now}-${idx}`;
    }
    existingListeningIds.add(id);
    const cleaned = stripBlobAudioUrl(item);
    const normalizedQuestions = normalizeListeningQuestions(item?.questions, id);
    addedListening.push({
      id,
      week: normalizeWeek(item?.week, 1),
      part: normalizeListeningPart(item?.part),
      title: String(item?.title || `Đề chia sẻ #${idx + 1}`).trim(),
      transcript,
      questionEn: String(item?.questionEn || '').trim(),
      answerEn: String(item?.answerEn || '').trim(),
      translation: String(item?.translation || '').trim() || 'Chưa có bản dịch.',
      audioUrl: typeof cleaned?.audioUrl === 'string' ? cleaned.audioUrl : '',
      keywords: Array.isArray(item?.keywords) ? item.keywords : [],
      ...(normalizedQuestions.length > 0 ? { questions: normalizedQuestions } : {}),
      isCustom: true,
    });
  });

  // Reading passages deduplication
  const seedReading = Array.isArray(existingSeeds.reading) ? existingSeeds.reading : [];
  const curReading = currentState.reading?.customPassages || [];
  const existingReadingTitles = new Set(
    [...seedReading, ...curReading].map((p) => String(p?.title || '').toLowerCase().trim()).filter(Boolean)
  );
  const existingReadingIds = new Set([...seedReading, ...curReading].map((p) => p?.id).filter(Boolean));
  const addedReading = [];

  rawReading.forEach((item, idx) => {
    const norm = normalizeReadingPassage(item, `pack-r-${now}-${idx}`, 20);
    if (!norm || existingReadingTitles.has(norm.title.toLowerCase())) {
      skipped++;
      return;
    }
    existingReadingTitles.add(norm.title.toLowerCase());
    let id = norm.id;
    if (!id || existingReadingIds.has(id)) {
      id = `pack-r-${now}-${idx}`;
    }
    existingReadingIds.add(id);
    addedReading.push({ ...norm, id });
  });

  const nextState = {
    ...currentState,
    vocab: {
      ...currentState.vocab,
      customItems: [...curVocab, ...addedVocab],
    },
    grammar: {
      ...currentState.grammar,
      customQuestions: [...curGrammar, ...addedGrammar],
    },
    listening: {
      ...currentState.listening,
      customItems: [...curListening, ...addedListening],
    },
    reading: {
      ...(currentState.reading || { answers: {}, customPassages: [] }),
      customPassages: [...curReading, ...addedReading],
    },
  };

  return {
    ok: true,
    state: nextState,
    added: {
      vocab: addedVocab.length,
      grammar: addedGrammar.length,
      listening: addedListening.length,
      reading: addedReading.length,
    },
    skipped,
  };
}

export async function copyTextToClipboard(text) {
  const value = String(text ?? '');
  if (!value) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to legacy copy
  }

  const previousFocus = document.activeElement;
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

export function validateBackupData(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'File JSON không hợp lệ.' };
  }
  const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!('vocab' in candidate) && !('grammar' in candidate) && !('settings' in candidate)) {
    return { ok: false, error: 'File không đúng định dạng sao lưu của ứng dụng TOEIC.' };
  }
  return { ok: true, state: mergeWithDefault(candidate) };
}
