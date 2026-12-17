export const STORAGE_KEY = 'toeic350_app_state_v1';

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
      customQuestions: [],
    },
    listening: {
      completedIds: [],
      customItems: [],
      speed: 1.0,
      accent: 'en-US',
    },
    settings: {
      geminiApiKey: '',
      geminiModel: 'gemini-4-hydrogen',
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

function normalizeWeek(value, fallback = 1) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(12, Math.max(1, Math.trunc(num)));
}

function normalizeSpeed(value, fallback = 1.0) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function mergeWithDefault(parsed) {
  const def = getDefaultState();
  if (!parsed || typeof parsed !== 'object') return def;
  const savedModel = parsed.settings?.geminiModel || def.settings.geminiModel;
  const normalizedModel = ALLOWED_GEMINI_MODELS.includes(savedModel)
    ? savedModel
    : def.settings.geminiModel;

  const rawListeningCustom = Array.isArray(parsed.listening?.customItems)
    ? parsed.listening.customItems
    : [];

  return {
    ...def,
    ...parsed,
    currentWeek: normalizeWeek(parsed.currentWeek, def.currentWeek),
    streak: {
      ...def.streak,
      ...(parsed.streak || {}),
      count: Number.isFinite(Number(parsed.streak?.count)) ? Math.max(0, Number(parsed.streak.count)) : 0,
      studyDates: Array.isArray(parsed.streak?.studyDates) ? parsed.streak.studyDates : [],
    },
    dailyLog: parsed.dailyLog && typeof parsed.dailyLog === 'object' ? { ...parsed.dailyLog } : {},
    reminder: { ...def.reminder, ...(parsed.reminder || {}) },
    vocab: {
      ...def.vocab,
      ...(parsed.vocab || {}),
      speed: normalizeSpeed(parsed.vocab?.speed, def.vocab.speed),
      srs: parsed.vocab?.srs && typeof parsed.vocab.srs === 'object' ? { ...parsed.vocab.srs } : {},
      customItems: Array.isArray(parsed.vocab?.customItems) ? parsed.vocab.customItems : [],
    },
    grammar: {
      ...def.grammar,
      ...(parsed.grammar || {}),
      answers: parsed.grammar?.answers && typeof parsed.grammar.answers === 'object' ? { ...parsed.grammar.answers } : {},
      mistakeIds: Array.isArray(parsed.grammar?.mistakeIds) ? parsed.grammar.mistakeIds : [],
      customQuestions: Array.isArray(parsed.grammar?.customQuestions) ? parsed.grammar.customQuestions : [],
    },
    listening: {
      ...def.listening,
      ...(parsed.listening || {}),
      speed: normalizeSpeed(parsed.listening?.speed, def.listening.speed),
      completedIds: Array.isArray(parsed.listening?.completedIds) ? parsed.listening.completedIds : [],
      customItems: rawListeningCustom.map(stripBlobAudioUrl),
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
    return true;
  } catch {
    return false;
  }
}

function isYesterday(prevKey, todayKey) {
  if (!prevKey) return false;
  const [py, pm, pd] = prevKey.split('-').map(Number);
  const prev = new Date(py, pm - 1, pd);
  prev.setDate(prev.getDate() + 1);
  return getTodayKey(prev) === todayKey;
}

export function getActiveStreakCount(streak, todayKey = getTodayKey()) {
  if (!streak?.count || !streak?.lastStudyDate) return 0;
  if (streak.lastStudyDate === todayKey || isYesterday(streak.lastStudyDate, todayKey)) {
    return streak.count;
  }
  return 0;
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
      app: 'TOEIC-350-12-Weeks',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    `toeic-350-backup-${getTodayKey()}.json`
  );
}

export function exportContentPackJson(state) {
  downloadJsonFile(
    {
      app: 'TOEIC-350-Content-Pack',
      exportedAt: new Date().toISOString(),
      content: {
        vocab: state.vocab?.customItems || [],
        grammar: state.grammar?.customQuestions || [],
        listening: (state.listening?.customItems || []).map(stripBlobAudioUrl),
      },
    },
    `toeic-350-bo-de-${getTodayKey()}.json`
  );
}

export function mergeContentPack(currentState, parsed, existingSeeds = { vocab: [], grammar: [], listening: [] }) {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'File JSON không hợp lệ.' };
  }

  let rawVocab = [];
  let rawGrammar = [];
  let rawListening = [];

  if (parsed.content && typeof parsed.content === 'object') {
    rawVocab = Array.isArray(parsed.content.vocab) ? parsed.content.vocab : [];
    rawGrammar = Array.isArray(parsed.content.grammar) ? parsed.content.grammar : [];
    rawListening = Array.isArray(parsed.content.listening) ? parsed.content.listening : [];
  } else {
    const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    const hasPackFields =
      candidate.vocab?.customItems ||
      candidate.grammar?.customQuestions ||
      candidate.listening?.customItems;
    if (!hasPackFields) {
      return { ok: false, error: 'File không đúng định dạng bộ đề TOEIC 350.' };
    }
    rawVocab = Array.isArray(candidate.vocab?.customItems) ? candidate.vocab.customItems : [];
    rawGrammar = Array.isArray(candidate.grammar?.customQuestions) ? candidate.grammar.customQuestions : [];
    rawListening = Array.isArray(candidate.listening?.customItems) ? candidate.listening.customItems : [];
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
    addedVocab.push({
      id,
      week: normalizeWeek(item?.week, 1),
      word,
      ipa: String(item?.ipa || '').trim() || '/.../',
      pos: String(item?.pos || 'n').trim(),
      meaning,
      example: String(item?.example || `We use "${word}" at the office.`).trim(),
      exampleVi: String(item?.exampleVi || '').trim(),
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
    addedListening.push({
      id,
      week: normalizeWeek(item?.week, 1),
      part: Number(item?.part) === 2 ? 2 : 1,
      title: String(item?.title || `Đề chia sẻ #${idx + 1}`).trim(),
      transcript,
      questionEn: String(item?.questionEn || '').trim(),
      answerEn: String(item?.answerEn || '').trim(),
      translation: String(item?.translation || '').trim() || 'Chưa có bản dịch.',
      audioUrl: typeof cleaned?.audioUrl === 'string' ? cleaned.audioUrl : '',
      keywords: Array.isArray(item?.keywords) ? item.keywords : [],
      isCustom: true,
    });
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
  };

  return {
    ok: true,
    state: nextState,
    added: {
      vocab: addedVocab.length,
      grammar: addedGrammar.length,
      listening: addedListening.length,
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
    return { ok: false, error: 'File không đúng định dạng sao lưu của TOEIC 350.' };
  }
  return { ok: true, state: mergeWithDefault(candidate) };
}
