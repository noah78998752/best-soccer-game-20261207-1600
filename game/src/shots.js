// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// match forward from a fresh seeded world for a fixed number of steps, steered by
// an autopilot that drives the controlled crimson player (chase the ball, dribble
// upfield, shoot in range, tackle the carrier), so the frame is what a real game
// looks like and the same seed always gives the same frame.
import { PITCH, STEP } from './config.js';
import { createWorld, goalTarget, startMatch, step, PHASE_END, PHASE_GOAL, PHASE_PLAY } from './world.js';

const START_SECONDS = 1.5, PLAY_SECONDS = 32;
const GOAL_LIMIT_SECONDS = 105, GOAL_HOLD_SECONDS = 0.8;
const END_LIMIT_SECONDS = 160;

function autopilot(world) {
  const ball = world.ball, p = world.controlled;
  const input = { move: { x: 0, y: 0 }, shoot: false, pass: false, tackle: false, sprint: false };
  if (!p) return input;
  const dx = ball.x - p.x, dy = ball.y - p.y;
  const dBall = Math.hypot(dx, dy);
  if (ball.owner === p) {
    const goal = goalTarget('crimson');
    const dGoal = Math.hypot(goal.x - p.x, goal.y - p.y);
    input.move = { x: (goal.x - p.x) / Math.max(1, dGoal), y: (goal.y - p.y) / Math.max(1, dGoal) };
    if (dGoal < 250) {
      // Stand still to shoot: with no movement direction the shot takes the
      // far-corner aim, like the AI's, instead of going straight at the keeper.
      input.move = { x: 0, y: 0 };
      input.shoot = true;
    } else if (p.passCd <= 0) {
      let pressured = false;
      for (const foe of world.players) {
        if (foe.team === 'azure' && Math.hypot(foe.x - p.x, foe.y - p.y) < 48) pressured = true;
      }
      if (pressured) input.pass = true;
    }
    return input;
  }
  if (dBall > 1) input.move = { x: dx / dBall, y: dy / dBall };
  if (dBall > 260 && p.stamina > 0.3) input.sprint = true;
  if (ball.owner && ball.owner.team === 'azure' && dBall < 40) input.tackle = true;
  return input;
}

function simulate(world, seconds, until) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    step(world, STEP, autopilot(world));
    if (until && until(world)) break;
  }
}

/** Stage the finish for the goal shot: the ball a stride inside the net, the
 *  striker closing in, the keeper beaten to the wrong side — then the next step
 *  scores it through the world's own goal detection. */
function stageGoalFallback(world) {
  const striker = world.players.find((p) => p.team === 'crimson' && p.role === 'FW');
  const keeper = world.players.find((p) => p.team === 'azure' && p.role === 'GK');
  striker.x = PITCH.x + PITCH.w - 180; striker.y = PITCH.y + PITCH.h / 2 + 30;
  striker.vx = 0; striker.vy = 0;
  keeper.x = PITCH.x + PITCH.w - 40; keeper.y = PITCH.y + PITCH.h / 2 - 60;
  keeper.vx = 0; keeper.vy = 0;
  world.ball.owner = null; world.ball.receiver = null;
  world.ball.x = PITCH.x + PITCH.w + 14; world.ball.y = PITCH.y + PITCH.h / 2 - 30;
  world.ball.z = 0; world.ball.vx = 60; world.ball.vy = 0; world.ball.vz = 0;
  world.ball.lastTouch = 'crimson';
}

/**
 * Build the world for the named scene (start, play, goal or end; any other name
 * is start) and freeze it there for the screenshot.
 */
export function stageShot(name, seed) {
  const world = createWorld(seed);
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    simulate(world, START_SECONDS);
    return world;
  }
  startMatch(world);
  if (name === 'play') {
    // A 32-second run can end mid-celebration; retry from a fresh kick-off
    // until the frozen frame is actually live play.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      simulate(world, PLAY_SECONDS);
      if (world.phase === PHASE_PLAY) return world;
      startMatch(world);
    }
    return world;
  }
  if (name === 'goal') {
    simulate(world, GOAL_LIMIT_SECONDS, (w) => w.phase === PHASE_GOAL);
    if (world.phase !== PHASE_GOAL) {
      stageGoalFallback(world);
      simulate(world, 2, (w) => w.phase === PHASE_GOAL);
    }
    if (world.phase === PHASE_GOAL) simulate(world, GOAL_HOLD_SECONDS);
    return world;
  }
  // end: the whole two minutes, to the full-time whistle.
  simulate(world, END_LIMIT_SECONDS, (w) => w.phase === PHASE_END);
  return world;
}
