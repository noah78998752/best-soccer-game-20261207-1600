// Night League Soccer: everything the eye sees. A floodlit night stadium on one
// canvas: stands full of crowd figures, striped pitch, two goals with nets, little
// footballers with kits, numbers and running legs, a ball with a proper pentagon
// pattern that spins and rises on shots, and a broadcast score bug. Overlays
// (title, goal, full time) are drawn over the live pitch, never instead of it.
//
// Display type is Anton (condensed broadcast headlines) and Russo One (sporty
// labels), bundled in game/fonts/ and loaded via @font-face — never from a CDN.
// Both ship only weight 400; display strings use 400, falling back to Arial Black.
//
// Rendering is deterministic: every visual is a pure function of (world, t) and
// fixed seeds, so a staged screenshot renders the same frame every time. Static
// layers (pitch, goals, stands, title, end screen) are baked once to offscreen
// canvases; the per-frame work is the live players, ball, crowd jumpers and HUD.
import { BALL, GOAL, PITCH, PLAYER, TEAM, VIEW } from './config.js';
import { clockText, phaseLabel, pitchCentreY } from './world.js';
import { mulberry32 } from './random.js';

const DISPLAY = '"Anton", "Archivo Black", "Arial Black", sans-serif';
const UI = '"Russo One", "Arial Black", Arial, sans-serif';
const GOLD = '#f4d35e';
const CROWD_SEED = 20261207, PITCH_SEED = 20261208;
const CROWD_COLORS = ['#d8cfc0', '#c9b8a3', '#e8e0d0', '#b8a88f', '#f0e6d2', '#a89a86', '#e63946', '#2f7fe0', '#f4d35e', '#8ecae6', '#7fb069', '#e07a5f'];
const SKINS = ['#e8b88a', '#c98d5f', '#8a5a3b', '#f0c8a0'];
const HAIRS = ['#1a1a1a', '#4a2f18', '#6b4a1f', '#d8c090', '#2e2e3a'];
const BOARD_ADS = ['NIGHT LEAGUE', 'MAKE.FUN CUP', 'CRIMSON FC', 'AZURE UTD', 'FLOODLIT FRIDAY'];
const CONFETTI_COLORS = ['#f4d35e', '#e63946', '#2f7fe0', '#ffffff', '#7fb8ff', '#ff7a85', '#ffd94d'];
// Keepers wear a bright yellow kit so they read instantly against both teams.
const GK_KIT = { main: '#ffd60a', dark: '#7a5c00', light: '#ffe45e', trim: '#1a1a1a', number: '#1a1a1a' };

// Small helpers shared by the HUD and overlays.
function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
const pill = (ctx, x, y, w, h, r, fill, stroke, lw = 1) => {
  ctx.fillStyle = fill; roundRect(ctx, x, y, w, h, r); ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; roundRect(ctx, x, y, w, h, r); ctx.stroke(); }
};
/** Angled team slab: solid gradient block with one slanted edge, code centred. */
function slab(ctx, x, y, w, h, team, left, stroke) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, team.light); g.addColorStop(0.5, team.main); g.addColorStop(1, team.dark);
  ctx.fillStyle = g;
  const s = 12;
  ctx.beginPath();
  if (left) { ctx.moveTo(x, y + h); ctx.lineTo(x + s, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); }
  else { ctx.moveTo(x, y); ctx.lineTo(x + w - s, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); }
  ctx.closePath(); ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}
/** Display text with a dark stroke, gradient fill and glow, centred at (x, y). */
function bigText(ctx, text, x, y, font, strokeW, stroke, fill, shadowColor, shadowBlur) {
  ctx.save();
  ctx.shadowColor = shadowColor; ctx.shadowBlur = shadowBlur;
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = strokeW; ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
  ctx.restore();
}
function drawStar(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}

