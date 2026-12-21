import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildDuoLesson,
  makeBlankSentence,
} from '../src/utils/vocabLesson.js';
import {
  buildWordBankTokens,
  compareDictation,
  getNextHintAction,
  shuffleWordBank,
} from '../src/utils/dictation.js';
import {
  BADGES,
  DAILY_ALL_BONUS_XP,
  LEVELS,
  applyRewardEvent,
  getLevelInfo,
  getTodayQuestState,
} from '../src/utils/gamification.js';
import { generateDailyReminderICS } from '../src/utils/ics.js';
import {
  STORAGE_KEY,
  buildWeeklySummaryText,
  calculateEstimatedScore,
  getActiveStreakCount,
  getDefaultState,
  getStageForWeek,
  getTodayKey,
  mergeContentPack,
  mergeWithDefault,
  normalizeWeek,
  reconcileStreakFreeze,
  recordStudyActivity,
  setBusyDayMode,
  toggleEveningMicroStep,
} from '../src/utils/storage.js';
import {
  buildSyncShareUrl,
  decideSyncAction,
  extractSyncConfigFromHash,
  fetchRemoteProgress,
  isEffectivelyEmptyState,
  mergeRemoteIntoLocal,
  normalizeSyncApiUrl,
  pushRemoteProgress,
  serializeSyncState,
  stripVolatileFieldsForSync,
} from '../src/utils/cloudSync.js';
import syncWorker, {
  authenticateSyncCode,
  resolveCorsOrigin,
} from '../sync-worker/src/index.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

const roadmap = readJson('src/data/roadmap.json');
const vocabSeed = readJson('src/data/vocab.json');
const listeningSeed = readJson('src/data/listening.json');
const readingSeed = readJson('src/data/reading.json');
const ipaSeed = readJson('src/data/ipa.json');
const dtvtBitesSeed = readJson('src/data/dtvtBites.json');
const stageExamsSeed = readJson('src/data/stageExams.json');

// 1. Storage key must remain intact for 2-user localStorage preservation
assert.equal(STORAGE_KEY, 'toeic350_app_state_v1');

// 2. Roadmap 5 stages & 72 weeks + normalizeWeek
assert.equal(roadmap.stages.length, 5);
assert.equal(roadmap.weeks.length, 72);
assert.equal(normalizeWeek(0), 1);
assert.equal(normalizeWeek(52), 52);
assert.equal(normalizeWeek(100), 72);
assert.equal(getStageForWeek(5, roadmap.stages, roadmap.weeks).id, 'stage-1');
assert.equal(getStageForWeek(18, roadmap.stages, roadmap.weeks).id, 'stage-2');
assert.equal(getStageForWeek(30, roadmap.stages, roadmap.weeks).id, 'stage-3');
assert.equal(getStageForWeek(45, roadmap.stages, roadmap.weeks).id, 'stage-4');
assert.equal(getStageForWeek(60, roadmap.stages, roadmap.weeks).id, 'stage-5');

// 3. Vocab seed, 44 IPA, reading passages, DTVT bites checks
assert.ok(vocabSeed.length >= 40);
assert.ok(vocabSeed.some((v) => v.tag === 'toeic' && v.collocation && v.paraphrase));
assert.ok(vocabSeed.filter((v) => v.tag === 'et-telecom').length >= 5);

assert.equal(ipaSeed.length, 44);
assert.equal(new Set(ipaSeed.map((x) => x.id)).size, 44);
assert.equal(new Set(ipaSeed.map((x) => x.symbol)).size, 44);
assert.equal(ipaSeed.filter((x) => x.group === 'monophthong').length, 12);
assert.equal(ipaSeed.filter((x) => x.group === 'diphthong').length, 8);
assert.equal(ipaSeed.filter((x) => x.group === 'consonant').length, 24);

assert.equal(readingSeed.length, 6);
assert.equal(readingSeed.filter((r) => r.category === 'part6').length, 2);
assert.equal(readingSeed.filter((r) => r.category === 'part7').length, 2);
assert.equal(readingSeed.filter((r) => r.category === 'datasheet').length, 2);
for (const p of readingSeed) {
  assert.ok(p.title && p.passage && Array.isArray(p.paraphrases) && p.paraphrases.length >= 2);
  assert.ok(Array.isArray(p.questions) && p.questions.length >= 2);
  for (const q of p.questions) {
    assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length);
  }
}

