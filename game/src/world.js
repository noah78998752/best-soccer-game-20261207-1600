// Night League Soccer: the match itself. A fixed-step world: five-a-side teams on a
// night pitch, a ball with friction, height on shots and bounces off the posts, a
// two-minute clock, goals, kick-offs and a full-time whistle. Crimson (you) attack
// right; Azure attack left. No rendering or input lives here, so the screenshot
// scenes can play the same world forward and freeze it.
import { BALL, FORMATION, GOAL, MATCH_SECONDS, PASS, PITCH, PLAYER, SHOOT, STEP, TACKLE, TEAM } from './config.js';
import { mulberry32, range } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_END = 'end';
export const GOAL_CELEBRATION = 2.6;

const TEAM_IDS = ['crimson', 'azure'];

/** Where a player stands at kick-off, from their team's own goal line. */
function homeSpot(team, slot) {
  const along = team.attacksRight ? slot.along : 1 - slot.along;
  return { x: PITCH.x + along * PITCH.w, y: PITCH.y + slot.across * PITCH.h };
}

function makePlayer(team, slot, index) {
  const home = homeSpot(team, slot);
  return {
    team: team.id, role: slot.role, num: slot.role === 'GK' ? 1 : [4, 5, 8, 9][index - 1],
    x: home.x, y: home.y, vx: 0, vy: 0, face: team.attacksRight ? 0 : Math.PI,
    homeX: home.x, homeY: home.y, speed: slot.speed,
    stamina: 1, shootCd: 0, passCd: 0, tackleCd: 0, holdTime: 0,
    targetX: home.x, targetY: home.y, sprinting: false,
  };
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const players = [];
  for (const id of TEAM_IDS) {
    const team = TEAM[id];
    FORMATION.forEach((slot, i) => players.push(makePlayer(team, slot, i)));
  }
  const world = {
    rng, players, seed,
    ball: { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, receiver: null, lastTouch: 'crimson' },
    score: { crimson: 0, azure: 0 },
    shots: { crimson: 0, azure: 0 },
    clockLeft: MATCH_SECONDS,
    phase: PHASE_TITLE,
    phaseTimer: 0,
    goalTeam: null,
    goalScorer: null,
    kickoffTeam: 'crimson',
    controlled: null,
    time: 0,
    crowd: 0.25,
    message: '',
  };
  resetKickoff(world, 'crimson');
  world.controlled = nearestOutfield(world, 'crimson');
  return world;
}

export function pitchCentreY() {
  return PITCH.y + PITCH.h / 2;
}

export function goalTarget(teamId) {
  const attacksRight = TEAM[teamId].attacksRight;
  return { x: attacksRight ? PITCH.x + PITCH.w : PITCH.x, y: pitchCentreY() };
}

export function ownGoal(teamId) {
  const attacksRight = TEAM[teamId].attacksRight;
  return { x: attacksRight ? PITCH.x : PITCH.x + PITCH.w, y: pitchCentreY() };
}

function otherTeam(teamId) {
  return teamId === 'crimson' ? 'azure' : 'crimson';
}

