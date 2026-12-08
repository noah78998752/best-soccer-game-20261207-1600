// Night League Soccer: everything the eye sees. A floodlit night stadium drawn on
// one canvas: stands full of crowd dots, striped pitch, marked areas, two goals
// with nets, readable kits, a ball that casts a shadow and rises on shots, and a
// big scoreboard with the clock. Overlays (title, goal, full time) are drawn over
// the live pitch, never instead of it, so every screenshot still shows the game.
import { BALL, GOAL, PITCH, PLAYER, TEAM, VIEW } from './config.js';
import { clockText, phaseLabel, pitchCentreY } from './world.js';
import { mulberry32 } from './random.js';

const CROWD_SEED = 20261207;
const CROWD_COLORS = ['#d8cfc0', '#c9b8a3', '#e8e0d0', '#b8a88f', '#f0e6d2', '#a89a86', '#e63946', '#2f7fe0', '#f4d35e', '#8ecae6'];
const BOARD_ADS = ['NIGHT LEAGUE', 'MAKE.FUN CUP', 'CRIMSON FC', 'AZURE UTD', 'FLOODLIT FRIDAY'];
const CONFETTI_COLORS = ['#f4d35e', '#e63946', '#2f7fe0', '#ffffff', '#7fb8ff', '#ff7a85'];

// The crowd is fixed at load: the same faces in the same seats every frame, so a
// screenshot staged from a seed is reproducible and the stands never reshuffle.
function buildCrowd() {
  const rng = mulberry32(CROWD_SEED);
  const dots = [];
  const rows = (y0, y1) => {
    for (let y = y0; y < y1; y += 13) {
      for (let x = 8; x < VIEW.width - 8; x += 11) {
        if (rng() < 0.16) continue;
        dots.push({ x: x + rng() * 6 - 3, y: y + rng() * 5 - 2, r: 2.4 + rng() * 1.8, color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], wave: rng() * Math.PI * 2, speed: 1.6 + rng() * 2.4 });
      }
    }
  };
  rows(10, 108);
  rows(636, 706);
  return dots;
}
const CROWD = buildCrowd();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, world, t) {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const excitement = world ? world.crowd : 0.25;
  for (const dot of CROWD) {
    const jump = excitement > 0.55 ? Math.abs(Math.sin(t * dot.speed + dot.wave)) * 7 * excitement : 0;
    ctx.fillStyle = dot.color;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floodlight glow from the four corners.
  for (const [gx, gy] of [[0, 0], [VIEW.width, 0], [0, VIEW.height], [VIEW.width, VIEW.height]]) {
    const g = ctx.createRadialGradient(gx, gy, 40, gx, gy, 620);
    g.addColorStop(0, 'rgba(190, 220, 255, 0.13)');
    g.addColorStop(1, 'rgba(190, 220, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  // Ad boards between the stands and the pitch.
  ctx.fillStyle = '#101828';
  ctx.fillRect(0, 112, VIEW.width, 20);
  ctx.fillRect(0, 588, VIEW.width, 20);
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < BOARD_ADS.length; i += 1) {
    const x = ((i + 0.5) / BOARD_ADS.length) * VIEW.width;
    ctx.fillStyle = i % 2 === 0 ? '#f4d35e' : '#e8f0ff';
    ctx.fillText(BOARD_ADS[i], x, 122);
    ctx.fillStyle = i % 2 === 0 ? '#e8f0ff' : '#f4d35e';
    ctx.fillText(BOARD_ADS[(i + 2) % BOARD_ADS.length], x, 598);
  }
}

function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  // Mow stripes, dark under the lights.
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#1e7a35' : '#18652b';
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 168), y + 78, 168, h - 156);
    ctx.strokeRect(Math.min(gx, gx + dir * 68), y + 138, 68, h - 276);
    ctx.beginPath();
    ctx.arc(gx + dir * 118, y + h / 2, 6, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(gx + dir * 118, y + h / 2, 78, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [[x, y, 0], [x + w, y, Math.PI / 2], [x + w, y + h, Math.PI], [x, y + h, -Math.PI / 2]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const cy = pitchCentreY();
  const mouthTop = cy - GOAL.mouth / 2;
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    const netX = gx + dir * GOAL.depth;
    // Net: dark box with a white mesh.
    ctx.fillStyle = 'rgba(8, 12, 24, 0.85)';
    ctx.fillRect(Math.min(gx, netX), mouthTop, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      const ny = mouthTop + (GOAL.mouth / 5) * i;
      ctx.beginPath();
      ctx.moveTo(Math.min(gx, netX), ny);
      ctx.lineTo(Math.max(gx, netX), ny);
      ctx.stroke();
    }
    for (let i = 1; i < 4; i += 1) {
      const nx = Math.min(gx, netX) + (GOAL.depth / 4) * i;
      ctx.beginPath();
      ctx.moveTo(nx, mouthTop);
      ctx.lineTo(nx, mouthTop + GOAL.mouth);
      ctx.stroke();
    }
    // Frame and posts.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(Math.min(gx, netX), mouthTop, GOAL.depth, GOAL.mouth);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx, mouthTop, GOAL.postRadius + 2, 0, Math.PI * 2);
    ctx.arc(gx, mouthTop + GOAL.mouth, GOAL.postRadius + 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, p, isControlled, t) {
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER.radius * 0.85, PLAYER.radius * 0.9, PLAYER.radius * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  const team = TEAM[p.team];
  const bob = p.role === 'GK' ? 0 : Math.abs(Math.sin(t * 6 + p.num * 2)) * (Math.hypot(p.vx, p.vy) > 30 ? 1.5 : 0.4);
  const cy = p.y - bob;
  if (isControlled) {
    ctx.strokeStyle = '#f4d35e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, cy, PLAYER.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    // Marker above the player you control.
    ctx.fillStyle = '#f4d35e';
    ctx.beginPath();
    ctx.moveTo(p.x, cy - PLAYER.radius - 16);
    ctx.lineTo(p.x - 7, cy - PLAYER.radius - 26);
    ctx.lineTo(p.x + 7, cy - PLAYER.radius - 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = team.main;
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, cy, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, cy);
  ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER.radius - 2), cy + Math.sin(p.face) * (PLAYER.radius - 2));
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, cy + 0.5);
  if (isControlled && p.stamina < 0.99) {
    const w = 40;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, p.x - w / 2, p.y + PLAYER.radius + 8, w, 6, 3);
    ctx.fill();
    ctx.fillStyle = p.stamina > 0.3 ? '#7ee081' : '#f4d35e';
    roundRect(ctx, p.x - w / 2, p.y + PLAYER.radius + 8, w * p.stamina, 6, 3);
    ctx.fill();
  }
}

