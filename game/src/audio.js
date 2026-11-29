// Procedural sound: every noise in the valley is synthesised with WebAudio, so the game ships no
// audio files and makes no request. The context is created on the first click (the browser's
// autoplay rule), and each effect is a short oscillator/noise envelope through one master gain.

let ctx = null;
let master = null;
let noiseBuffer = null;

const now = () => (ctx ? ctx.currentTime : 0);

/** Create or resume the audio context. Call from a real user gesture. */
export function unlockAudio() {
  if (typeof window === 'undefined') return;
  if (ctx === null) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.2;
    master.connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function tone({ freq = 440, to = null, type = 'sine', dur = 0.18, gain = 0.3, delay = 0 }) {
  if (ctx === null) return;
  const t = now() + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(env).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise({ dur = 0.16, gain = 0.18, cutoff = 1400, delay = 0 }) {
  if (ctx === null || noiseBuffer === null) return;
  const t = now() + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.35), t + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(env).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

function arp(freqs, step = 0.085, type = 'triangle', gain = 0.22) {
  freqs.forEach((f, i) => tone({ freq: f, type, dur: 0.22, gain, delay: i * step }));
}

/** The pickaxe biting different blocks. */
export function sfxMine(blockName = 'stone') {
  noise({ dur: 0.1, gain: 0.2, cutoff: 1700 });
  const base = blockName === 'crystal' ? 620 : blockName === 'prism' ? 760 : 150;
  tone({ freq: base, to: base * 0.6, type: 'square', dur: 0.08, gain: 0.12 });
  if (blockName === 'crystal' || blockName === 'prism') {
    tone({ freq: base * 1.8, type: 'sine', dur: 0.24, gain: 0.1, delay: 0.02 });
  }
}

export function sfxBuild() {
  noise({ dur: 0.12, gain: 0.16, cutoff: 900 });
  tone({ freq: 128, to: 82, type: 'triangle', dur: 0.1, gain: 0.2 });
}

export function sfxLightPiece() {
  arp([622, 932], 0.05, 'sine', 0.16);
  tone({ freq: 1568, type: 'triangle', dur: 0.3, gain: 0.08, delay: 0.05 });
}

export function sfxRotate() {
  tone({ freq: 760, to: 1020, type: 'square', dur: 0.055, gain: 0.06 });
}

export function sfxRemove() {
  tone({ freq: 420, to: 220, type: 'triangle', dur: 0.14, gain: 0.14 });
}

export function sfxRelic() {
  arp([523, 659, 784, 1047, 1319], 0.075, 'triangle', 0.2);
  tone({ freq: 2093, type: 'sine', dur: 0.8, gain: 0.07, delay: 0.24 });
  noise({ dur: 0.5, gain: 0.06, cutoff: 5200, delay: 0.05 });
}

export function sfxTorch() {
  arp([392, 587, 784], 0.06, 'sine', 0.14);
  noise({ dur: 0.35, gain: 0.05, cutoff: 2600 });
}

/** A converger reforging R + G + B: a bright crystal chime that opens like a chord. */
export function sfxCharged() {
  arp([523, 659, 784, 1047, 1319], 0.06, 'sine', 0.18);
  tone({ freq: 2637, type: 'triangle', dur: 0.9, gain: 0.08, delay: 0.18 });
  noise({ dur: 0.6, gain: 0.05, cutoff: 6000, delay: 0.04 });
}

/** The soft bell that rings when the sun arc moves. */
export function sfxSun() {
  tone({ freq: 784, type: 'sine', dur: 0.28, gain: 0.07 });
  tone({ freq: 1175, type: 'sine', dur: 0.5, gain: 0.05, delay: 0.06 });
}

export function sfxSurge() {
  tone({ freq: 62, to: 34, type: 'sawtooth', dur: 1.4, gain: 0.16 });
  tone({ freq: 46, to: 28, type: 'sine', dur: 1.7, gain: 0.2, delay: 0.1 });
  noise({ dur: 1.2, gain: 0.1, cutoff: 420 });
}

export function sfxDrown() {
  tone({ freq: 180, to: 60, type: 'sine', dur: 1.1, gain: 0.18 });
  noise({ dur: 1.0, gain: 0.08, cutoff: 500 });
}

export function sfxDeny() {
  tone({ freq: 150, to: 110, type: 'square', dur: 0.12, gain: 0.09 });
}

export function sfxSelect() {
  tone({ freq: 980, type: 'sine', dur: 0.045, gain: 0.05 });
}

export function sfxStart() {
  arp([262, 392, 523, 784], 0.09, 'triangle', 0.18);
  tone({ freq: 1047, type: 'sine', dur: 0.9, gain: 0.08, delay: 0.36 });
}

export function sfxWin() {
  arp([392, 523, 659, 784, 1047, 1319], 0.11, 'triangle', 0.22);
  tone({ freq: 1568, type: 'sine', dur: 1.6, gain: 0.1, delay: 0.7 });
  noise({ dur: 1.2, gain: 0.05, cutoff: 5000, delay: 0.4 });
}

export function sfxLose() {
  arp([392, 330, 262, 196, 131], 0.16, 'sawtooth', 0.14);
  tone({ freq: 65, to: 30, type: 'sine', dur: 2.0, gain: 0.2, delay: 0.4 });
}