assert.equal(dtvtBitesSeed.length, 12);
for (const b of dtvtBitesSeed) {
  assert.ok(b.topic && Array.isArray(b.terms) && b.terms.length === 2 && b.sampleEn && b.sampleVi);
}

// 4. Vocab lesson builder checks
{
  const depart = vocabSeed.find((w) => w.word === 'depart');
  assert.ok(depart, 'depart should exist in seed vocab');
  assert.equal(makeBlankSentence(depart.example, depart.word), null, 'inflected "departs" must not match "depart"');

  const meeting = vocabSeed.find((w) => w.word === 'meeting');
  const meetingBlank = makeBlankSentence(meeting.example, meeting.word);
  assert.ok(meetingBlank && meetingBlank.blanked.includes('_______'));

  for (let run = 0; run < 5; run++) {
    const lesson = buildDuoLesson(vocabSeed, {}, { weekFilter: 'all', maxSteps: 8 });
    assert.equal(lesson.length, 8);
    const types = new Set(lesson.map((s) => s.type));
    assert.ok(types.has('match_pairs'));
    assert.ok(types.has('choose_meaning') && types.has('choose_word') && types.has('listen_choose'));
    for (const step of lesson) {
      if (step.type === 'match_pairs') {
        assert.equal(step.words.length, 4);
      } else {
        assert.equal(step.options.length, 4);
        assert.equal(new Set(step.options.map((o) => o.label.toLowerCase())).size, 4);
        assert.equal(step.options.filter((o) => o.isCorrect).length, 1);
      }
    }
  }

  const smallLesson = buildDuoLesson(vocabSeed.slice(0, 2), {}, { weekFilter: 'all', maxSteps: 6 });
  assert.ok(smallLesson.length > 0 && smallLesson.every((s) => s.type !== 'match_pairs' && s.options.length === 2));
}

// 5. Listening seed (Part 1-4) & Dictation Word Bank (stripping Woman:/Man: prefixes)
{
  assert.equal(listeningSeed.length, 19);
  const p3 = listeningSeed.filter((x) => x.part === 3);
  const p4 = listeningSeed.filter((x) => x.part === 4);
  assert.ok(p3.length >= 2 && p4.length >= 2);
  for (const item of [...p3, ...p4]) {
    assert.ok(Array.isArray(item.questions) && item.questions.length >= 2);
    for (const q of item.questions) {
      assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length);
    }
  }

  for (const item of listeningSeed) {
    const tokens = buildWordBankTokens(item.transcript);
    assert.ok(tokens.length >= 4, `${item.id} should tokenize cleanly`);
    assert.ok(
      !tokens.some((t) => /^(woman|man)$/i.test(t.norm) && /:\s*/.test(item.transcript) && t.raw.includes(':')),
      `${item.id} must not include speaker prefix token`
    );
    const shuffled = shuffleWordBank(tokens, item.id);
    assert.equal(shuffled.length, tokens.length);
    const assembled = tokens.map((t) => t.display).join(' ');
    const diff = compareDictation(item.transcript, assembled);
    assert.equal(diff.accuracy, 100, `Word bank for ${item.id} got ${diff.accuracy}%`);
  }

  const l16Tokens = buildWordBankTokens(listeningSeed.find((i) => i.id === 'l16').transcript);
  assert.equal(l16Tokens[0].norm, 'hi', 'Part 3 transcript must strip "Woman:" prefix');

  const l01Tokens = buildWordBankTokens('A woman is typing on a laptop.');
  assert.equal(l01Tokens[0].display, 'a');
  const bank = shuffleWordBank(l01Tokens, 'l01');
  const wrongFirst = bank.find((t) => t.norm !== 'a');
  const hint1 = getNextHintAction(l01Tokens, [wrongFirst.id], bank);
  assert.equal(bank.find((t) => t.id === hint1.nextSelectedIds[0]).norm, 'a');
}