function teamPlayers(world, teamId) {
  return world.players.filter((p) => p.team === teamId);
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The crimson outfield player nearest the ball: who you control. */
function nearestOutfield(world, teamId) {
  const ball = world.ball;
  let best = null;
  let bestD = Infinity;
  for (const p of teamPlayers(world, teamId)) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function resetKickoff(world, teamId) {
  for (const p of world.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.face = TEAM[p.team].attacksRight ? 0 : Math.PI;
    p.shootCd = 0;
    p.passCd = 0;
    p.tackleCd = 0;
    p.holdTime = 0;
  }
  const ball = world.ball;
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = pitchCentreY();
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.receiver = null;
  ball.lastTouch = teamId;
  // The kick-off striker stands over the ball at the centre spot.
  const kickoff = teamPlayers(world, teamId).find((p) => p.role === 'FW');
  const dir = TEAM[teamId].attacksRight ? -1 : 1;
  kickoff.x = ball.x + dir * 30;
  kickoff.y = ball.y;
  kickoff.vx = 0;
  kickoff.vy = 0;
  kickoff.face = TEAM[teamId].attacksRight ? 0 : Math.PI;
  ball.owner = kickoff;
  world.kickoffTeam = teamId;
  world.controlled = nearestOutfield(world, 'crimson');
}

/** Start the match from the title screen. */
export function startMatch(world) {
  resetKickoff(world, 'crimson');
  world.clockLeft = MATCH_SECONDS;
  world.score = { crimson: 0, azure: 0 };
  world.shots = { crimson: 0, azure: 0 };
  world.phase = PHASE_PLAY;
  world.phaseTimer = 0;
  world.goalTeam = null;
  world.message = '';
}

/** Loose ball: shoot it toward the opponent's goal, with a rising arc. An
 *  un-aimed shot picks the far corner from the keeper, so a well-worked opening
 *  beats a keeper who only guards the line. */
export function shootBall(world, player, aimX, aimY) {
  const ball = world.ball;
  const target = goalTarget(player.team);
  let tx;
  let ty;
  if (aimX !== undefined) {
    tx = aimX;
    ty = aimY !== undefined ? aimY : target.y;
  } else {
    const keeper = teamPlayers(world, otherTeam(player.team)).find((p) => p.role === 'GK');
    const cy = pitchCentreY();
    const farCorner = keeper && keeper.y < cy ? cy + GOAL.mouth / 2 - 20 : cy - GOAL.mouth / 2 + 20;
    tx = target.x;
    ty = farCorner + range(world.rng, -24, 24);
  }
  const d = Math.max(1, dist(player.x, player.y, tx, ty));
  const power = SHOOT.power;
  ball.owner = null;
  ball.receiver = null;
  ball.vx = ((tx - player.x) / d) * power;
  ball.vy = ((ty - player.y) / d) * power;
  // The rise scales with the distance to the goal, not the aim point, so a shot
  // still comes down under the bar by the time it reaches the line.
  const dGoal = Math.max(1, dist(player.x, player.y, target.x, target.y));
  ball.vz = SHOOT.rise * (0.65 + 0.35 * Math.min(1, dGoal / 400));
  ball.lastTouch = player.team;
  player.shootCd = SHOOT.cooldown;
  world.shots[player.team] += 1;
}

/** Loose ball: pass it to a teammate ahead of the play. */
export function passBall(world, player) {
  const mates = teamPlayers(world, player.team).filter((m) => m !== player);
  if (mates.length === 0) return false;
  const goal = goalTarget(player.team);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const forward = (m.x - player.x) * (goal.x - player.x) + (m.y - player.y) * (goal.y - player.y);
    const d = dist(player.x, player.y, m.x, m.y);
    if (d < 40) continue;
    let pressure = 0;
    for (const opp of teamPlayers(world, otherTeam(player.team))) {
      if (dist(opp.x, opp.y, m.x, m.y) < 90) pressure += 1;
    }
    const score = forward / Math.max(1, d) - pressure * 60 - Math.abs(d - 260) * 0.2;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (!best) return false;
  const ball = world.ball;
  const d = Math.max(1, dist(player.x, player.y, best.x, best.y));
  const power = Math.min(PASS.power, 260 + d * 0.9);
  ball.owner = null;
  ball.receiver = best;
  ball.vx = ((best.x - player.x) / d) * power;
  ball.vy = ((best.y - player.y) / d) * power;
  ball.vz = 0;
  ball.lastTouch = player.team;
  player.passCd = PASS.cooldown;
  return true;
}

/** Knock a loose ball off an opponent's feet. A carrier just after a first
 *  touch cannot be tackled, so a pass is not instantly undone, and a tackle is
 *  a poke that only sometimes wins the ball — the rest of the time it just
 *  slows the carrier down. Returns 'steal', 'poke' or null. */
export function tackle(world, player) {
  const ball = world.ball;
  if (!ball.owner || ball.owner.team === player.team) return null;
  if (ball.owner.holdTime < 0.25) return null;
  if (dist(player.x, player.y, ball.owner.x, ball.owner.y) > TACKLE.range + PLAYER.radius) return null;
  const carrier = ball.owner;
  player.tackleCd = TACKLE.cooldown;
  if (world.rng() >= TACKLE.success) {
    carrier.vx *= 0.45;
    carrier.vy *= 0.45;
    return 'poke';
  }
  const dx = carrier.x - player.x;
  const dy = carrier.y - player.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  ball.owner = null;
  ball.receiver = null;
  ball.vx = (dx / d) * TACKLE.loosePower + range(world.rng, -60, 60);
  ball.vy = (dy / d) * TACKLE.loosePower + range(world.rng, -60, 60);
  ball.vz = 60;
  ball.lastTouch = player.team;
  return 'steal';
}

/** Steer a player toward a point, capped at their speed (sprint costs stamina). */
function steer(player, tx, ty, dt, { sprint = false, dribble = false, chase = false, dive = false } = {}) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    player.vx *= Math.max(0, 1 - 8 * dt);
    player.vy *= Math.max(0, 1 - 8 * dt);
    return;
  }
  let speed = PLAYER.maxSpeed * player.speed;
  if (sprint && player.stamina > 0.05) speed *= PLAYER.sprintMult;
  if (dribble) speed *= PLAYER.dribbleMult;
  if (chase) speed *= PLAYER.chaseMult;
  if (dive) speed = PLAYER.maxSpeed * player.speed * 1.2;
  const wantX = (dx / d) * speed;
  const wantY = (dy / d) * speed;
  player.vx += (wantX - player.vx) * Math.min(1, 10 * dt);
  player.vy += (wantY - player.vy) * Math.min(1, 10 * dt);
  player.face = Math.atan2(player.vy, player.vx);
}

