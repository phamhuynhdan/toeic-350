let activeUtterance = null;
let activeAudio = null;
let activeSpeakId = 0;
let pendingTimer = null;
const dictAudioCache = new Map();
const workingVoiceByAccent = new Map();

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

function normalizeAccentKey(accent) {
  return String(accent || '').toLowerCase().includes('gb') ? 'en-GB' : 'en-US';
}

function isPreferredOnlineVoice(voice) {
  return /natural|online|google/i.test(voice?.name || '');
}

function sortOnlineFirst(voices) {
  return [...voices].sort((a, b) => {
    const aPref = isPreferredOnlineVoice(a) ? 0 : 1;
    const bPref = isPreferredOnlineVoice(b) ? 0 : 1;
    return aPref - bPref;
  });
}

function buildVoiceCandidates(accent, voiceURI) {
  const { us, gb, all } = getEnglishVoices();
  const accentKey = normalizeAccentKey(accent);
  const preferGb = accentKey === 'en-GB';
  const accentPool = preferGb ? gb : us;
  const accentSet = new Set(accentPool);
  const otherPool = all.filter((v) => !accentSet.has(v));

  const seen = new Set();
  const ordered = [];

  const pushVoice = (voice) => {
    if (!voice) return;
    const key = voice.voiceURI || `${voice.name}|${voice.lang}`;
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(voice);
  };

  const cachedUri = workingVoiceByAccent.get(accentKey);
  if (cachedUri) {
    pushVoice(all.find((v) => v.voiceURI === cachedUri));
  }

  if (voiceURI) {
    pushVoice(all.find((v) => v.voiceURI === voiceURI));
  }

  // Prefer remote/natural voices first because local Windows SAPI voices often fail in Edge/WebViews
  sortOnlineFirst(accentPool.filter((v) => !v.localService)).forEach(pushVoice);
  accentPool.filter((v) => v.localService).forEach(pushVoice);
  sortOnlineFirst(otherPool.filter((v) => !v.localService)).forEach(pushVoice);
  otherPool.filter((v) => v.localService).forEach(pushVoice);

  // Cap non-null attempts at 5 and always keep browser default (null) as the final fallback
  return [...ordered.slice(0, 5), null];
}

function configureAudioElement(audio, rate) {
  audio.preload = 'auto';
  audio.playbackRate = rate;
  if ('preservesPitch' in audio) {
    audio.preservesPitch = true;
  }
  if ('webkitPreservesPitch' in audio) {
    audio.webkitPreservesPitch = true;
  }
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
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    try {
      const audio = new Audio(audioUrl);
      configureAudioElement(audio, rate);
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
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        finish(false);
      };
      audio
        .play()
        .then(() => finish(true))
        .catch(() => {
          if (activeAudio === audio) activeAudio = null;
          finish(false);
        });
    } catch {
      finish(false);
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
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending || synth.paused) {
      synth.cancel();
    }
  } catch {
    // Ignore cancel errors
  }
}

export function speakText(text, options = {}) {
  const {
    rate = 1.0,
    accent = 'en-US',
    voiceURI = '',
    audioUrl = '',
    onStart,
    onEnd,
    onError,
  } = options;
  const cleanText = String(text || '').trim();
  if (!cleanText && !audioUrl) return false;

  const speechSupported = isSpeechSupported();
  let wasBusy =
    speechSupported &&
    Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending);

  stopSpeech();
  const speakId = activeSpeakId;
  const accentKey = normalizeAccentKey(accent);

  const handleFailure = async (errorCode) => {
    if (speakId !== activeSpeakId) return;
    if (cleanText) {
      const playedFallback = await tryPlayWordAudioFallback(cleanText, {
        rate,
        accent,
        speakId,
        onStart,
        onEnd,
      });
      if (playedFallback || speakId !== activeSpeakId) return;
    }

    const reason = errorCode ? ` (${errorCode})` : '';
    onError?.(
      `Không phát được giọng đọc tự động từ trình duyệt${reason}. Hãy kiểm tra âm lượng/kết nối mạng hoặc thử tải lại trang (Ctrl+F5). Với câu tự nạp, bạn có thể đính kèm file MP3.`
    );
  };

  const startWebSpeech = () => {
    if (speakId !== activeSpeakId) return false;
    if (!speechSupported || !cleanText) {
      handleFailure(speechSupported ? 'empty-text' : 'unsupported');
      return false;
    }

    const candidates = buildVoiceCandidates(accent, voiceURI);

    const runAttempt = (attemptIndex) => {
      if (speakId !== activeSpeakId) return;
      if (attemptIndex >= candidates.length) {
        activeUtterance = null;
        handleFailure('synthesis-failed');
        return;
      }

      const chosen = candidates[attemptIndex];

      try {
        window.speechSynthesis.resume?.();
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.rate = rate;
        utterance.lang = chosen?.lang || accent;
        if (chosen) {
          utterance.voice = chosen;
        }

        activeUtterance = utterance;

        utterance.onstart = () => {
          if (speakId !== activeSpeakId) return;
          if (chosen?.voiceURI) {
            workingVoiceByAccent.set(accentKey, chosen.voiceURI);
          }
          onStart?.();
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

          if (attemptIndex + 1 < candidates.length) {
            runAttempt(attemptIndex + 1);
            return;
          }
          activeUtterance = null;
          handleFailure(errCode);
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        if (attemptIndex + 1 < candidates.length) {
          runAttempt(attemptIndex + 1);
        } else {
          handleFailure('exception');
        }
      }
    };

    const needsDelay =
      wasBusy || Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending);
    wasBusy = false;

    if (needsDelay) {
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        runAttempt(0);
      }, 50);
    } else {
      runAttempt(0);
    }

    return true;
  };

  // Layer 1: Direct static MP3 audio created synchronously to preserve user click gesture
  if (audioUrl && typeof Audio !== 'undefined') {
    let fellBack = false;
    const fallbackToSpeech = () => {
      if (fellBack || speakId !== activeSpeakId) return;
      fellBack = true;
      if (activeAudio) {
        activeAudio = null;
      }
      startWebSpeech();
    };

    try {
      const audio = new Audio(audioUrl);
      configureAudioElement(audio, rate);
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
      audio.onerror = fallbackToSpeech;

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(fallbackToSpeech);
      }
      return true;
    } catch {
      fallbackToSpeech();
      return true;
    }
  }

  return startWebSpeech();
}
