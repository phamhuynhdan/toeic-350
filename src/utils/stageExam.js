import stageExamsData from '../data/stageExams.json';

export function getStageExam(stageId) {
  return stageExamsData.find((e) => e.stageId === stageId) || null;
}

export function getAllStageExams() {
  return stageExamsData;
}

function roundTo5(val) {
  return Math.round(val / 5) * 5;
}

export function mapRatioToHalfToeic(ratio, halfFloor, halfCeil) {
  const r = Math.min(1, Math.max(0, Number(ratio) || 0));
  if (r <= 0) return 5;
  let raw;
  if (r < 0.35) {
    raw = 5 + (r / 0.35) * (halfFloor - 5);
  } else {
    raw = halfFloor + ((r - 0.35) / 0.65) * (halfCeil - halfFloor);
  }
  return Math.min(495, Math.max(5, roundTo5(raw)));
}

export function scoreStageExam(exam, answersMap = {}, durationSec = 0) {
  const questions = Array.isArray(exam?.questions) ? exam.questions : [];
  let listeningTotal = 0;
  let listeningCorrect = 0;
  let readingTotal = 0;
  let readingCorrect = 0;

  for (const q of questions) {
    const picked = answersMap[q.id];
    const isCorrect = picked !== undefined && picked !== null && Number(picked) === Number(q.correctIndex);
    if (q.section === 'listening') {
      listeningTotal += 1;
      if (isCorrect) listeningCorrect += 1;
    } else {
      readingTotal += 1;
      if (isCorrect) readingCorrect += 1;
    }
  }

  const totalCount = questions.length;
  const correctCount = listeningCorrect + readingCorrect;
  const lRatio = listeningTotal > 0 ? listeningCorrect / listeningTotal : 0;
  const rRatio = readingTotal > 0 ? readingCorrect / readingTotal : 0;
  const accuracyPct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  const scoring = exam?.scoring || { type: 'career', passScore: 75, targetScore: 100 };
  let listeningScore = 0;
  let readingScore = 0;
  let score = 0;

  if (scoring.type === 'toeic') {
    const halfFloor = (Number(scoring.floorScore) || 140) / 2;
    const halfCeil = (Number(scoring.ceilScore) || 380) / 2;
    listeningScore = mapRatioToHalfToeic(lRatio, halfFloor, halfCeil);
    readingScore = mapRatioToHalfToeic(rRatio, halfFloor, halfCeil);
    score = listeningScore + readingScore;
  } else {
    listeningScore = Math.round(lRatio * 40);
    readingScore = Math.round(rRatio * 60);
    score = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  }

  const passScore = Number(scoring.passScore) || 0;
  const passed = score >= passScore;

  return {
    score,
    listeningScore,
    readingScore,
    correctCount,
    totalCount,
    listeningCorrect,
    listeningTotal,
    readingCorrect,
    readingTotal,
    accuracyPct,
    passed,
    passScore,
    targetScore: Number(scoring.targetScore) || passScore,
    scoreType: scoring.type === 'toeic' ? 'toeic' : 'career',
    durationSec: Math.max(0, Math.trunc(Number(durationSec) || 0)),
    takenAt: Date.now(),
  };
}

export function getStageExamStats(historyMap, stageId) {
  const list = Array.isArray(historyMap?.[stageId]) ? historyMap[stageId] : [];
  if (list.length === 0) {
    return {
      attemptsCount: 0,
      latestAttempt: null,
      bestAttempt: null,
      hasPassed: false,
    };
  }
  const latestAttempt = list[0];
  let bestAttempt = list[0];
  let hasPassed = Boolean(list[0]?.passed);
  for (const entry of list) {
    if ((entry?.score || 0) > (bestAttempt?.score || 0)) {
      bestAttempt = entry;
    }
    if (entry?.passed) hasPassed = true;
  }
  return {
    attemptsCount: list.length,
    latestAttempt,
    bestAttempt,
    hasPassed,
  };
}
