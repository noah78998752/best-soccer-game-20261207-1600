// Night League Soccer: every tunable number for the match lives here, so the world,
// the AI and the renderer all agree on the same pitch, teams and clock.
export const VIEW = { width: 1280, height: 720 };

// The pitch sits between the two stands. Goals open on the left and right edges.
export const PITCH = { x: 64, y: 138, w: 1152, h: 444 };
export const GOAL = { mouth: 156, depth: 34, postRadius: 5, crossbarHeight: 30 };
export const MATCH_SECONDS = 120;
export const STEP = 1 / 60;

export const TEAM = {
  crimson: {
    id: 'crimson',
    name: 'CRIMSON',
    short: 'CRI',
    main: '#e63946',
    dark: '#8f1d27',
    light: '#ff7a85',
    trim: '#ffffff',
    attacksRight: true,
  },
  azure: {
    id: 'azure',
    name: 'AZURE',
    short: 'AZU',
    main: '#2f7fe0',
    dark: '#174a8f',
    light: '#7fb8ff',
    trim: '#ffffff',
    attacksRight: false,
  },
};

export const BALL = { radius: 9, friction: 0.4, maxSpeed: 980, collectSpeed: 300 };
export const PLAYER = { radius: 15, accel: 1500, maxSpeed: 235, sprintMult: 1.35, dribbleMult: 1.0, chaseMult: 0.88 };
export const SHOOT = { power: 760, rise: 170, range: 320, cooldown: 0.45 };
export const PASS = { power: 520, cooldown: 0.4 };
export const TACKLE = { range: 34, cooldown: 1.6, loosePower: 320, success: 0.45 };

// Home spots, as fractions of the pitch from the team's own goal line (0) to the
// opponent's (1), and across the pitch (0 top, 1 bottom). Five-a-side: keeper,
// two defenders, a midfielder and a striker.
export const FORMATION = [
  { role: 'GK', along: 0.04, across: 0.5, speed: 0.82 },
  { role: 'DF', along: 0.24, across: 0.24, speed: 0.95 },
  { role: 'DF', along: 0.24, across: 0.76, speed: 0.95 },
  { role: 'MF', along: 0.48, across: 0.5, speed: 1.0 },
  { role: 'FW', along: 0.68, across: 0.5, speed: 1.05 },
];

export const SHOT_NAMES = ['start', 'play', 'goal', 'end'];