// The AI: each player picks a target every step. Keepers guard the line, the nearest
// outfield player hunts the ball, the ball carrier dribbles, shoots in range and
// passes under pressure, and everyone else holds a goal-side shape.
function aiTarget(world, p) {
  const ball = world.ball;
  const goal = goalTarget(p.team);
  const own = ownGoal(p.team);
  const mates = teamPlayers(world, p.team);
  const foes = teamPlayers(world, otherTeam(p.team));
  const hasBall = ball.owner && ball.owner.team === p.team;
  const carrier = ball.owner;

  if (p.role === 'GK') {
    const boxInner = own.x + (TEAM[p.team].attacksRight ? 190 : -190);
    const inBox = ball.x >= Math.min(own.x, boxInner) && ball.x <= Math.max(own.x, boxInner);
    if (!ball.owner && inBox && dist(p.x, p.y, ball.x, ball.y) < 220 && ball.z < 12) {
      return { x: ball.x, y: ball.y, act: 'chase' };
    }
    // Dive: a shot flying at the goal gets the keeper moving at full stretch
    // toward where the ball will cross the line — but the guess is a guess, and
    // a well-placed far-corner shot still beats it.
    if (!ball.owner && ball.z < GOAL.crossbarHeight) {
      const towardGoal = TEAM[p.team].attacksRight ? ball.vx < -400 : ball.vx > 400;
      const speed = Math.hypot(ball.vx, ball.vy);
      if (towardGoal && speed > 400) {
        const t = Math.abs((own.x - ball.x) / Math.max(1, Math.abs(ball.vx)));
        const crossY = ball.y + ball.vy * t + range(world.rng, -45, 45);
        const cy = pitchCentreY();
        if (crossY > cy - GOAL.mouth / 2 - 20 && crossY < cy + GOAL.mouth / 2 + 20) {
          const guardX = own.x + (TEAM[p.team].attacksRight ? 26 : -26);
          return { x: guardX, y: Math.max(cy - GOAL.mouth / 2, Math.min(cy + GOAL.mouth / 2, crossY)), act: 'dive' };
        }
      }
    }
    const guardX = own.x + (TEAM[p.team].attacksRight ? 26 : -26);
    return { x: guardX, y: Math.max(pitchCentreY() - 58, Math.min(pitchCentreY() + 58, ball.y)), act: 'guard' };
  }

  if (carrier === p) {
    const dGoal = dist(p.x, p.y, goal.x, goal.y);
    let pressured = false;
    for (const f of foes) if (dist(f.x, f.y, p.x, p.y) < 35) pressured = true;
    // Shoot once in range and settled; pass only after a touch, under pressure.
    if (dGoal < SHOOT.range && (p.holdTime > 0.5 || dGoal < 200)) return { x: goal.x, y: goal.y, act: 'shoot' };
    if (pressured && p.holdTime > 1.0 && p.passCd <= 0) return { x: goal.x, y: goal.y, act: 'pass' };
    const lane = Math.sin(world.time * 0.7 + p.num) * 60;
    return { x: goal.x, y: goal.y + lane * 0.4, act: 'dribble' };
  }

  if (hasBall) {
    const shift = (ball.x - (PITCH.x + PITCH.w / 2)) * 0.3;
    const dir = TEAM[p.team].attacksRight ? 1 : -1;
    return { x: p.homeX + shift * dir * 0.4, y: p.homeY + (ball.y - pitchCentreY()) * 0.25, act: 'support' };
  }

  if (!ball.owner) {
    if (ball.receiver === p) return { x: ball.x, y: ball.y, act: 'chase' };
    if (ball.receiver && ball.receiver.team === p.team) {
      return { x: p.homeX, y: p.homeY, act: 'support' };
    }
    const nearest = mates.filter((m) => m.role !== 'GK').reduce((a, b) => (dist(a.x, a.y, ball.x, ball.y) < dist(b.x, b.y, ball.x, ball.y) ? a : b));
    if (nearest === p) return { x: ball.x, y: ball.y, act: 'chase' };
    return { x: p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.18, y: p.homeY + (ball.y - pitchCentreY()) * 0.18, act: 'shape' };
  }

  // Opponent has the ball: only the nearest outfield player presses the carrier,
  // so an attack can actually develop; everyone else holds a goal-side shape.
  const nearest = mates.filter((m) => m.role !== 'GK').reduce((a, b) => (dist(a.x, a.y, carrier.x, carrier.y) < dist(b.x, b.y, carrier.x, carrier.y) ? a : b));
  if (nearest === p) return { x: carrier.x, y: carrier.y, act: 'chase' };
  const midX = (carrier.x + own.x) / 2;
  const midY = (carrier.y + own.y) / 2;
  return { x: midX * 0.4 + p.homeX * 0.6, y: midY * 0.4 + p.homeY * 0.6, act: 'shape' };
}

