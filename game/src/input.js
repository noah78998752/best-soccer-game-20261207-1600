// Keyboard and mouse input. The game reads this once per step: movement as a
// unit-ish direction, and the action keys as edge-triggered presses (held keys
// do not repeat a shot). Mouse clicks are reported as canvas points for buttons.
const keys = new Set();
let shootPressed = false, passPressed = false, tacklePressed = false;
let sprintHeld = false, startPressed = false, restartPressed = false;
let clickPoint = null;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const PREVENT = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const SHIFT = ['ShiftLeft', 'ShiftRight'];

export function installInput(canvas, onFirstGesture) {
  window.addEventListener('keydown', (event) => {
    if (PREVENT.includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') { shootPressed = true; tacklePressed = true; }
    else if (event.code === 'KeyX') passPressed = true;
    else if (SHIFT.includes(event.code)) sprintHeld = true;
    else if (event.code === 'Enter') startPressed = true;
    else if (event.code === 'KeyR') restartPressed = true;
    onFirstGesture();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (SHIFT.includes(event.code)) sprintHeld = false;
  });
  window.addEventListener('blur', () => { keys.clear(); sprintHeld = false; });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clickPoint = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    onFirstGesture();
  });
}

/** The movement direction from held keys, normalised. */
export function moveDirection() {
  let x = 0, y = 0;
  for (const code of keys) {
    const d = MOVE_KEYS[code];
    if (d) { x += d[0]; y += d[1]; }
  }
  if (x === 0 && y === 0) return { x: 0, y: 0 };
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

/** Take and clear the action presses queued since the last step. */
export function takeActions() {
  const actions = { shoot: shootPressed, pass: passPressed, tackle: tacklePressed, sprint: sprintHeld, start: startPressed, restart: restartPressed };
  shootPressed = false; passPressed = false; tacklePressed = false;
  startPressed = false; restartPressed = false;
  return actions;
}

/** Take and clear the last click point, if any. */
export function takeClick() {
  const point = clickPoint;
  clickPoint = null;
  return point;
}
