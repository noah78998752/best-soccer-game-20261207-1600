// Every sound is synthesized with WebAudio: no audio files, no network. The context
// is created on the first user gesture (browsers block audio before one), and every
// call below is a no-op until then, so screenshot mode stays silent.
let ctx = null, master = null;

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
  } catch { ctx = null; }
}

function tone(type, from, to, at, dur, gain) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(at, dur, gain, freq, q) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + at;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t0); src.stop(t0 + dur);
}

/** A boot thump plus a grassy swish when a foot meets the ball. */
export function playKick(hard = false) {
  tone('sine', hard ? 150 : 120, 45, 0, 0.12, hard ? 0.5 : 0.35);
  noise(0, 0.08, 0.12, 900, 0.8);
}

/** The referee's whistle: two blasts for kick-off and full time, one for a goal. */
export function playWhistle(blasts = 1) {
  for (let i = 0; i < blasts; i += 1) {
    tone('square', 2350, 2250, i * 0.32, 0.26, 0.12);
    tone('square', 2480, 2400, i * 0.32, 0.26, 0.06);
  }
}

/** The crowd: a rising roar, a whistle, and a little chant on top. */
export function playGoalCheer() {
  noise(0, 1.6, 0.4, 700, 0.4);
  noise(0.1, 1.2, 0.25, 1600, 0.5);
  playWhistle(1);
  tone('triangle', 523, null, 0.15, 0.18, 0.14);
  tone('triangle', 659, null, 0.33, 0.18, 0.14);
  tone('triangle', 784, null, 0.51, 0.3, 0.16);
}

/** A soft tick for menu buttons. */
export function playClick() {
  tone('triangle', 660, 520, 0, 0.07, 0.18);
}