function drawBall(ctx, ball) {
  const groundY = ball.y;
  const ballY = ball.y - ball.z;
  const scale = 1 + ball.z / 260;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(ball.x, groundY + BALL.radius * 0.8, BALL.radius * (1.1 - Math.min(0.5, ball.z / 300)), BALL.radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8f8f2';
  ctx.strokeStyle = '#20242e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, ballY, BALL.radius * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Patches so the ball still reads at speed.
  ctx.fillStyle = '#20242e';
  ctx.beginPath();
  ctx.arc(ball.x - 2.5 * scale, ballY - 2 * scale, 2.6 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + 3.5 * scale, ballY + 2.5 * scale, 2.2 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + 2 * scale, ballY - 4 * scale, 1.8 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, world) {
  const w = 430;
  const h = 56;
  const x = (VIEW.width - w) / 2;
  const y = 6;
  ctx.fillStyle = 'rgba(8, 12, 24, 0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Crimson block.
  ctx.fillStyle = TEAM.crimson.main;
  roundRect(ctx, x + 10, y + 12, 26, 32, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CRI', x + 44, y + 29);
  // Score.
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${world.score.crimson} - ${world.score.azure}`, x + w / 2, y + 24);
  // Azure block.
  ctx.fillStyle = TEAM.azure.main;
  roundRect(ctx, x + w - 36, y + 12, 26, 32, 5);
  ctx.fill();
  ctx.textAlign = 'right';
  ctx.fillText('AZU', x + w - 44, y + 29);
  // Clock and phase under the score.
  ctx.fillStyle = '#f4d35e';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${clockText(world)}  ·  ${phaseLabel(world)}`, x + w / 2, y + 46);
}

function drawConfetti(ctx, t) {
  for (let i = 0; i < 90; i += 1) {
    const seed = i * 2654435761;
    const fall = ((t * 90 + (seed % 300)) % 760) - 20;
    const sway = Math.sin(t * 2 + i) * 18;
    const cx = ((seed >> 3) % 1280 + sway + 1280) % 1280;
    ctx.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    ctx.globalAlpha = 0.95;
    ctx.fillRect(cx, fall, 7, 4);
  }
  ctx.globalAlpha = 1;
}

function drawButton(ctx, button, hover) {
  ctx.fillStyle = hover ? '#f4d35e' : '#ffd94d';
  roundRect(ctx, button.x, button.y, button.w, button.h, 10);
  ctx.fill();
  ctx.strokeStyle = '#8a6d00';
  ctx.lineWidth = 2;
  roundRect(ctx, button.x, button.y, button.w, button.h, 10);
  ctx.stroke();
  ctx.fillStyle = '#1a1400';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
}

function drawTitle(ctx, world, buttons) {
  // Title in the strip between the scoreboard and the pitch, on a dark band so it
  // reads over the crowd, keeping the scoreboard, both goals, both teams and the
  // kick-off ball all in view.
  ctx.fillStyle = 'rgba(8, 12, 24, 0.78)';
  ctx.fillRect(0, 66, VIEW.width, 44);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText('NIGHT LEAGUE SOCCER', VIEW.width / 2, 89);
  // Subtitle, controls and the kick-off button live in the bottom stand.
  ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
  ctx.fillRect(0, 612, VIEW.width, 52);
  ctx.fillStyle = '#f4d35e';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('CRIMSON vs AZURE  ·  TWO MINUTES  ·  WINNER TAKES THE NIGHT', VIEW.width / 2, 626);
  ctx.fillStyle = '#e8f0ff';
  ctx.fillText('WASD / ARROWS move   ·   SPACE shoot / tackle   ·   X pass   ·   SHIFT sprint', VIEW.width / 2, 649);
  const button = { id: 'start', label: 'KICK OFF', x: VIEW.width / 2 - 110, y: 668, w: 220, h: 44 };
  drawButton(ctx, button, false);
  buttons.push(button);
}

function drawGoalBanner(ctx, world, t) {
  drawConfetti(ctx, t);
  const team = TEAM[world.goalTeam || 'crimson'];
  ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
  ctx.fillRect(0, 268, VIEW.width, 150);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = team.light;
  ctx.font = 'bold 92px Arial, sans-serif';
  ctx.fillText('GOAL!', VIEW.width / 2, 322);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText(`${team.name}  ${world.score.crimson} - ${world.score.azure}`, VIEW.width / 2, 386);
}

function drawEndScreen(ctx, world, buttons) {
  ctx.fillStyle = 'rgba(8, 12, 24, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 620;
  const h = 330;
  const x = (VIEW.width - w) / 2;
  const y = 165;
  ctx.fillStyle = '#101828';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#f4d35e';
  ctx.lineWidth = 2.5;
  roundRect(ctx, x, y, w, h, 16);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f4d35e';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, y + 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.fillText(`${world.score.crimson} - ${world.score.azure}`, VIEW.width / 2, y + 108);
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillStyle = '#e8f0ff';
  ctx.fillText(world.message, VIEW.width / 2, y + 168);
  ctx.fillStyle = '#9fb0c8';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText(`SHOTS   CRIMSON ${world.shots.crimson}  ·  AZURE ${world.shots.azure}`, VIEW.width / 2, y + 208);
  const button = { id: 'restart', label: 'PLAY AGAIN', x: VIEW.width / 2 - 110, y: y + 236, w: 220, h: 48 };
  drawButton(ctx, button, false);
  buttons.push(button);
}

/**
 * Draw the world at time `t` (seconds, for crowd and confetti motion). Returns the
 * clickable buttons in logical coordinates, so the main loop can answer clicks.
 */
export function draw(ctx, world, t) {
  const buttons = [];
  drawStands(ctx, world, t);
  drawPitch(ctx);
  drawGoals(ctx);
  for (const p of world.players) drawPlayer(ctx, p, p === world.controlled && world.phase === 'play', t);
  drawBall(ctx, world.ball);
  drawScoreboard(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world, buttons);
  if (world.phase === 'goal') drawGoalBanner(ctx, world, t);
  if (world.phase === 'end') drawEndScreen(ctx, world, buttons);
  // Vignette to hold the night look together.
  const vignette = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 320, VIEW.width / 2, VIEW.height / 2, 900);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  return buttons;
}
