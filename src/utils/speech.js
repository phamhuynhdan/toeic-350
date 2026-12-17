let activeUtterance = null;
let activeAudio = null;
let activeSpeakId = 0;
let pendingTimer = null;
const dictAudioCache = new Map();

export function isSpeechSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function getEnglishVoices() {
  if (!isSpeechSupported()) return { us: [], gb: [], all: [] };
  const voices = window.speechSynthesis.getVoices() || [];
  const enVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
  const us = enVoices.filter((v) => v.lang.toLowerCase().includes('us'));
  const gb = enVoices.filter((v) => v.lang.toLowerCase().includes('gb'));
  return { us, gb, all: enVoices };
}

export function subscribeVoicesChanged(callback) {
  if (!isSpeechSupported()) return () => {};
  const handler = () => callback(getEnglishVoices());
  window.speechSynthesis.addEventListener?.('voiceschanged', handler);
  return () => {
    window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
  };
}

function pickBestVoice(accent, voiceURI) {
  const { us, gb, all } = getEnglishVoices();
  if (voiceURI) {
    const exact = all.find((v) => v.voiceURI === voiceURI);
    if (exact) return exact;
  }

  const preferGb = accent.toLowerCase().includes('gb');
  const pool = preferGb ? gb : us;

  // Prefer local OS voices first because remote Google voices fail in offline/embedded WebViews
  return (
    pool.find((v) => v.localService) ||
    all.find((v) => v.localService) ||
    pool[0] ||
    all[0] ||
    null
  );
}

async function fetchDictionaryAudio(word, accent) {
  const clean = word.trim().toLowerCase();
  const cacheKey = `${clean}|${accent}`;
  if (dictAudioCache.has(cacheKey)) {
    return dictAudioCache.get(cacheKey);
  }

  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const phonetics = Array.isArray(data?.[0]?.phonetics) ? data[0].phonetics : [];
    const urls = phonetics.map((p) => p?.audio).filter(Boolean);
    if (urls.length === 0) return null;

    const preferUk = accent.toLowerCase().includes('gb');
    const chosen =
      urls.find((u) => (preferUk ? u.includes('-uk') : u.includes('-us'))) || urls[0];
    dictAudioCache.set(cacheKey, chosen);
    return chosen;
  } catch {
    return null;
  }
}

async function tryPlayWordAudioFallback(word, { rate, accent, speakId, onStart, onEnd }) {
  if (typeof Audio === 'undefined') return false;
  if (!/^[a-zA-Z'-]+$/.test(word.trim())) return false;

  const audioUrl = await fetchDictionaryAudio(word, accent);
  if (!audioUrl || speakId !== activeSpeakId) return false;

  return new Promise((resolve) => {
    try {
      const audio = new Audio(audioUrl);
      audio.playbackRate = rate;
      activeAudio = audio;
      audio.onplay = () => {
        if (speakId === activeSpeakId) onStart?.();
      };
      audio.onended = () => {
        if (speakId === activeSpeakId) {
          activeAudio = null;
          onEnd?.();
        }
      };
      audio.onerror = () => resolve(false);
      audio
        .play()
        .then(() => resolve(true))
        .catch(() => resolve(false));
    } catch {
      resolve(false);
    }
  });
}

export function stopSpeech() {
  activeSpeakId++;
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  activeUtterance = null;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore audio stop errors
    }
    activeAudio = null;
  }
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancel errors
  }
}

export function speakText(text, options = {}) {
  const { rate = 1.0, accent = 'en-US', voiceURI = '', onStart, onEnd, onError } = options;
  const cleanText = String(text || '').trim();
  if (!cleanText) return false;

  stopSpeech();
  const speakId = activeSpeakId;

  const handleFailure = async (errorCode) => {
    if (speakId !== activeSpeakId) return;
    const playedFallback = await tryPlayWordAudioFallback(cleanText, {
      rate,
      accent,
      speakId,
      onStart,
      onEnd,
    });
    if (playedFallback || speakId !== activeSpeakId) return;

    const reason = errorCode ? ` (${errorCode})` : '';
    onError?.(
      `Trình duyệt hiện tại không phát được giọng đọc tiếng Anh${reason}. Hãy mở link https://phamhuynhdan.github.io/toeic-350/ bằng Chrome, Edge hoặc Safari để nghe phát âm chuẩn.`
    );
  };

  if (!isSpeechSupported()) {
    handleFailure('unsupported');
    return false;
  }

  const runUtterance = (useSelectedVoice, allowRetry) => {
    if (speakId !== activeSpeakId) return;

    try {
      window.speechSynthesis.resume?.();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = rate;
      utterance.lang = accent;

      if (useSelectedVoice) {
        const chosen = pickBestVoice(accent, voiceURI);
        if (chosen) {
          utterance.voice = chosen;
          utterance.lang = chosen.lang;
        }
      }

      activeUtterance = utterance;

      utterance.onstart = () => {
        if (speakId === activeSpeakId) onStart?.();
      };
      utterance.onend = () => {
        if (speakId === activeSpeakId) {
          activeUtterance = null;
          onEnd?.();
        }
      };
      utterance.onerror = (event) => {
        if (speakId !== activeSpeakId) return;
        const errCode = event?.error || '';
        if (errCode === 'canceled' || errCode === 'interrupted') return;

        if (allowRetry) {
          runUtterance(false, false);
          return;
        }
        activeUtterance = null;
        handleFailure(errCode);
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      handleFailure('exception');
    }
  };

  const wasBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
  if (wasBusy) {
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      runUtterance(true, true);
    }, 50);
  } else {
    runUtterance(true, true);
  }

  return true;
}