// ---- crowd: fixed at load, same faces in the same seats every frame ----
function buildCrowd() {
  const rng = mulberry32(CROWD_SEED);
  const dots = [];
  const rows = (y0, y1) => {
    for (let y = y0; y < y1; y += 13) for (let x = 8; x < VIEW.width - 8; x += 11) {
      if (rng() < 0.16) continue;
      dots.push({
        x: x + rng() * 6 - 3, y: y + rng() * 5 - 2, r: 2.6 + rng() * 1.8,
        color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
        skin: SKINS[Math.floor(rng() * SKINS.length)],
        wave: rng() * Math.PI * 2, speed: 1.6 + rng() * 2.4,
        dyn: dots.length % 4 === 0,
      });
    }
  };
  rows(10, 108); rows(636, 706);
  return dots;
}
const CROWD = buildCrowd();
const DYNS = CROWD.filter((d) => d.dyn);
function drawFan(g, dot, y) {
  // Head and shoulders: a skin dot over a shirt-coloured body.
  g.fillStyle = dot.color;
  g.beginPath(); g.arc(dot.x, y + dot.r * 0.7, dot.r * 1.05, 0, Math.PI * 2); g.fill();
  g.fillStyle = dot.skin;
  g.beginPath(); g.arc(dot.x, y - dot.r * 0.55, dot.r * 0.62, 0, Math.PI * 2); g.fill();
}
// ---- pitch: stripes, speckle, floodlight pools AND markings, baked once ----
function buildPitchCanvas() {
  const [c, g] = mkCanvas(PITCH.w, PITCH.h);
  const rng = mulberry32(PITCH_SEED);
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    g.fillStyle = i % 2 === 0 ? '#238a39' : '#1a6e2e';
    g.fillRect((PITCH.w / stripes) * i, 0, PITCH.w / stripes + 1, PITCH.h);
  }
  for (let i = 0; i < 1600; i += 1) {
    g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.045)';
    const s = 1 + rng() * 2.2;
    g.fillRect(rng() * PITCH.w, rng() * PITCH.h, s, s);
  }
  for (const [cx, r] of [[PITCH.w * 0.2, 430], [PITCH.w * 0.5, 540], [PITCH.w * 0.8, 430]]) {
    const pool = g.createRadialGradient(cx, PITCH.h / 2, 40, cx, PITCH.h / 2, r);
    pool.addColorStop(0, 'rgba(220, 240, 255, 0.11)');
    pool.addColorStop(1, 'rgba(220, 240, 255, 0)');
    g.fillStyle = pool; g.fillRect(0, 0, PITCH.w, PITCH.h);
  }
  // Markings, in pitch-local coordinates (crisp, and free every frame).
  const w = PITCH.w, h = PITCH.h;
  g.strokeStyle = 'rgba(255,255,255,0.92)'; g.fillStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  g.beginPath(); g.arc(w / 2, h / 2, 62, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(w / 2, h / 2, 4, 0, Math.PI * 2); g.fill();
  g.strokeStyle = GOLD; g.lineWidth = 1.5;
  g.beginPath(); g.arc(w / 2, h / 2, 9, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 2.5;
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : w, dir = side === 0 ? 1 : -1;
    g.strokeRect(Math.min(gx, gx + dir * 168), 78, 168, h - 156);
    g.strokeRect(Math.min(gx, gx + dir * 68), 138, 68, h - 276);
    g.beginPath(); g.arc(gx + dir * 118, h / 2, 6, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.arc(gx + dir * 118, h / 2, 78, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    g.stroke();
  }
  for (const [cx, cy, a0] of [[0, 0, 0], [w, 0, Math.PI / 2], [w, h, Math.PI], [0, h, -Math.PI / 2]]) {
    g.beginPath(); g.arc(cx, cy, 14, a0, a0 + Math.PI / 2); g.stroke();
  }
  return c;
}
const PITCH_TEX = buildPitchCanvas();

// ---- goals: net, frame and posts, baked once (static geometry) ----
function buildGoalsCanvas() {
  const [c, g] = mkCanvas(VIEW.width, VIEW.height);
  const cy = pitchCentreY();
  const mouthTop = cy - GOAL.mouth / 2;
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    const netX = gx + dir * GOAL.depth;
    const x0 = Math.min(gx, netX);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(x0, mouthTop + GOAL.mouth, GOAL.depth, 5);
    const netGrad = g.createLinearGradient(gx, 0, netX, 0);
    netGrad.addColorStop(0, 'rgba(10, 14, 26, 0.55)');
    netGrad.addColorStop(1, 'rgba(8, 12, 24, 0.9)');
    g.fillStyle = netGrad;
    g.fillRect(x0, mouthTop, GOAL.depth, GOAL.mouth);
    g.strokeStyle = 'rgba(255,255,255,0.34)'; g.lineWidth = 1;
    for (let i = 1; i < 8; i += 1) {
      const ny = mouthTop + (GOAL.mouth / 8) * i;
      g.beginPath(); g.moveTo(x0, ny); g.lineTo(x0 + GOAL.depth, ny); g.stroke();
    }
    for (let i = 1; i < 5; i += 1) {
      const nx = x0 + (GOAL.depth / 5) * i;
      g.beginPath(); g.moveTo(nx, mouthTop); g.lineTo(nx, mouthTop + GOAL.mouth); g.stroke();
    }
    g.strokeStyle = '#ffffff'; g.lineWidth = 5;
    g.strokeRect(x0, mouthTop, GOAL.depth, GOAL.mouth);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x0 + 2, mouthTop + 2); g.lineTo(x0 + GOAL.depth - 2, mouthTop + 2); g.stroke();
    for (const py of [mouthTop, mouthTop + GOAL.mouth]) {
      const pg = g.createRadialGradient(gx - 2, py - 2, 1, gx, py, GOAL.postRadius + 3);
      pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#9aa2b0');
      g.fillStyle = pg;
      g.beginPath(); g.arc(gx, py, GOAL.postRadius + 3, 0, Math.PI * 2); g.fill();
    }
  }
  return c;
}
const GOALS = buildGoalsCanvas();

