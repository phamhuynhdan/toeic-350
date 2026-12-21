let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(ctx, freq, startOffset, duration, type = 'sine', peakGain = 0.08) {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const t0 = ctx.currentTime + startOffset;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  } catch {
    // Ignore audio scheduling errors
  }
}

export function playCorrectSound(enabled, combo = 1) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const semitoneShift = Math.min(Math.max(0, combo - 1), 6);
  const ratio = Math.pow(2, semitoneShift / 12);
  playTone(ctx, 523.25 * ratio, 0, 0.14, 'triangle', 0.085);
  playTone(ctx, 659.25 * ratio, 0.08, 0.2, 'triangle', 0.09);
}

export function playWrongSound(enabled) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 220, 0, 0.14, 'sine', 0.07);
  playTone(ctx, 185, 0.09, 0.22, 'sine', 0.065);
}

export function playCelebrateSound(enabled) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(ctx, freq, idx * 0.085, idx === notes.length - 1 ? 0.36 : 0.18, 'triangle', 0.085);
  });
}

export function playTapSound(enabled) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 600, 0, 0.035, 'sine', 0.03);
}
