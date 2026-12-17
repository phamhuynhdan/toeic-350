export const STORAGE_KEY = 'toeic350_app_state_v1';

export const ALLOWED_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-neon',
];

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
    },
    dailyLog: {},
    reminder: {
      time: '20:00',
      enabled: false,
      lastNotifiedDate: null,
    },
    vocab: {
      srs: {},
      customItems: [],
      speed: 1.0,
    },
    grammar: {
      answers: {},
      mistakeIds: [],
    },
    listening: {
      completedIds: [],
      customItems: [],
      speed: 1.0,
      accent: 'en-US',
      voiceURI: '',
    },
    settings: {
      geminiApiKey: '',
      geminiModel: 'gemini-4-hydrogen',
    },
    notebook: [],
  };
}

function mergeWithDefault(parsed) {
  const def = getDefaultState();
  if (!parsed || typeof parsed !== 'object') return def;
  const savedModel = parsed.settings?.geminiModel || def.settings.geminiModel;
  const normalizedModel = /^gemini-(1\.5|2\.0|2\.5)-/.test(savedModel)
    ? def.settings.geminiModel
    : savedModel;

  return {
    ...def,
    ...parsed,
    streak: { ...def.streak, ...(parsed.streak || {}) },
    dailyLog: { ...(parsed.dailyLog || {}) },
    reminder: { ...def.reminder, ...(parsed.reminder || {}) },
    vocab: {
      ...def.vocab,
      ...(parsed.vocab || {}),
      srs: { ...(parsed.vocab?.srs || {}) },
      customItems: Array.isArray(parsed.vocab?.customItems) ? parsed.vocab.customItems : [],
    },
    grammar: {
      ...def.grammar,
      ...(parsed.grammar || {}),
      answers: { ...(parsed.grammar?.answers || {}) },
      mistakeIds: Array.isArray(parsed.grammar?.mistakeIds) ? parsed.grammar.mistakeIds : [],
    },
    listening: {
      ...def.listening,
      ...(parsed.listening || {}),
      completedIds: Array.isArray(parsed.listening?.completedIds) ? parsed.listening.completedIds : [],
      customItems: Array.isArray(parsed.listening?.customItems) ? parsed.listening.customItems : [],
    },
    settings: { ...def.settings, ...(parsed.settings || {}), geminiModel: normalizedModel },
    notebook: Array.isArray(parsed.notebook) ? parsed.notebook : [],
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    return mergeWithDefault(JSON.parse(raw));
  } catch {
    return getDefaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors safely
  }
}

function isYesterday(prevKey, todayKey) {
  if (!prevKey) return false;
  const [py, pm, pd] = prevKey.split('-').map(Number);
  const prev = new Date(py, pm - 1, pd);
  prev.setDate(prev.getDate() + 1);
  return getTodayKey(prev) === todayKey;
}

export function recordStudyActivity(state, area, minutesToAdd = 1) {
  const today = getTodayKey();
  const prevDay = state.dailyLog[today] || {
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

  let nextStreak = state.streak;
  if (state.streak.lastStudyDate !== today) {
    const count = isYesterday(state.streak.lastStudyDate, today)
      ? state.streak.count + 1
      : 1;
    const studyDates = state.streak.studyDates.includes(today)
      ? state.streak.studyDates
      : [...state.streak.studyDates.slice(-89), today];
    nextStreak = {
      count,
      lastStudyDate: today,
      studyDates,
    };
  }

  return {
    ...state,
    streak: nextStreak,
    dailyLog: {
      ...state.dailyLog,
      [today]: updatedDay,
    },
  };
}

export function calculateEstimatedScore(state, totalVocabCount, totalGrammarCount, totalListeningCount) {
  const srsValues = Object.values(state.vocab.srs || {});
  const masteredVocab = srsValues.filter((r) => r.status === 'mastered').length;
  const learningVocab = srsValues.filter((r) => r.status === 'learning').length;
  const vocabRatio = totalVocabCount > 0
    ? Math.min(1, (masteredVocab + learningVocab * 0.45) / totalVocabCount)
    : 0;

  const grammarCorrect = Object.values(state.grammar.answers || {}).filter((a) => a.isCorrect).length;
  const grammarRatio = totalGrammarCount > 0
    ? Math.min(1, grammarCorrect / totalGrammarCount)
    : 0;

  const listeningDone = (state.listening.completedIds || []).length;
  const listeningRatio = totalListeningCount > 0
    ? Math.min(1, listeningDone / totalListeningCount)
    : 0;

  const score = Math.round(vocabRatio * 120 + grammarRatio * 120 + listeningRatio * 110);
  return Math.min(350, Math.max(0, score));
}

export function exportBackupJson(state) {
  const payload = {
    app: 'TOEIC-350-12-Weeks',
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `toeic-350-backup-${getTodayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function validateBackupData(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'File JSON không hợp lệ.' };
  }
  const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!('vocab' in candidate) && !('grammar' in candidate) && !('settings' in candidate)) {
    return { ok: false, error: 'File không đúng định dạng sao lưu của TOEIC 350.' };
  }
  return { ok: true, state: mergeWithDefault(candidate) };
}
