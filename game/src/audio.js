// Every sound is synthesized with WebAudio: no audio files, no network. The context
// is created on the first user gesture (browsers block audio before one), and every
// call below is a no-op until then, so screenshot mode stays silent.
let ctx = null;
let master = null;

export function unlockAudio() {
  if (ctx !== null) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

function tone({ type = 'sine', from = 440, to = null, at = 0, dur = 0.15, gain = 0.3 }) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ at = 0, dur = 0.2, gain = 0.25, freq = 1200, q = 0.8 }) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + at;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
  src.stop(t0 + dur);
}

/** A boot thump plus a grassy swish when a foot meets the ball. */
export function playKick(hard = false) {
  tone({ type: 'sine', from: hard ? 150 : 120, to: 45, dur: 0.12, gain: hard ? 0.5 : 0.35 });
  noise({ dur: 0.08, gain: 0.12, freq: 900 });
}

/** The referee's whistle: two blasts for kick-off and full time, one for a goal. */
export function playWhistle(blasts = 1) {
  for (let i = 0; i < blasts; i += 1) {
    tone({ type: 'square', from: 2350, to: 2250, at: i * 0.32, dur: 0.26, gain: 0.12 });
    tone({ type: 'square', from: 2480, to: 2400, at: i * 0.32, dur: 0.26, gain: 0.06 });
  }
}

/** The crowd: a rising roar, a whistle, and a little chant on top. */
export function playGoalCheer() {
  noise({ dur: 1.6, gain: 0.4, freq: 700, q: 0.4 });
  noise({ at: 0.1, dur: 1.2, gain: 0.25, freq: 1600, q: 0.5 });
  playWhistle(1);
  tone({ type: 'triangle', from: 523, dur: 0.18, gain: 0.14, at: 0.15 });
  tone({ type: 'triangle', from: 659, dur: 0.18, gain: 0.14, at: 0.33 });
  tone({ type: 'triangle', from: 784, dur: 0.3, gain: 0.16, at: 0.51 });
}

/** A soft tick for menu buttons. */
export function playClick() {
  tone({ type: 'triangle', from: 660, to: 520, dur: 0.07, gain: 0.18 });
}