// ---- stands: night sky, crowd, ad boards, floodlight glow, baked once ----
// Baked lazily: the ad-board text needs the bundled fonts, which load after this
// module. The first draw bakes with whatever is ready; refreshOverlays() rebuilds
// once the fonts arrive (main.js calls it on document.fonts.ready).
let STANDS = null;
function buildStandsCanvas() {
  const [c, g] = mkCanvas(VIEW.width, VIEW.height);
  g.fillStyle = '#0b1020'; g.fillRect(0, 0, VIEW.width, VIEW.height);
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.fillRect(0, 52, VIEW.width, 6); g.fillRect(0, 668, VIEW.width, 6);
  for (const dot of CROWD) {
    if (dot.dyn) continue;
    g.globalAlpha = 0.95;
    drawFan(g, dot, dot.y);
  }
  g.globalAlpha = 1;
  for (const [gx, gy] of [[0, 0], [VIEW.width, 0], [0, VIEW.height], [VIEW.width, VIEW.height]]) {
    const grad = g.createRadialGradient(gx, gy, 40, gx, gy, 620);
    grad.addColorStop(0, 'rgba(190, 220, 255, 0.14)');
    grad.addColorStop(1, 'rgba(190, 220, 255, 0)');
    g.fillStyle = grad; g.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  for (const y of [112, 588]) {
    g.fillStyle = '#101828'; g.fillRect(0, y, VIEW.width, 20);
    g.fillStyle = GOLD; g.fillRect(0, y, VIEW.width, 2);
  }
  g.font = `400 12px ${UI}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < BOARD_ADS.length; i += 1) {
    const x = ((i + 0.5) / BOARD_ADS.length) * VIEW.width;
    g.fillStyle = i % 2 === 0 ? GOLD : '#e8f0ff';
    g.fillText(BOARD_ADS[i], x, 123);
    g.fillStyle = i % 2 === 0 ? '#e8f0ff' : GOLD;
    g.fillText(BOARD_ADS[(i + 2) % BOARD_ADS.length], x, 599);
  }
  return c;
}
// Score-bug background (angled slabs, score block, gold underline): no text, so
// it bakes at load and never costs a gradient per frame.
const SCORE_BG = (() => {
  const [c, g] = mkCanvas(268, 60);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 12; g.shadowOffsetY = 3;
  slab(g, 12, 2, 74, 42, TEAM.crimson, true);
  g.fillStyle = 'rgba(8, 12, 24, 0.92)';
  g.fillRect(86, 2, 96, 42);
  slab(g, 182, 2, 74, 42, TEAM.azure, false);
  g.restore();
  g.strokeStyle = GOLD; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(24, 44); g.lineTo(244, 44); g.stroke();
  return c;
})();

// Title overlay (glow, eyebrow, type, rule, subtitle, team slabs, button) and the
// end card are baked lazily like the stands, for the same font reason.
let TITLE_MAIN = null, END_CACHE = { key: '', canvas: null };
/** Rebuild the font-dependent bakes once the bundled fonts are in. */
export function refreshOverlays() {
  STANDS = null; TITLE_MAIN = null; END_CACHE = { key: '', canvas: null };
}

function buildTitleCanvas() {
  const [c, g] = mkCanvas(VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  const glow = g.createRadialGradient(cx, 300, 40, cx, 300, 480);
  glow.addColorStop(0, 'rgba(244, 211, 94, 0.16)');
  glow.addColorStop(1, 'rgba(244, 211, 94, 0)');
  g.fillStyle = glow; g.fillRect(0, 74, VIEW.width, VIEW.height - 74);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  pill(g, cx - 205, 132, 410, 32, 16, 'rgba(8, 12, 24, 0.72)', GOLD, 1.5);
  g.fillStyle = GOLD; g.font = `400 15px ${UI}`;
  try { g.letterSpacing = '4px'; } catch { /* older canvas: ignore */ }
  g.fillText('MAKE.FUN CUP  ·  FLOODLIT FRIDAY', cx, 149);
  try { g.letterSpacing = '0px'; } catch { /* older canvas: ignore */ }
  const tg = g.createLinearGradient(0, 190, 0, 286);
  tg.addColorStop(0, '#fff8dc'); tg.addColorStop(0.55, GOLD); tg.addColorStop(1, '#d9a400');
  bigText(g, 'NIGHT LEAGUE', cx, 238, `400 96px ${DISPLAY}`, 12, 'rgba(8, 8, 16, 0.85)', tg, 'rgba(244, 211, 94, 0.65)', 26);
  const sg = g.createLinearGradient(0, 284, 0, 424);
  sg.addColorStop(0, '#ffffff'); sg.addColorStop(1, '#c8d4e8');
  bigText(g, 'SOCCER', cx, 354, `400 140px ${DISPLAY}`, 14, 'rgba(8, 8, 16, 0.85)', sg, 'rgba(255, 255, 255, 0.45)', 30);
  g.fillStyle = GOLD;
  g.fillRect(cx - 260, 430, 220, 2); g.fillRect(cx + 40, 430, 220, 2);
  drawStar(g, cx, 431, 11, GOLD);
  g.fillStyle = GOLD; g.font = `400 16px ${UI}`;
  try { g.letterSpacing = '2px'; } catch { /* older canvas: ignore */ }
  g.fillText('CRIMSON vs AZURE  ·  TWO MINUTES  ·  WINNER TAKES THE NIGHT', cx, 462);
  try { g.letterSpacing = '0px'; } catch { /* older canvas: ignore */ }
  g.fillStyle = '#dfe6f2'; g.font = `400 13px ${UI}`;
  g.fillText('WASD / ARROWS move   ·   SPACE shoot / tackle   ·   X pass   ·   SHIFT sprint', cx, 490);
  // Versus lockup: full-name angled team slabs flanking the KICK OFF button.
  for (const [side, teamId] of [[0, 'crimson'], [1, 'azure']]) {
    const bx = side === 0 ? cx - 290 : cx + 160;
    slab(g, bx, 516, 130, 56, TEAM[teamId], side === 0, 'rgba(255,255,255,0.5)');
    g.fillStyle = '#ffffff'; g.font = `400 20px ${DISPLAY}`;
    g.fillText(TEAM[teamId].name, bx + 65, 545);
  }
  goldButton(g, TITLE_BUTTON, false);
  return c;
}
const TITLE_BUTTON = { id: 'start', label: 'KICK OFF', x: VIEW.width / 2 - 150, y: 516, w: 300, h: 56 };

// Cached gradients whose geometry never changes (created on first use).
let VIGNETTE = null, SHAFTS = null;
const FLASH = {};
function vignette(ctx) {
  if (!VIGNETTE) {
    VIGNETTE = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 320, VIEW.width / 2, VIEW.height / 2, 900);
    VIGNETTE.addColorStop(0, 'rgba(0,0,0,0)');
    VIGNETTE.addColorStop(1, 'rgba(0,0,0,0.38)');
  }
  return VIGNETTE;
}
function shafts(ctx) {
  if (!SHAFTS) {
    SHAFTS = [];
    for (const [sx, tx] of [[110, 520], [1170, 760]]) {
      const g = ctx.createLinearGradient(sx, 100, tx, 590);
      g.addColorStop(0, 'rgba(200, 225, 255, 1)');
      g.addColorStop(1, 'rgba(200, 225, 255, 0)');
      SHAFTS.push({ g, sx, tx });
    }
  }
  return SHAFTS;
}
function flash(ctx, team) {
  if (!FLASH[team.id]) {
    const f = ctx.createRadialGradient(VIEW.width / 2, 340, 40, VIEW.width / 2, 340, 560);
    f.addColorStop(0, team.light + '55');
    f.addColorStop(1, 'rgba(0,0,0,0)');
    FLASH[team.id] = f;
  }
  return FLASH[team.id];
}

function drawStands(ctx, world, t, excitementOverride) {
  if (!STANDS) STANDS = buildStandsCanvas();
  ctx.drawImage(STANDS, 0, 0);
  // The live fans: still until the crowd is excited, then they jump. The title
  // screen passes a high override so the stands are alive behind it.
  const excitement = excitementOverride !== undefined ? excitementOverride : (world ? world.crowd : 0.25);
  ctx.globalAlpha = 0.95;
  for (const dot of DYNS) {
    const jump = excitement > 0.55 ? Math.abs(Math.sin(t * dot.speed + dot.wave)) * 8 * excitement : 0;
    drawFan(ctx, dot, dot.y - jump);
  }
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, p, isControlled, t) {
  const R = PLAYER.radius;
  const speed = Math.hypot(p.vx, p.vy);
  const running = Math.min(1, speed / 160);
  // Facing as a unit vector. The body is NEVER rotated: the head stays above
  // the jersey and the feet below it in screen space, so a player running
  // down the screen can no longer render upside down. Facing reads from the
  // ground wedge, the lean and the legs swinging along the facing axis.
  const fx = Math.cos(p.face), fy = Math.sin(p.face);
  const team = p.role === 'GK' ? GK_KIT : TEAM[p.team];
  const skin = SKINS[p.num % SKINS.length], hair = HAIRS[p.num % HAIRS.length];
  const bob = p.role === 'GK' ? 0 : Math.abs(Math.sin(t * 6 + p.num * 2)) * (speed > 30 ? 1.5 : 0.4);
  const cy = p.y - bob;
  // Ground wedge pointing along the facing direction.
  ctx.fillStyle = isControlled ? 'rgba(244, 211, 94, 0.32)' : 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.moveTo(p.x + fx * (R + 13), p.y + fy * (R + 13));
  ctx.lineTo(p.x - fy * 6.5 + fx * (R - 2), p.y + fx * 6.5 + fy * (R - 2));
  ctx.lineTo(p.x + fy * 6.5 + fx * (R - 2), p.y - fx * 6.5 + fy * (R - 2));
  ctx.closePath(); ctx.fill();
  // Ground shadow, stretched a little along the run.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + R * 0.95, R * 1.05, R * 0.36, 0, 0, Math.PI * 2); ctx.fill();
  if (isControlled) {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, cy - 4, R + 8, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(244, 211, 94, 0.35)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(p.x, cy - 4, R + 11, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(p.x, cy - R - 22); ctx.lineTo(p.x - 7, cy - R - 32); ctx.lineTo(p.x + 7, cy - R - 32);
    ctx.closePath(); ctx.fill();
  }
  // Running legs: two white socks below the shorts, swinging in opposite
  // phase along the facing axis, dark boots at the feet.
  const phase = t * 11 + p.num * 1.9;
  const sw1 = Math.sin(phase) * 5 * running, sw2 = Math.sin(phase + Math.PI) * 5 * running;
  ctx.lineCap = 'round';
  for (const [side, sw] of [[-1, sw1], [1, sw2]]) {
    const hipX = p.x + side * 5, hipY = cy + 5;
    const footX = hipX + fx * sw, footY = cy + 14 + fy * sw * 0.55;
    ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.fillStyle = '#14141a';
    ctx.beginPath(); ctx.ellipse(footX, footY, 3.6, 3, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Shorts, arms, jersey (leaning a touch toward the facing direction), number.
  ctx.fillStyle = p.role === 'GK' ? '#20242e' : team.dark;
  roundRect(ctx, p.x - 8, cy + 1, 16, 9, 3); ctx.fill();
  ctx.fillStyle = skin;
  const armSw = Math.sin(phase) * 2.5 * running;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(p.x + s * 11, cy - 3 + (s < 0 ? armSw : -armSw) * 0.5, 3.2, 5.2, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const lean = fx * 1.5;
  ctx.fillStyle = team.main;
  roundRect(ctx, p.x - 9 + lean, cy - 12, 18, 15, 6); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  roundRect(ctx, p.x - 9 + lean, cy - 1, 18, 4, 2); ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 2;
  roundRect(ctx, p.x - 9 + lean, cy - 12, 18, 15, 6); ctx.stroke();
  ctx.fillStyle = team.number || '#ffffff';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x + lean, cy - 4);
  // Head, ALWAYS above the jersey: skin with a hair cap on top. It shifts a
  // couple of pixels toward the facing direction but never below the jersey.
  const hx = p.x + lean + fx * 1.5, hy = cy - 18;
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.arc(hx, hy - 1.5, 5.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(hx, hy, 5.2, 0, Math.PI * 2); ctx.fill();
  if (isControlled && p.stamina < 0.99) {
    const w = 40;
    pill(ctx, p.x - w / 2, p.y + R + 10, w, 6, 3, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = p.stamina > 0.3 ? '#7ee081' : GOLD;
    roundRect(ctx, p.x - w / 2, p.y + R + 10, w * p.stamina, 6, 3); ctx.fill();
  }
}

function pentagon(ctx, cx, cy, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const a = rot + (i * 2 * Math.PI) / 5 - Math.PI / 2;
    const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawBall(ctx, ball, t) {
  const groundY = ball.y, ballY = ball.y - ball.z;
  const scale = 1 + ball.z / 260;
  const speed = Math.hypot(ball.vx, ball.vy);
  const r = BALL.radius * scale;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(ball.x, groundY + BALL.radius * 0.8, BALL.radius * (1.1 - Math.min(0.5, ball.z / 300)), BALL.radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shaded white ball with a crisp dark outline.
  const g = ctx.createRadialGradient(ball.x - r * 0.35, ballY - r * 0.4, r * 0.1, ball.x, ballY, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c9ced8');
  ctx.fillStyle = g; ctx.strokeStyle = '#20242e'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(ball.x, ballY, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // The pattern: one black pentagon in the middle, five small patches orbiting
  // near the rim, all spinning with the roll, clipped to the ball disc so the
  // rim patches wrap around the edge. A centred pentagon can never read as two
  // eyes — the old three-blob pattern could, and did (panda face).
  const roll = t * speed * 0.02;
  ctx.save();
  ctx.beginPath(); ctx.arc(ball.x, ballY, r - 0.75, 0, Math.PI * 2); ctx.clip();
  ctx.translate(ball.x, ballY); ctx.rotate(roll);
  ctx.fillStyle = '#20242e';
  pentagon(ctx, 0, 0, r * 0.46, 0); ctx.fill();
  for (let k = 0; k < 5; k += 1) {
    const a = (k * 2 * Math.PI) / 5 + Math.PI / 5;
    pentagon(ctx, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, r * 0.24, a);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(ball.x - r * 0.38, ballY - r * 0.45, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2); ctx.fill();
}

function drawScoreboard(ctx, world, t) {
  // Broadcast score bug, top-left (EA FC style): angled team slabs, a dark
  // score block between them, and a clock pill underneath with a live dot.
  const x = 16, y = 10, sx = x + 74, scoreW = 96, h = 42;
  ctx.drawImage(SCORE_BG, x - 12, y - 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = `400 21px ${DISPLAY}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(TEAM.crimson.short, x + 37, y + h / 2 + 1);
  ctx.fillText(TEAM.azure.short, x + 207, y + h / 2 + 1);
  ctx.font = `400 28px ${DISPLAY}`;
  ctx.fillText(`${world.score.crimson} - ${world.score.azure}`, sx + scoreW / 2, y + h / 2 + 1);
  // Clock pill under the score block: live dot, clock and phase.
  const live = world.phase === 'play' || world.phase === 'goal';
  const pulse = live ? 0.55 + 0.45 * Math.sin(t * 5) : 0.5;
  const pillW = 150, pillX = sx + (scoreW - pillW) / 2, pillY = y + h + 6;
  pill(ctx, pillX, pillY, pillW, 22, 11, 'rgba(8, 12, 24, 0.85)', 'rgba(255,255,255,0.18)');
  ctx.fillStyle = live ? `rgba(255, 82, 82, ${pulse})` : `rgba(244, 211, 94, ${pulse})`;
  ctx.beginPath(); ctx.arc(pillX + 16, pillY + 11, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8f0ff'; ctx.font = `400 13px ${UI}`;
  ctx.fillText(`${clockText(world)}  ·  ${phaseLabel(world)}`, pillX + pillW / 2 + 8, pillY + 12);
}

// Confetti pieces, precomputed once: per frame only the fall, sway and spin move.
const CONFETTI = [];
for (let i = 0; i < 220; i += 1) {
  const seed = i * 2654435761;
  CONFETTI.push({
    base: seed % 300, cx0: (seed >> 3) % 1280, size: 5 + (seed % 5),
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], i,
  });
}
function drawConfetti(ctx, t, count) {
  const n = count || 130;
  for (let i = 0; i < n; i += 1) {
    const p = CONFETTI[i];
    const fall = ((t * 90 + p.base) % 760) - 20;
    const cx = ((p.cx0 + Math.sin(t * 2 + p.i) * 18) % 1280 + 1280) % 1280;
    ctx.save();
    ctx.translate(cx, fall);
    ctx.rotate(t * 3 + p.i * 0.7);
    ctx.fillStyle = p.color; ctx.globalAlpha = 0.95;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// Floodlight shafts: translucent beams falling from the top corners onto the
// pitch, breathing gently with t. Strength 1 in play, stronger on the title.
function drawLightShafts(ctx, t, strength) {
  const a = 0.11 * strength * (0.85 + 0.15 * Math.sin(t * 1.1));
  ctx.globalAlpha = a;
  for (const { g, sx, tx } of shafts(ctx)) {
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx - 80, 104); ctx.lineTo(sx + 80, 104);
    ctx.lineTo(tx + 170, 592); ctx.lineTo(tx - 170, 592);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function goldButton(ctx, button, hover) {
  const g = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.h);
  g.addColorStop(0, hover ? '#ffe98a' : '#ffe27a');
  g.addColorStop(1, hover ? '#f7c400' : '#f0b400');
  ctx.save();
  ctx.shadowColor = 'rgba(244, 211, 94, 0.75)'; ctx.shadowBlur = 18;
  ctx.fillStyle = g;
  roundRect(ctx, button.x, button.y, button.w, button.h, 12); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#8a6d00'; ctx.lineWidth = 2;
  roundRect(ctx, button.x, button.y, button.w, button.h, 12); ctx.stroke();
  ctx.fillStyle = '#1a1400'; ctx.font = `400 24px ${DISPLAY}`;
  try { ctx.letterSpacing = '2px'; } catch { /* older canvas: ignore */ }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
  try { ctx.letterSpacing = '0px'; } catch { /* older canvas: ignore */ }
}

function drawTitle(ctx, world, t, buttons) {
  // Dim the scene below the scoreboard so the title owns the frame; the pitch
  // and players stay faintly visible through the dark.
  ctx.fillStyle = 'rgba(5, 8, 18, 0.60)';
  ctx.fillRect(0, 74, VIEW.width, VIEW.height - 74);
  drawLightShafts(ctx, t, 2.0);
  if (!TITLE_MAIN) TITLE_MAIN = buildTitleCanvas();
  ctx.drawImage(TITLE_MAIN, 0, 0);
  buttons.push(TITLE_BUTTON);
}

function drawGoalBanner(ctx, world, t) {
  const team = TEAM[world.goalTeam || 'crimson'];
  // Rotating light rays behind the banner, in the scoring team's colour.
  ctx.save();
  ctx.translate(VIEW.width / 2, 340);
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6 + t * 0.22;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : team.light + '22';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 760, a, a + Math.PI / 12);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Flash of the scoring team's colour behind the banner.
  ctx.fillStyle = flash(ctx, team);
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawConfetti(ctx, t, 220);
  ctx.fillStyle = 'rgba(8, 12, 24, 0.62)';
  ctx.fillRect(0, 248, VIEW.width, 190);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 248, VIEW.width, 2); ctx.fillRect(0, 436, VIEW.width, 2);
  // Gold rings framing the type.
  ctx.strokeStyle = 'rgba(244, 211, 94, 0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(VIEW.width / 2, 340, 190, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(244, 211, 94, 0.16)';
  ctx.beginPath(); ctx.arc(VIEW.width / 2, 340, 260, 0, Math.PI * 2); ctx.stroke();
  // GOAL! much bigger now, in a white-to-team-colour gradient, stroked and glowing.
  const gg = ctx.createLinearGradient(0, 247, 0, 397);
  gg.addColorStop(0, '#ffffff'); gg.addColorStop(1, team.light);
  bigText(ctx, 'GOAL!', VIEW.width / 2, 322, `400 150px ${DISPLAY}`, 12, 'rgba(10, 10, 20, 0.6)', gg, team.light, 40);
  // Scoreline in a solid pill of the scoring team's colour.
  const scoreText = `${team.name}  ${world.score.crimson} - ${world.score.azure}`;
  ctx.font = `400 26px ${DISPLAY}`;
  const sw = ctx.measureText(scoreText).width + 56;
  pill(ctx, VIEW.width / 2 - sw / 2, 380, sw, 44, 22, team.main, 'rgba(255,255,255,0.35)', 1.5);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(scoreText, VIEW.width / 2, 403);
}

function buildEndCanvas(world) {
  const [c, g] = mkCanvas(VIEW.width, VIEW.height);
  g.fillStyle = 'rgba(8, 12, 24, 0.62)';
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 700, h = 400, x = (VIEW.width - w) / 2, y = 140;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 30; g.shadowOffsetY = 8;
  const bg = g.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, '#18223e'); bg.addColorStop(1, '#0b1120');
  g.fillStyle = bg;
  roundRect(g, x, y, w, h, 20); g.fill();
  g.restore();
  g.strokeStyle = GOLD; g.lineWidth = 3;
  roundRect(g, x, y, w, h, 20); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
  roundRect(g, x + 7, y + 7, w - 14, h - 14, 15); g.stroke();
  // Winner's colour strip across the top of the card (gold on a draw).
  const winner = world.score.crimson === world.score.azure ? null
    : (world.score.crimson > world.score.azure ? TEAM.crimson : TEAM.azure);
  g.save();
  g.beginPath(); roundRect(g, x, y, w, h, 20); g.clip();
  g.fillStyle = winner ? winner.main : GOLD;
  g.fillRect(x, y, w, 6);
  g.restore();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save();
  g.shadowColor = 'rgba(244, 211, 94, 0.8)'; g.shadowBlur = 18;
  drawStar(g, VIEW.width / 2, y + 44, 24, GOLD);
  g.restore();
  g.fillStyle = GOLD; g.font = `400 20px ${UI}`;
  try { g.letterSpacing = '12px'; } catch { /* older canvas: ignore */ }
  g.fillText('FULL TIME', VIEW.width / 2, y + 96);
  try { g.letterSpacing = '0px'; } catch { /* older canvas: ignore */ }
  g.font = `400 100px ${DISPLAY}`;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillText(`${world.score.crimson} - ${world.score.azure}`, VIEW.width / 2, y + 172);
  g.fillStyle = '#ffffff';
  g.fillText(`${world.score.crimson} - ${world.score.azure}`, VIEW.width / 2, y + 170);
  g.font = `400 24px ${UI}`; g.fillStyle = '#e8f0ff';
  g.fillText(world.message, VIEW.width / 2, y + 240);
  g.strokeStyle = 'rgba(244, 211, 94, 0.4)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(VIEW.width / 2 - 90, y + 272); g.lineTo(VIEW.width / 2 + 90, y + 272); g.stroke();
  g.fillStyle = '#9fb0c8'; g.font = `400 15px ${UI}`;
  g.fillText(`SHOTS   CRIMSON ${world.shots.crimson}  ·  AZURE ${world.shots.azure}`, VIEW.width / 2, y + 296);
  goldButton(g, END_BUTTON, false);
  return c;
}
const END_BUTTON = { id: 'restart', label: 'PLAY AGAIN', x: VIEW.width / 2 - 150, y: 140 + 320, w: 300, h: 54 };