/** One fixed step. `input` drives the controlled crimson player; returns events. */
export function step(world, dt, input) {
  const events = [];
  world.time += dt;
  world.crowd = Math.max(0.15, world.crowd - dt * 0.06);

  if (world.phase === PHASE_GOAL) {
    world.phaseTimer -= dt;
    celebrate(world, dt);
    if (world.phaseTimer <= 0) {
      resetKickoff(world, otherTeam(world.goalTeam));
      world.phase = PHASE_PLAY;
      world.goalTeam = null;
      events.push('whistle:1');
    }
    integrateBall(world, dt, events);
    return events;
  }
  if (world.phase !== PHASE_PLAY) {
    idleDrift(world, dt);
    return events;
  }

  world.clockLeft -= dt;
  if (world.clockLeft <= 0) {
    world.clockLeft = 0;
    world.phase = PHASE_END;
    world.phaseTimer = 0;
    world.message = finalMessage(world);
    events.push('whistle:2');
    events.push('fulltime');
    return events;
  }

  // Who you control: the ball carrier when crimson have it, else the nearest
  // outfield player, with a little stickiness so control does not flicker.
  const owner = world.ball.owner;
  if (owner && owner.team === 'crimson' && owner.role !== 'GK') {
    world.controlled = owner;
  } else {
    const near = nearestOutfield(world, 'crimson');
    const cur = world.controlled;
    if (!cur || near === cur || dist(near.x, near.y, world.ball.x, world.ball.y) < dist(cur.x, cur.y, world.ball.x, world.ball.y) - 30) {
      world.controlled = near;
    }
  }

  for (const p of world.players) {
    p.shootCd = Math.max(0, p.shootCd - dt);
    p.passCd = Math.max(0, p.passCd - dt);
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    if (world.ball.owner === p) p.holdTime += dt;
    else p.holdTime = 0;
  }

  // The controlled player follows the keys; everyone else follows the AI.
  for (const p of world.players) {
    if (p === world.controlled) {
      const dir = input.move;
      const sprint = input.sprint && p.stamina > 0.05;
      p.sprinting = sprint && (dir.x !== 0 || dir.y !== 0);
      if (p.sprinting) p.stamina = Math.max(0, p.stamina - dt * 0.45);
      else p.stamina = Math.min(1, p.stamina + dt * 0.12);
      const tx = p.x + dir.x * 100;
      const ty = p.y + dir.y * 100;
      steer(p, tx, ty, dt, { sprint, dribble: world.ball.owner === p });
      if (world.ball.owner === p) {
        if (input.shoot && p.shootCd <= 0) {
          const aim = dir.x !== 0 || dir.y !== 0 ? { x: p.x + dir.x * 300, y: p.y + dir.y * 300 } : undefined;
          shootBall(world, p, aim ? aim.x : undefined, aim ? aim.y : undefined);
          events.push('kick:hard');
        } else if (input.pass && p.passCd <= 0) {
          if (passBall(world, p)) events.push('kick:soft');
        }
      } else if (input.tackle && p.tackleCd <= 0) {
        if (tackle(world, p)) events.push('kick:soft');
      }
    } else {
      const plan = aiTarget(world, p);
      p.sprinting = false;
      steer(p, plan.x, plan.y, dt, { dribble: world.ball.owner === p, chase: plan.act === 'chase', dive: plan.act === 'dive' });
      if (world.ball.owner === p) {
        if (plan.act === 'shoot' && p.shootCd <= 0) {
          shootBall(world, p);
          events.push('kick:hard');
        } else if (plan.act === 'pass' && p.passCd <= 0) {
          if (passBall(world, p)) events.push('kick:soft');
        }
      } else if (plan.act === 'chase' && p.tackleCd <= 0 && world.ball.owner && world.ball.owner.team !== p.team) {
        if (dist(p.x, p.y, world.ball.owner.x, world.ball.owner.y) < TACKLE.range + PLAYER.radius) {
          if (tackle(world, p)) events.push('kick:soft');
        }
      }
      if (p.role === 'GK' && world.ball.owner === p && p.holdTime > 0.9) {
        // The keeper holds it a beat, then clears upfield to a teammate.
        passBall(world, p);
        events.push('kick:soft');
      }
    }
  }

  // Keep players apart and inside the pitch.
  separate(world);
  for (const p of world.players) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const margin = PLAYER.radius * 0.6;
    p.x = Math.max(PITCH.x - margin + (p.role === 'GK' ? GOAL.depth : 0) * 0, Math.min(PITCH.x + PITCH.w + margin, p.x));
    p.y = Math.max(PITCH.y + margin, Math.min(PITCH.y + PITCH.h - margin, p.y));
    // Keepers may step into their own goal mouth, nobody else may.
    if (p.role !== 'GK') {
      if (p.x < PITCH.x + 2) p.x = PITCH.x + 2;
      if (p.x > PITCH.x + PITCH.w - 2) p.x = PITCH.x + PITCH.w - 2;
    }
  }

  integrateBall(world, dt, events);
  return events;
}

