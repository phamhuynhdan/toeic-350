import { isCardDue } from './srs.js';

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function makeBlankSentence(example, word) {
  const cleanEx = String(example || '').trim();
  const cleanWord = String(word || '').trim();
  if (!cleanEx || !cleanWord) return null;
  const regex = new RegExp(`\\b${escapeRegex(cleanWord)}\\b`, 'i');
  const match = regex.exec(cleanEx);
  if (!match) return null;
  return {
    blanked: cleanEx.replace(regex, '_______'),
    matched: match[0],
  };
}

function buildUniqueOptions(targetItem, pool, field, desiredCount = 4) {
  const targetVal = String(targetItem?.[field] || '').trim();
  const seen = new Set([targetVal.toLowerCase()]);
  const distractors = [];

  for (const candidate of shuffleArray(pool)) {
    if (!candidate || candidate.id === targetItem.id) continue;
    const val = String(candidate[field] || '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    distractors.push({
      id: candidate.id,
      value: val,
      label: val,
      isCorrect: false,
    });
    if (distractors.length >= desiredCount - 1) break;
  }

  return shuffleArray([
    { id: targetItem.id, value: targetVal, label: targetVal, isCorrect: true },
    ...distractors,
  ]);
}

function makeStepFromType(type, word, allVocab, stepIndex) {
  if (type === 'choose_meaning') {
    return {
      id: `duo-${stepIndex}-${word.id}-cm`,
      type: 'choose_meaning',
      word,
      options: buildUniqueOptions(word, allVocab, 'meaning', 4),
      correctOptionId: word.id,
      isRetry: false,
    };
  }
  if (type === 'choose_word') {
    return {
      id: `duo-${stepIndex}-${word.id}-cw`,
      type: 'choose_word',
      word,
      options: buildUniqueOptions(word, allVocab, 'word', 4),
      correctOptionId: word.id,
      isRetry: false,
    };
  }
  if (type === 'listen_choose') {
    return {
      id: `duo-${stepIndex}-${word.id}-lc`,
      type: 'listen_choose',
      word,
      options: buildUniqueOptions(word, allVocab, 'word', 4),
      correctOptionId: word.id,
      isRetry: false,
    };
  }
  if (type === 'fill_blank') {
    const blankInfo = makeBlankSentence(word.example, word.word);
    if (!blankInfo) return null;
    return {
      id: `duo-${stepIndex}-${word.id}-fb`,
      type: 'fill_blank',
      word,
      blankedSentence: blankInfo.blanked,
      matchedWord: blankInfo.matched,
      options: buildUniqueOptions(word, allVocab, 'word', 4),
      correctOptionId: word.id,
      isRetry: false,
    };
  }
  return null;
}

export function buildDuoLesson(allVocab, srsMap = {}, options = {}) {
  const { weekFilter = 'all', maxSteps = 8 } = options;
  if (!Array.isArray(allVocab) || allVocab.length === 0) return [];

  const targetPool =
    weekFilter === 'all'
      ? allVocab
      : allVocab.filter((w) => (Number(w.week) || 1) === Number(weekFilter));

  if (targetPool.length === 0) return [];

  // Bucket by SRS priority: due -> learning -> mastered
  const dueBucket = [];
  const learningBucket = [];
  const masteredBucket = [];
  for (const w of targetPool) {
    const rec = srsMap?.[w.id];
    if (isCardDue(rec)) dueBucket.push(w);
    else if (rec?.status === 'mastered') masteredBucket.push(w);
    else learningBucket.push(w);
  }

  const orderedPool = [
    ...shuffleArray(dueBucket),
    ...shuffleArray(learningBucket),
    ...shuffleArray(masteredBucket),
  ];

  const focusWords = orderedPool.slice(0, Math.min(6, orderedPool.length));
  const distinctByWordAndMeaning = [];
  const seenWords = new Set();
  const seenMeanings = new Set();
  for (const w of focusWords) {
    const wk = String(w.word || '').toLowerCase().trim();
    const mk = String(w.meaning || '').toLowerCase().trim();
    if (!wk || !mk || seenWords.has(wk) || seenMeanings.has(mk)) continue;
    seenWords.add(wk);
    seenMeanings.add(mk);
    distinctByWordAndMeaning.push(w);
  }

  const canMatchPairs = distinctByWordAndMeaning.length >= 4;
  const nonPairLimit = canMatchPairs ? Math.max(1, maxSteps - 1) : maxSteps;

  const typeCycle = ['choose_meaning', 'choose_word', 'listen_choose', 'fill_blank'];
  const steps = [];

  for (let i = 0; i < nonPairLimit; i++) {
    const word = focusWords[i % focusWords.length];
    const desiredType = typeCycle[i % typeCycle.length];
    let step = makeStepFromType(desiredType, word, allVocab, i);

    if (!step) {
      // Fallback when fill_blank can't match an exact whole word
      const fallbackTypes = ['choose_word', 'choose_meaning', 'listen_choose'];
      const fallbackType = fallbackTypes[i % fallbackTypes.length];
      step = makeStepFromType(fallbackType, word, allVocab, i);
    }

    if (step) {
      steps.push(step);
    }
  }

  if (canMatchPairs) {
    const pairWords = shuffleArray(distinctByWordAndMeaning).slice(0, 4);
    const matchStep = {
      id: `duo-mp-${pairWords.map((w) => w.id).join('-')}`,
      type: 'match_pairs',
      words: pairWords,
      leftItems: shuffleArray(pairWords).map((w) => ({
        id: w.id,
        label: w.word,
        audioUrl: w.audioUrl || '',
      })),
      rightItems: shuffleArray(pairWords).map((w) => ({
        id: w.id,
        label: w.meaning,
      })),
      isRetry: false,
    };
    const insertAt = Math.min(4, steps.length);
    steps.splice(insertAt, 0, matchStep);
  }

  return steps.slice(0, maxSteps);
}
