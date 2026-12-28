// Synthesized Web Audio SFX for Wavelength (zero external audio assets)

let audioCtx = null;
let lastTickTime = 0;
let lastTickNotch = -1;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playDialTick(value = 50) {
  const notch = Math.round(Number(value || 0) / 2);
  if (notch === lastTickNotch) return;
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (nowMs - lastTickTime < 28) return;
  lastTickTime = nowMs;
  lastTickNotch = notch;

  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const baseFreq = 260 + (Math.max(0, Math.min(100, value)) / 100) * 240;
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.024);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.045, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.032);
}

export function playLockClick() {
  playTone(520, 0.07, 'triangle', 0.07, 0);
  playTone(780, 0.09, 'sine', 0.06, 0.045);
}

export function playRevealSwoosh() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const dur = 0.42;

  // Filtered noise swoosh for mechanical shutter opening
  const bufferSize = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(280, now);
  filter.frequency.exponentialRampToValueAtTime(1650, now + dur * 0.75);
  filter.Q.setValueAtTime(1.8, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
  noise.stop(now + dur + 0.02);
}

export function playPointChime(points = 0) {
  if (points >= 4) {
    // Bullseye 4-pt fanfare
    playTone(523.25, 0.13, 'triangle', 0.1, 0);
    playTone(659.25, 0.13, 'triangle', 0.1, 0.08);
    playTone(783.99, 0.14, 'triangle', 0.1, 0.16);
    playTone(1046.5, 0.36, 'sine', 0.12, 0.24);
  } else if (points === 3) {
    playTone(493.88, 0.13, 'triangle', 0.09, 0);
    playTone(659.25, 0.14, 'triangle', 0.09, 0.08);
    playTone(783.99, 0.26, 'sine', 0.1, 0.16);
  } else if (points >= 1) {
    playTone(440, 0.13, 'triangle', 0.08, 0);
    playTone(587.33, 0.22, 'sine', 0.085, 0.09);
  } else {
    playTone(230, 0.16, 'sawtooth', 0.045, 0);
    playTone(185, 0.24, 'triangle', 0.05, 0.11);
  }
}

export function playGameOverChime() {
  playTone(523.25, 0.14, 'triangle', 0.09, 0);
  playTone(659.25, 0.14, 'triangle', 0.09, 0.1);
  playTone(783.99, 0.14, 'triangle', 0.1, 0.2);
  playTone(1046.5, 0.42, 'sine', 0.11, 0.3);
}