function drawEndScreen(ctx, world, buttons) {
  const key = `${world.score.crimson}-${world.score.azure}-${world.shots.crimson}-${world.shots.azure}-${world.message}`;
  if (END_CACHE.key !== key) END_CACHE = { key, canvas: buildEndCanvas(world) };
  ctx.drawImage(END_CACHE.canvas, 0, 0);
  buttons.push(END_BUTTON);
}

/**
 * Draw the world at time `t` (seconds, for crowd and confetti motion). Returns the
 * clickable buttons in logical coordinates, so the main loop can answer clicks.
 */
export function draw(ctx, world, t) {
  const buttons = [];
  // The crowd is loud behind the title screen; in play it follows the match.
  drawStands(ctx, world, t, world.phase === 'title' ? 0.9 : undefined);
  ctx.drawImage(PITCH_TEX, PITCH.x, PITCH.y);
  drawLightShafts(ctx, t, 1);
  ctx.drawImage(GOALS, 0, 0);
  for (const p of world.players) drawPlayer(ctx, p, p === world.controlled && world.phase === 'play', t);
  drawBall(ctx, world.ball, t);
  drawScoreboard(ctx, world, t);
  if (world.phase === 'title') drawTitle(ctx, world, t, buttons);
  if (world.phase === 'goal') drawGoalBanner(ctx, world, t);
  if (world.phase === 'end') drawEndScreen(ctx, world, buttons);
  // Vignette to hold the night look together.
  ctx.fillStyle = vignette(ctx);
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  return buttons;
}