function celebrate(world, dt) {
  for (const p of world.players) {
    if (p.team === world.goalTeam) {
      p.y += Math.sin(world.time * 9 + p.num) * 14 * dt;
    }
    p.vx *= 0.9;
    p.vy *= 0.9;
  }
}

function idleDrift(world, dt) {
  for (const p of world.players) {
    p.x += Math.sin(world.time * 0.5 + p.num * 1.7) * 2 * dt;
    p.y += Math.cos(world.time * 0.4 + p.num * 2.3) * 2 * dt;
  }
}

function separate(world) {
  const ps = world.players;
  for (let i = 0; i < ps.length; i += 1) {
    for (let j = i + 1; j < ps.length; j += 1) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function postBounce(ball, px, py, events) {
  const dx = ball.x - px;
  const dy = ball.y - py;
  const d = Math.hypot(dx, dy);
  const min = GOAL.postRadius + BALL.radius;
  if (d >= min || d < 0.01 || ball.z > GOAL.crossbarHeight) return;
  const nx = dx / d;
  const ny = dy / d;
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) {
    ball.vx -= 2 * dot * nx;
    ball.vy -= 2 * dot * ny;
    ball.vx *= 0.7;
    ball.vy *= 0.7;
    events.push('post');
  }
  ball.x = px + nx * min;
  ball.y = py + ny * min;
}

function integrateBall(world, dt, events) {
  const ball = world.ball;
  if (ball.owner) {
    const o = ball.owner;
    const fx = Math.cos(o.face);
    const fy = Math.sin(o.face);
    ball.x = o.x + fx * (PLAYER.radius + BALL.radius + 2);
    ball.y = o.y + fy * (PLAYER.radius + BALL.radius + 2);
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz > 0) ball.vz -= 520 * dt;
  if (ball.z < 0) { ball.z = 0; ball.vz = Math.abs(ball.vz) * 0.35; if (Math.abs(ball.vz) < 40) ball.vz = 0; }
  const damp = Math.max(0, 1 - BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }

  const cy = pitchCentreY();
  const mouthTop = cy - GOAL.mouth / 2;
  const mouthBottom = cy + GOAL.mouth / 2;
  const inMouth = ball.y > mouthTop && ball.y < mouthBottom;

  // Goal detection, only while the match is live: once the ball is in the net the
  // celebration runs and the same ball must not score again every step.
  if (world.phase === PHASE_PLAY && ball.z < GOAL.crossbarHeight) {
    if (ball.x < PITCH.x - BALL.radius && inMouth) return scoreGoal(world, 'azure', events);
    if (ball.x > PITCH.x + PITCH.w + BALL.radius && inMouth) return scoreGoal(world, 'crimson', events);
  }

  // Posts at both ends.
  postBounce(ball, PITCH.x, mouthTop, events);
  postBounce(ball, PITCH.x, mouthBottom, events);
  postBounce(ball, PITCH.x + PITCH.w, mouthTop, events);
  postBounce(ball, PITCH.x + PITCH.w, mouthBottom, events);

  // Walls: the touchlines bounce; the goal lines bounce outside the mouth, and
  // the ball rattles in the net's depth only after a goal, which ends the play.
  if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > PITCH.y + PITCH.h - BALL.radius) { ball.y = PITCH.y + PITCH.h - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.55; }
  if (!inMouth || ball.z >= GOAL.crossbarHeight) {
    if (ball.x < PITCH.x + BALL.radius) { ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.55; }
    if (ball.x > PITCH.x + PITCH.w - BALL.radius) { ball.x = PITCH.x + PITCH.w - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.55; }
  } else {
    if (ball.x < PITCH.x - GOAL.depth) { ball.x = PITCH.x - GOAL.depth; ball.vx = Math.abs(ball.vx) * 0.4; }
    if (ball.x > PITCH.x + PITCH.w + GOAL.depth) { ball.x = PITCH.x + PITCH.w + GOAL.depth; ball.vx = -Math.abs(ball.vx) * 0.4; }
  }

  // A slow ball near a player is trapped; a fast one is parried by the keeper.
  // Head height counts: a rising shot is still a ball the keeper can reach.
  if (ball.z < 30) {
    for (const p of world.players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < PLAYER.radius + BALL.radius + 2) {
        const ballSpeed = Math.hypot(ball.vx, ball.vy);
        if (ballSpeed < BALL.collectSpeed || ball.receiver === p) {
          ball.owner = p;
          ball.receiver = null;
          ball.lastTouch = p.team;
          return;
        }
        if (p.role === 'GK') {
          const nx = (ball.x - p.x) / Math.max(1, d);
          const ny = (ball.y - p.y) / Math.max(1, d);
          ball.vx = nx * 320 + range(world.rng, -40, 40);
          ball.vy = ny * 320 + range(world.rng, -40, 40);
          ball.vz = 120;
          events.push('save');
        }
      }
    }
  }
}

function scoreGoal(world, teamId, events) {
  world.score[teamId] += 1;
  world.goalTeam = teamId;
  world.goalScorer = world.ball.lastTouch === teamId ? world.ball.owner : null;
  world.phase = PHASE_GOAL;
  world.phaseTimer = GOAL_CELEBRATION;
  world.crowd = 1;
  world.ball.owner = null;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  events.push(`goal:${teamId}`);
}

function finalMessage(world) {
  const { crimson, azure } = world.score;
  if (crimson > azure) return 'CRIMSON TAKE THE NIGHT';
  if (azure > crimson) return 'AZURE TAKE THE NIGHT';
  return 'DEAD LEVEL AFTER TWO MINUTES';
}

export function clockText(world) {
  const total = Math.max(0, Math.ceil(world.clockLeft));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function scoreText(world) {
  return `${world.score.crimson} - ${world.score.azure}`;
}

export function phaseLabel(world) {
  if (world.phase === PHASE_END) return 'FULL TIME';
  if (world.phase === PHASE_GOAL) return 'GOAL';
  return world.clockLeft > 60 ? '1ST HALF' : '2ND HALF';
}

export { STEP };
