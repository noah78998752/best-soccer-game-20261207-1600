// Night League Soccer: the entry point. A canvas fills the window, the world
// advances in fixed steps, and the renderer draws it. With ?shot=start|play|goal|end
// the game instead stages one deterministic scene from a seed and freezes it, so
// screenshots are reproducible renders of the game's own code.
import { VIEW } from './config.js';
import { createWorld, startMatch, step, PHASE_END, PHASE_GOAL, PHASE_PLAY, PHASE_TITLE } from './world.js';
import { draw, refreshOverlays } from './render.js';
import { installInput, moveDirection, takeActions, takeClick } from './input.js';
import { playClick, playGoalCheer, playKick, playWhistle, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
// The stands/title/end bakes use the bundled fonts: rebuild them once loaded,
// so the ad boards and title never stay stuck in fallback type.
document.fonts.ready.then(refreshOverlays).catch(() => {});

/** Fit the 1280x720 game into the window, letterboxed. */
function resize() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = Math.floor(VIEW.width * scale);
  canvas.height = Math.floor(VIEW.height * scale);
  canvas.style.width = `${canvas.width}px`;
  canvas.style.height = `${canvas.height}px`;
  return scale;
}
let scale = resize();
window.addEventListener('resize', () => { scale = resize(); });

function announce(world) {
  if (!statusEl) return;
  const score = `Crimson ${world.score.crimson}, Azure ${world.score.azure}.`;
  const text = world.phase === PHASE_END ? `Full time. ${score} ${world.message}`
    : world.phase === PHASE_GOAL ? `Goal for ${world.goalTeam}. ${score}` : score;
  if (statusEl.textContent !== text) statusEl.textContent = text;
}

function handleEvents(events) {
  for (const event of events) {
    if (event === 'kick:hard') playKick(true);
    else if (event === 'kick:soft') playKick(false);
    else if (event === 'whistle:1') playWhistle(1);
    else if (event === 'whistle:2') playWhistle(2);
    else if (event.startsWith('goal:')) playGoalCheer();
  }
}

function render(world, t) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return draw(ctx, world, t);
}

if (shotName !== null) {
  // One frozen frame: staged synchronously at load, drawn at a fixed time so the
  // render does not depend on when the screenshot is taken. The first paint waits
  // for the bundled display fonts, so a screenshot never catches fallback type.
  const fontsReady = Promise.all([
    document.fonts.load('40px Anton'),
    document.fonts.load('16px "Russo One"'),
  ]).catch(() => {});
  const world = stageShot(shotName, seed);
  fontsReady.then(() => {
    render(world, 1.0);
    // Keep repainting the same frame in case the shot lands after a resize.
    const repaint = () => { render(world, 1.0); requestAnimationFrame(repaint); };
    requestAnimationFrame(repaint);
  });
} else {
  const world = createWorld(1);
  const idle = { move: { x: 0, y: 0 }, shoot: false, pass: false, tackle: false, sprint: false };
  let buttons = [];
  let last = performance.now();
  let acc = 0;

  installInput(canvas, () => unlockAudio());

  function frame(now) {
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    const actions = takeActions();
    const click = takeClick();
    if (click) {
      const logical = { x: click.x / scale, y: click.y / scale };
      const hit = buttons.find((b) => logical.x >= b.x && logical.x <= b.x + b.w && logical.y >= b.y && logical.y <= b.y + b.h);
      if (hit) {
        playClick();
        if (hit.id === 'start' || hit.id === 'restart') { startMatch(world); playWhistle(2); }
      }
    }
    if (actions.start && world.phase === PHASE_TITLE) { startMatch(world); playWhistle(2); }
    if (actions.restart && world.phase === PHASE_END) { startMatch(world); playWhistle(2); }
    // Fixed steps through the accumulator in every phase: the title and
    // full-time idle drift used to run once per frame, so they drifted at
    // different speeds on 30Hz, 60Hz and 120Hz displays.
    acc += elapsed;
    while (acc >= STEP) {
      acc -= STEP;
      const live = world.phase === PHASE_PLAY || world.phase === PHASE_GOAL;
      const events = step(world, STEP, live
        ? { move: moveDirection(), shoot: actions.shoot, pass: actions.pass, tackle: actions.tackle, sprint: actions.sprint }
        : idle);
      actions.shoot = false; actions.pass = false; actions.tackle = false;
      handleEvents(events);
    }
    buttons = render(world, world.time);
    announce(world);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
