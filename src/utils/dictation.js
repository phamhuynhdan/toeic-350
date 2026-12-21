export function normalizeWord(word) {
  return String(word || '')
    .replace(/\u2019/g, "'")
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, '');
}

export function tokenizeWords(text) {
  return String(text || '')
    .replace(/\b(?:Woman|Man|Speaker\s*\d+)\s*:\s*/gi, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w && normalizeWord(w) !== '');
}

const KNOWN_KEEP_CASE_RE = /^(?:I|I'[a-z]+|Mr\.|Mrs\.|Ms\.|Dr\.|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/;
const KNOWN_ABBR_RE = /^(?:mr|mrs|ms|dr|a\.m|p\.m)\.$/i;

export function buildWordBankTokens(transcript) {
  const rawTokens = tokenizeWords(transcript);
  return rawTokens.map((raw, idx) => {
    let display = raw.replace(/^["'(]+/, '').replace(/[,!?;:"')]+$/, '');
    if (display.endsWith('.') && !KNOWN_ABBR_RE.test(display) && !/^[a-z]\.[a-z]\.$/i.test(display)) {
      display = display.slice(0, -1);
    }
    const isSentenceStart = idx === 0 || /[.!?]["')]*$/.test(rawTokens[idx - 1]);
    if (isSentenceStart && display.length > 0 && !KNOWN_KEEP_CASE_RE.test(display)) {
      display = display[0].toLowerCase() + display.slice(1);
    }
    return {
      id: `wb-${idx}`,
      raw,
      display: display || raw,
      norm: normalizeWord(raw),
    };
  });
}

function hashSeed(str) {
  let h = 2166136261;
  const s = String(str || 'seed');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shuffleWordBank(tokens, seedStr = '') {
  const arr = [...tokens];
  if (arr.length <= 1) return arr;
  const allSameNorm = arr.every((t) => t.norm === arr[0].norm);
  let state = seedStr ? hashSeed(seedStr) : Math.floor(Math.random() * 1e9) || 1234567;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  // Ensure order differs from original when possible
  if (!allSameNorm && arr.every((t, i) => t.norm === tokens[i].norm)) {
    const firstDiff = arr.findIndex((t) => t.norm !== arr[0].norm);
    if (firstDiff > 0) {
      [arr[0], arr[firstDiff]] = [arr[firstDiff], arr[0]];
    }
  }
  return arr;
}

export function getNextHintAction(expectedTokens, selectedIds, bankTokens) {
  const byId = new Map(bankTokens.map((t) => [t.id, t]));
  let k = 0;
  while (k < expectedTokens.length && k < selectedIds.length) {
    const chosen = byId.get(selectedIds[k]);
    if (!chosen || chosen.norm !== expectedTokens[k].norm) break;
    k++;
  }

  if (k >= expectedTokens.length) {
    return { nextSelectedIds: selectedIds.slice(0, expectedTokens.length), completed: true };
  }

  const validPrefix = selectedIds.slice(0, k);
  const used = new Set(validPrefix);
  const targetNorm = expectedTokens[k].norm;
  const match = bankTokens.find((t) => !used.has(t.id) && t.norm === targetNorm);

  if (!match) {
    return { nextSelectedIds: selectedIds, completed: false };
  }
  return {
    nextSelectedIds: [...validPrefix, match.id],
    completed: false,
  };
}

export function compareDictation(expectedText, userInput) {
  const expectedRaw = tokenizeWords(expectedText);
  const actualRaw = tokenizeWords(userInput);
  const expectedNorm = expectedRaw.map(normalizeWord);
  const actualNorm = actualRaw.map(normalizeWord);

  const m = expectedNorm.length;
  const n = actualNorm.length;

  // LCS matrix to align typed words with expected words
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (expectedNorm[i] && expectedNorm[i] === actualNorm[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const tokens = [];
  let i = 0;
  let j = 0;
  let correctCount = 0;

  while (i < m && j < n) {
    if (expectedNorm[i] && expectedNorm[i] === actualNorm[j]) {
      tokens.push({ expected: expectedRaw[i], actual: actualRaw[j], status: 'correct' });
      correctCount++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ expected: expectedRaw[i], actual: '', status: 'missing' });
      i++;
    } else {
      tokens.push({ expected: '', actual: actualRaw[j], status: 'extra' });
      j++;
    }
  }

  while (i < m) {
    tokens.push({ expected: expectedRaw[i], actual: '', status: 'missing' });
    i++;
  }
  while (j < n) {
    tokens.push({ expected: '', actual: actualRaw[j], status: 'extra' });
    j++;
  }

  const accuracy = m > 0 ? Math.round((correctCount / m) * 100) : 0;
  return { tokens, accuracy, correctCount, totalExpected: m };
}
