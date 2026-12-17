export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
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

export function stopSpeech() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancel errors
  }
}

export function speakText(text, options = {}) {
  const { rate = 1.0, accent = 'en-US', voiceURI = '', onStart, onEnd, onError } = options;
  if (!isSpeechSupported() || !text) {
    onError?.('Trình duyệt không hỗ trợ phát âm thanh.');
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    utterance.lang = accent;

    const { us, gb, all } = getEnglishVoices();
    let chosen = null;
    if (voiceURI) {
      chosen = all.find((v) => v.voiceURI === voiceURI) || null;
    }
    if (!chosen) {
      if (accent.toLowerCase().includes('gb')) {
        chosen = gb[0] || all[0] || null;
      } else {
        chosen = us[0] || all[0] || null;
      }
    }
    if (chosen) {
      utterance.voice = chosen;
      utterance.lang = chosen.lang;
    }

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onError?.('Không thể phát âm câu này.');

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onError?.('Lỗi trình phát giọng nói.');
    return false;
  }
}