// 6. Legacy migration, Score preservation, Busy Day Mode, Streak Freeze, Micro-sessions, ICS, Content Pack, Summary
{
  const legacyV1 = {
    version: 1,
    currentWeek: 5,
    streak: { count: 4, lastStudyDate: '2026-12-20', studyDates: ['2026-12-20'] },
    dailyLog: {},
    reminder: { time: '21:15', enabled: true, lastNotifiedDate: null },
    vocab: { srs: { v01: { status: 'mastered' }, v02: { status: 'learning' } }, customItems: [], speed: 0.8 },
    grammar: { answers: { 'g1-q1': { isCorrect: true }, 'g1-q2': { isCorrect: true } }, mistakeIds: [], customQuestions: [] },
    listening: { completedIds: ['l01', 'l02'], customItems: [], speed: 1.0, accent: 'en-GB' },
    settings: { geminiApiKey: 'test', geminiModel: 'gemini-4-hydrogen' },
    notebook: [],
  };
  const migrated = mergeWithDefault(legacyV1);
  assert.equal(migrated.gamification.maxStreak, 4);
  assert.equal(migrated.reminder.eveningTime, '21:15');
  assert.equal(migrated.reminder.morningTime, '05:30');
  assert.deepEqual(migrated.vocab.masteredIpaIds, []);
  assert.deepEqual(migrated.grammar.mistakeTags, {});
  assert.equal(migrated.listening.shadowPauseSec, 5);
  assert.equal(migrated.streak.freezesRemaining, 2);
  assert.deepEqual(migrated.reading, { answers: {}, customPassages: [] });
  assert.deepEqual(migrated.quickChecks, { history: [] });

  // Score baseline unchanged when new seed items exist
  const baseOld = calculateEstimatedScore(migrated, 30, 30, 15);
  const baseNew = calculateEstimatedScore(migrated, vocabSeed.length, 30, listeningSeed.length);
  assert.equal(baseNew, baseOld);

  // Higher TOEIC mock test raises estimated score
  assert.equal(
    calculateEstimatedScore(
      { ...migrated, stageExams: { history: { 'stage-2': [{ score: 545, scoreType: 'toeic', passed: true }] } } },
      vocabSeed.length,
      30,
      listeningSeed.length
    ),
    545
  );

  // Busy day mode
  const day = '2026-12-21';
  const busy = setBusyDayMode(migrated, true, day);
  assert.equal(getTodayQuestState(busy, day).requiredCount, 1);
  assert.equal(getTodayQuestState(busy, day).allDone, false);
  const busyDone = { ...busy, dailyLog: { [day]: { vocabMinutes: 15, grammarMinutes: 0, listeningMinutes: 0, busyMode: true } } };
  assert.equal(getTodayQuestState(busyDone, day).allDone, true);

  // Streak Freeze auto-save, month reset, and expiration when gap exceeds shields
  const savedFreeze = reconcileStreakFreeze(
    { ...migrated, streak: { count: 10, lastStudyDate: '2026-12-19', studyDates: ['2026-12-19'], freezeMonth: '2026-12', freezesRemaining: 2, frozenDates: [] } },
    '2026-12-21'
  );
  assert.equal(savedFreeze.streak.freezesRemaining, 1);
  assert.equal(getActiveStreakCount(savedFreeze.streak, '2026-12-21'), 10);

  const nextMonth = reconcileStreakFreeze(
    { ...savedFreeze, streak: { ...savedFreeze.streak, lastStudyDate: '2026-12-31', freezesRemaining: 0 } },
    '2027-01-01'
  );
  assert.equal(nextMonth.streak.freezesRemaining, 2);

  const broken = reconcileStreakFreeze(
    { ...migrated, streak: { count: 10, lastStudyDate: '2026-12-10', studyDates: ['2026-12-10'], freezeMonth: '2026-12', freezesRemaining: 2, frozenDates: [] } },
    '2026-12-21'
  );
  assert.equal(getActiveStreakCount(broken.streak, '2026-12-21'), 0);

  // ICS 2-shift export
  const ics = generateDailyReminderICS({ morningTime: '05:30', eveningTime: '20:00', morningEnabled: true, eveningEnabled: true });
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /DURATION:PT30M/);
  assert.match(ics, /DURATION:PT60M/);

  // Micro-steps toggle
  const today = getTodayKey();
  const s1 = toggleEveningMicroStep(getDefaultState(), 'warmup', today);
  assert.deepEqual(s1.dailyLog[today].eveningSteps, ['warmup']);
  assert.deepEqual(toggleEveningMicroStep(s1, 'warmup', today).dailyLog[today].eveningSteps, []);

  // Weekly Zalo summary text
  const summary = buildWeeklySummaryText(s1, {
    activeStage: { shortLabel: 'Chặng 1', scoreGoal: '0 → 350 điểm' },
    estimatedScore: 185,
    totalMasteredVocab: 14,
  });
  assert.match(summary, /Chặng 1/);
  assert.match(summary, /185 TOEIC/);

  // Content pack merge (new with reading + legacy without reading)
  const packRes = mergeContentPack(
    getDefaultState(),
    {
      content: {
        vocab: [{ word: 'oscilloscope', meaning: 'máy hiện sóng', week: 58, collocation: 'digital oscilloscope', stage: 'stage-5', tag: 'et-telecom' }],
        grammar: [],
        listening: [{ week: 22, part: 3, title: 'Part 3 Pack', transcript: 'Woman: Open? Man: Yes.', translation: 'Mở? Có.', questions: [{ question: 'Open?', options: ['Yes', 'No'], correctIndex: 0 }] }],
        reading: [{ week: 52, category: 'datasheet', title: 'GPIO Pull-up Test', passage: '40 kOhm typical.', paraphrases: [{ inText: 'pull-up', inQuestion: 'tied high', meaningVi: 'kéo lên' }], questions: [{ question: 'Value?', options: ['4k', '40k'], correctIndex: 1 }] }],
      },
    },
    { vocab: vocabSeed, grammar: [], listening: listeningSeed, reading: readingSeed }
  );
  assert.equal(packRes.ok, true);
  assert.equal(packRes.added.vocab, 1);
  assert.equal(packRes.added.listening, 1);
  assert.equal(packRes.added.reading, 1);
  assert.equal(packRes.state.vocab.customItems[0].tag, 'et-telecom');
  assert.equal(packRes.state.listening.customItems[0].part, 3);
  assert.equal(packRes.state.reading.customPassages[0].tag, 'et-telecom');

  // Gamification XP, quest dedup, daily perfect bonus, reading & quick check events
  let state = recordStudyActivity(getDefaultState(), 'vocab', 1);
  let res = applyRewardEvent(state, { type: 'grammar_answer', itemId: 'g1', isCorrect: true }, day);
  assert.equal(res.rewardSummary.xpGained, 15);
  state = res.nextState;
  res = applyRewardEvent(state, { type: 'grammar_answer', itemId: 'g1', isCorrect: true }, day);
  assert.equal(res.rewardSummary.xpGained, 0);
  res = applyRewardEvent(state, { type: 'reading_answer', itemId: 'r01-q1', isCorrect: true }, day);
  assert.equal(res.rewardSummary.xpGained, 15);
  state = res.nextState;
  for (const id of ['g3', 'g4', 'g5']) {
    state = applyRewardEvent(state, { type: 'grammar_answer', itemId: id, isCorrect: true }, day).nextState;
  }
  assert.ok(state.gamification.dailyQuests[day].claimedIds.includes('grammar'));
  for (const id of ['l01', 'l02', 'l03']) {
    state = applyRewardEvent(state, { type: 'listening_complete', itemId: id, accuracy: 90 }, day).nextState;
  }
  assert.ok(state.gamification.dailyQuests[day].claimedIds.includes('listening'));
  let gotAllBonus = false;
  for (let i = 0; i < 10; i++) {
    res = applyRewardEvent(state, { type: 'vocab_duo_step', isCorrect: true, isRetry: false, isMatchPairs: false }, day);
    if (res.rewardSummary.allQuestsJustCompleted) {
      gotAllBonus = true;
      assert.ok(res.rewardSummary.xpGained >= 10 + 20 + DAILY_ALL_BONUS_XP);
    }
    state = res.nextState;
  }
  assert.ok(gotAllBonus);
  const qcRes = applyRewardEvent(state, { type: 'quick_check_complete', accuracyPct: 90, improved: true }, day);
  assert.equal(qcRes.rewardSummary.xpGained, 50);
  assert.ok(getLevelInfo(qcRes.nextState.gamification.xp).level >= 3);
  assert.equal(LEVELS.length, 18);
  assert.equal(BADGES.length, 12);
}

