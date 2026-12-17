export function normalizeWord(word) {
  return String(word || '')
    .replace(/\u2019/g, "'")
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, '');
}

function tokenizeWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter((w) => w && normalizeWord(w) !== '');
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