// 7. Verify Stage Exams (5 x 12) & Gemini adaptive prompts via temp ESM wrappers
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toeic-verify-'));
try {
  const geminiSrc = fs
    .readFileSync(path.join(root, 'src/utils/gemini.js'), 'utf8')
    .replace("from './storage'", `from '${pathToFileURL(path.join(root, 'src/utils/storage.js')).href}'`);
  const tmpGemini = path.join(tmpDir, 'gemini.mjs');
  fs.writeFileSync(tmpGemini, geminiSrc);
  const { buildTutorSystemPrompt } = await import(pathToFileURL(tmpGemini).href);
  const prompts = ['stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5'].map((sid) =>
    buildTutorSystemPrompt({ stageId: sid, week: 10 })
  );
  assert.equal(new Set(prompts).size, 5);
  assert.match(prompts[0], /350/);
  assert.match(prompts[2], /Paraphrase/);
  assert.match(prompts[4], /Datasheet/);

  const examSrc = fs
    .readFileSync(path.join(root, 'src/utils/stageExam.js'), 'utf8')
    .replace(
      "import stageExamsData from '../data/stageExams.json';",
      `import fs from 'node:fs'; const stageExamsData = JSON.parse(fs.readFileSync('${path
        .join(root, 'src/data/stageExams.json')
        .replace(/\\/g, '/')}', 'utf8'));`
    );
  const tmpExam = path.join(tmpDir, 'stageExam.mjs');
  fs.writeFileSync(tmpExam, examSrc);
  const { getStageExam, scoreStageExam } = await import(pathToFileURL(tmpExam).href);

  assert.equal(stageExamsSeed.length, 5);
  for (const sid of ['stage-1', 'stage-2', 'stage-3', 'stage-4']) {
    const ex = getStageExam(sid);
    assert.equal(ex.questions.length, 12);
    const perfect = Object.fromEntries(ex.questions.map((q) => [q.id, q.correctIndex]));
    const zero = Object.fromEntries(ex.questions.map((q) => [q.id, (q.correctIndex + 1) % q.options.length]));
    const rPerf = scoreStageExam(ex, perfect, 300);
    const rZero = scoreStageExam(ex, zero, 300);
    assert.equal(rPerf.score % 5, 0);
    assert.equal(rPerf.passed, true);
    assert.equal(rZero.score, 10);
    assert.equal(rZero.passed, false);
  }
  const ex5 = getStageExam('stage-5');
  assert.equal(ex5.questions.length, 12);
  const r5 = scoreStageExam(
    ex5,
    Object.fromEntries(ex5.questions.map((q) => [q.id, q.correctIndex])),
    400
  );
  assert.equal(r5.scoreType, 'career');
  assert.equal(r5.score, 100);
  assert.equal(r5.passed, true);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// 8. Verify Cloudflare Workers + D1 Cloud Sync logic & end-to-end Worker handler
{
  // Worker URL normalization
  assert.equal(
    normalizeSyncApiUrl('https://toeic-sync-worker.demo.workers.dev/'),
    'https://toeic-sync-worker.demo.workers.dev'
  );
  assert.equal(
    normalizeSyncApiUrl('https://toeic-sync-worker.demo.workers.dev/sync/'),
    'https://toeic-sync-worker.demo.workers.dev'
  );
  assert.equal(normalizeSyncApiUrl('http://localhost:8787/health'), 'http://localhost:8787');
  assert.equal(normalizeSyncApiUrl('javascript:alert(1)'), '');
  assert.equal(normalizeSyncApiUrl('not-a-url'), '');

  // Hash parsing (#sync=...) stays independent from Gemini #key= share link
  assert.equal(extractSyncConfigFromHash('#key=AIzaTest&model=gemini-4-hydrogen'), null);
  assert.deepEqual(extractSyncConfigFromHash('#sync=code_user_1'), { syncCode: 'code_user_1' });
  assert.deepEqual(
    extractSyncConfigFromHash('#sync=code_user_1&api=https%3A%2F%2Ftoeic-sync.workers.dev%2F'),
    { syncCode: 'code_user_1', apiUrl: 'https://toeic-sync.workers.dev' }
  );
  const shareUrl = buildSyncShareUrl(
    'code_user_1',
    'https://toeic-sync.workers.dev/',
    'https://phamhuynhdan.github.io/toeic-350/'
  );
  assert.match(shareUrl, /^https:\/\/phamhuynhdan\.github\.io\/toeic-350\/#sync=code_user_1/);
  assert.deepEqual(extractSyncConfigFromHash(new URL(shareUrl).hash), {
    syncCode: 'code_user_1',
    apiUrl: 'https://toeic-sync.workers.dev',
  });

  // Empty state detection
  const emptyState = getDefaultState();
  assert.equal(isEffectivelyEmptyState(emptyState), true);
  assert.equal(
    isEffectivelyEmptyState({ ...emptyState, settings: { ...emptyState.settings, geminiApiKey: 'AIzaOnlyKey' } }),
    true
  );
  const studiedState = recordStudyActivity(emptyState, 'vocab', 5);
  assert.equal(isEffectivelyEmptyState(studiedState), false);

  // Strip local-only notification timestamps from sync payload & digest
  const withNotified = {
    ...studiedState,
    reminder: {
      ...studiedState.reminder,
      lastNotifiedDate: '2026-12-21',
      lastNotifiedMorning: '2026-12-21',
      lastNotifiedEvening: '2026-12-21',
    },
  };
  const stripped = stripVolatileFieldsForSync(withNotified);
  assert.equal('lastNotifiedDate' in stripped.reminder, false);
  assert.equal(serializeSyncState(withNotified), serializeSyncState(studiedState));
  assert.equal('syncCode' in stripped.settings, false);

  // Merge remote preserves local lastNotified* & local Gemini key if remote has none
  const merged = mergeRemoteIntoLocal(
    { ...studiedState, settings: { ...studiedState.settings, geminiApiKey: '' } },
    {
      ...emptyState,
      reminder: { ...emptyState.reminder, lastNotifiedMorning: '2026-12-21' },
      settings: { ...emptyState.settings, geminiApiKey: 'AIzaLocalKey' },
    },
    '2026-12-21'
  );
  assert.equal(merged.reminder.lastNotifiedMorning, '2026-12-21');
  assert.equal(merged.settings.geminiApiKey, 'AIzaLocalKey');

  // decideSyncAction matrix (version + updatedAt)
  const remoteStudied = { ok: true, empty: false, version: 1, updatedAt: 2000, state: studiedState };
  const studiedMore = { ...studiedState, currentWeek: 3 };
  const remoteStudiedMore = { ok: true, empty: false, version: 2, updatedAt: 3000, state: studiedMore };

  assert.equal(
    decideSyncAction({
      localState: studiedState,
      localDirty: true,
      lastSyncedVersion: 0,
      lastSyncedRemoteUpdatedAt: 0,
      remote: { ok: true, empty: true, version: 0, updatedAt: 0, state: null },
    }).action,
    'push'
  );
  // Fresh phone pulls immediately
  assert.equal(
    decideSyncAction({
      localState: emptyState,
      localDirty: false,
      lastSyncedVersion: 0,
      lastSyncedRemoteUpdatedAt: 0,
      remote: remoteStudied,
    }).action,
    'pull'
  );
  // Deliberate reset on previously-synced device pushes instead of pulling back
  assert.equal(
    decideSyncAction({
      localState: emptyState,
      localDirty: true,
      lastSyncedVersion: 1,
      lastSyncedRemoteUpdatedAt: 2000,
      remote: remoteStudied,
    }).action,
    'push'
  );
  // Identical state (e.g. after keepalive/fetchLater succeeded on close) is a clean noop
  assert.equal(
    decideSyncAction({
      localState: studiedState,
      localDirty: true,
      lastSyncedVersion: 0,
      lastSyncedRemoteUpdatedAt: 1000,
      remote: remoteStudied,
    }).action,
    'noop'
  );
  // Clean device pulls when remote version advanced
  assert.equal(
    decideSyncAction({
      localState: studiedState,
      localDirty: false,
      lastSyncedVersion: 1,
      lastSyncedRemoteUpdatedAt: 2000,
      remote: remoteStudiedMore,
    }).action,
    'pull'
  );
  // Local dirty while remote version unchanged pushes
  assert.equal(
    decideSyncAction({
      localState: studiedMore,
      localDirty: true,
      lastSyncedVersion: 1,
      lastSyncedRemoteUpdatedAt: 2000,
      remote: remoteStudied,
    }).action,
    'push'
  );
  // Both changed triggers conflict protection
  assert.equal(
    decideSyncAction({
      localState: { ...studiedState, currentWeek: 5 },
      localDirty: true,
      lastSyncedVersion: 1,
      lastSyncedRemoteUpdatedAt: 2000,
      remote: remoteStudiedMore,
    }).action,
    'conflict'
  );

  // Worker CORS & constant-time auth checks
  assert.equal(resolveCorsOrigin('https://phamhuynhdan.github.io', 'https://phamhuynhdan.github.io').allowed, true);
  assert.equal(resolveCorsOrigin('http://localhost:5173', 'https://phamhuynhdan.github.io').allowed, true);
  assert.equal(resolveCorsOrigin('http://127.0.0.1:4173', 'https://phamhuynhdan.github.io').allowed, true);
  assert.equal(resolveCorsOrigin('https://evil.example', 'https://phamhuynhdan.github.io').allowed, false);

  // In-memory D1 mock matching sync-worker SQL queries
  const createMockD1 = () => {
    const rows = new Map();
    return {
      prepare(sql) {
        const normalizedSql = sql.replace(/\s+/g, ' ').trim();
        let params = [];
        const stmt = {
          bind(...args) {
            params = args;
            return stmt;
          },
          async first() {
            if (normalizedSql.startsWith('SELECT user_id, data, version, updated_at FROM user_progress')) {
              const row = rows.get(params[0]);
              return row ? { ...row } : null;
            }
            throw new Error(`Unexpected first() SQL: ${normalizedSql}`);
          },
          async run() {
            if (normalizedSql.startsWith('INSERT OR IGNORE INTO user_progress')) {
              const [userId, data, updatedAt] = params;
              if (rows.has(userId)) return { success: true, meta: { changes: 0 } };
              rows.set(userId, { user_id: userId, data, version: 1, updated_at: updatedAt });
              return { success: true, meta: { changes: 1 } };
            }
            if (normalizedSql.includes('ON CONFLICT(user_id) DO UPDATE')) {
              const [userId, data, updatedAt] = params;
              const existing = rows.get(userId);
              if (!existing) {
                rows.set(userId, { user_id: userId, data, version: 1, updated_at: updatedAt });
              } else {
                rows.set(userId, {
                  user_id: userId,
                  data,
                  version: existing.version + 1,
                  updated_at: Math.max(updatedAt, existing.updated_at + 1),
                });
              }
              return { success: true, meta: { changes: 1 } };
            }
            if (normalizedSql.startsWith('UPDATE user_progress') && normalizedSql.includes('AND version = ?4')) {
              const [data, updatedAt, userId, expectedVersion] = params;
              const existing = rows.get(userId);
              if (!existing || existing.version !== expectedVersion) {
                return { success: true, meta: { changes: 0 } };
              }
              rows.set(userId, {
                user_id: userId,
                data,
                version: existing.version + 1,
                updated_at: Math.max(updatedAt, existing.updated_at + 1),
              });
              return { success: true, meta: { changes: 1 } };
            }
            if (normalizedSql.startsWith('UPDATE user_progress') && normalizedSql.includes('AND updated_at <= ?4')) {
              const [data, updatedAt, userId, expectedUpdatedAt] = params;
              const existing = rows.get(userId);
              if (!existing || existing.updated_at > expectedUpdatedAt) {
                return { success: true, meta: { changes: 0 } };
              }
              rows.set(userId, {
                user_id: userId,
                data,
                version: existing.version + 1,
                updated_at: Math.max(updatedAt, existing.updated_at + 1),
              });
              return { success: true, meta: { changes: 1 } };
            }
            throw new Error(`Unexpected run() SQL: ${normalizedSql}`);
          },
        };
        return stmt;
      },
    };
  };

  const workerEnv = {
    DB: createMockD1(),
    ALLOWED_ORIGINS: 'https://phamhuynhdan.github.io',
    SYNC_CODE_USER1: 'secret-code-dan-001',
    SYNC_CODE_USER2: 'secret-code-friend-002',
  };

  assert.equal(await authenticateSyncCode('secret-code-dan-001', workerEnv), 'user1');
  assert.equal(await authenticateSyncCode('secret-code-friend-002', workerEnv), 'user2');
  assert.equal(await authenticateSyncCode('wrong-code', workerEnv), null);

  // End-to-end fetch adapter wired directly into sync-worker/src/index.js
  const workerApiUrl = 'https://toeic-sync-worker.example.workers.dev';
  let lastFetchInit = null;
  const workerFetch = async (url, init = {}) => {
    lastFetchInit = init;
    const headers = new Headers(init.headers || {});
    headers.set('Origin', 'https://phamhuynhdan.github.io');
    const req = new Request(url, { ...init, headers });
    return syncWorker.fetch(req, workerEnv);
  };

  // Health & CORS preflight & blocked origin
  const healthRes = await syncWorker.fetch(
    new Request(`${workerApiUrl}/health`, { headers: { Origin: 'http://localhost:5173' } }),
    workerEnv
  );
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173');

  const preflightRes = await syncWorker.fetch(
    new Request(`${workerApiUrl}/sync`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://phamhuynhdan.github.io' },
    }),
    workerEnv
  );
  assert.equal(preflightRes.status, 204);
  assert.equal(preflightRes.headers.get('Access-Control-Allow-Origin'), 'https://phamhuynhdan.github.io');

  const blockedRes = await syncWorker.fetch(
    new Request(`${workerApiUrl}/sync`, {
      method: 'GET',
      headers: { Origin: 'https://evil.example', Authorization: 'Bearer secret-code-dan-001' },
    }),
    workerEnv
  );
  assert.equal(blockedRes.status, 403);

  // Wrong sync code -> 401
  const err401 = await fetchRemoteProgress(workerApiUrl, 'invalid-code', workerFetch);
  assert.equal(err401.ok, false);
  assert.equal(err401.status, 401);

  // User 1 initial GET -> empty
  const u1Init = await fetchRemoteProgress(workerApiUrl, workerEnv.SYNC_CODE_USER1, workerFetch);
  assert.equal(u1Init.ok, true);
  assert.equal(u1Init.empty, true);
  assert.equal(u1Init.userId, 'user1');
  assert.equal(u1Init.version, 0);

  // User 1 first PUT -> version 1
  const u1Push1 = await pushRemoteProgress(
    workerApiUrl,
    workerEnv.SYNC_CODE_USER1,
    studiedState,
    { expectedVersion: 0 },
    workerFetch
  );
  assert.equal(u1Push1.ok, true);
  assert.equal(u1Push1.userId, 'user1');
  assert.equal(u1Push1.version, 1);

  // User 2 stays completely isolated (still empty!)
  const u2Init = await fetchRemoteProgress(workerApiUrl, workerEnv.SYNC_CODE_USER2, workerFetch);
  assert.equal(u2Init.ok, true);
  assert.equal(u2Init.empty, true);
  assert.equal(u2Init.userId, 'user2');

  // User 1 phone updates to v2 using keepalive POST
  const u1Push2 = await pushRemoteProgress(
    workerApiUrl,
    workerEnv.SYNC_CODE_USER1,
    studiedMore,
    { expectedVersion: 1, allowKeepalive: true },
    workerFetch
  );
  assert.equal(u1Push2.ok, true);
  assert.equal(u1Push2.version, 2);
  assert.equal(lastFetchInit.method, 'POST');
  assert.equal(lastFetchInit.keepalive, true);

  // Stale laptop (still on v1) tries to push -> rejected with 409 Conflict + latest v2 snapshot
  const stalePush = await pushRemoteProgress(
    workerApiUrl,
    workerEnv.SYNC_CODE_USER1,
    { ...studiedState, currentWeek: 9 },
    { expectedVersion: 1 },
    workerFetch
  );
  assert.equal(stalePush.ok, false);
  assert.equal(stalePush.conflict, true);
  assert.equal(stalePush.status, 409);
  assert.equal(stalePush.remote.version, 2);
  assert.equal(stalePush.remote.state.currentWeek, 3);

  // Forced push resolves conflict and advances to v3
  const forcedPush = await pushRemoteProgress(
    workerApiUrl,
    workerEnv.SYNC_CODE_USER1,
    { ...studiedState, currentWeek: 9 },
    { force: true },
    workerFetch
  );
  assert.equal(forcedPush.ok, true);
  assert.equal(forcedPush.version, 3);

  const u1Final = await fetchRemoteProgress(workerApiUrl, workerEnv.SYNC_CODE_USER1, workerFetch);
  assert.equal(u1Final.ok, true);
  assert.equal(u1Final.version, 3);
  assert.equal(u1Final.state.currentWeek, 9);

  // Invalid payload rejected with 400; oversized payload rejected with 413
  const badBodyRes = await syncWorker.fetch(
    new Request(`${workerApiUrl}/sync`, {
      method: 'PUT',
      headers: {
        Origin: 'https://phamhuynhdan.github.io',
        Authorization: `Bearer ${workerEnv.SYNC_CODE_USER1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data: { foo: 'bar' }, expectedVersion: 3 }),
    }),
    workerEnv
  );
  assert.equal(badBodyRes.status, 400);

  const bigBodyRes = await syncWorker.fetch(
    new Request(`${workerApiUrl}/sync`, {
      method: 'PUT',
      headers: {
        Origin: 'https://phamhuynhdan.github.io',
        Authorization: `Bearer ${workerEnv.SYNC_CODE_USER1}`,
        'Content-Type': 'application/json',
        'Content-Length': String(1024 * 1024),
      },
      body: JSON.stringify({ data: studiedState }),
    }),
    workerEnv
  );
  assert.equal(bigBodyRes.status, 413);
}

console.log('ALL VERIFICATION CHECKS PASSED');
