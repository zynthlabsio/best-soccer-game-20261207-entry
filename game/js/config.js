// EMBER DERBY — config: pitch, squads, cup ladder, tuning.
// A 5-a-side arcade soccer game: Harbourlight climbs the Ember Cup at
// Pier 9 Harbour Bowl — QF vs Cinder Athletic, SF vs Voss United,
// Final vs Pale Gate FC. Difficulty climbs every round.
// v2: the ball is BALL_R 10 (Ø 20 px on the 1280x800 match shot) with a
// dark outline, so it stays readable at thumbnail scale.
export const CANVAS_W = 880;
export const CANVAS_H = 560;

// Pitch rectangle inside the canvas (goals sit on the left/right edges).
export const PITCH = { x: 46, y: 42, w: 788, h: 476 };
export const GOAL_MOUTH = 118; // height of the goal mouth, centred on midline
export const GOAL_DEPTH = 26; // how far the net sticks out past the line
export const PLAYER_R = 11;
export const BALL_R = 10; // v2: big, readable ball (Ø 20 px on the 1280x800 shot)
export const DRIBBLE_GAP = 22; // ball offset ahead of its carrier
export const HALF_SECONDS = 75; // one half = 75 real seconds, shown as 45'
export const MIN_PER_SEC = 0.6; // displayed minutes per real second

export const HOME_COLOR = '#19c2b8';
export const HOME_DARK = '#0e7d76';
export const INK = '#0d1b1e';
export const PANEL = '#12262b';
export const LINE = '#2a4a50';
export const EMBER = '#ff9a3c';
export const GOLD = '#ffd166';
export const CREAM = '#f4efe4';

// Squad shape: [x fraction from own goal line, y fraction down the pitch].
// Away teams mirror the LW/CM vertically so the shape reads differently.
const SHAPE_HOME = {
  GK: [0.045, 0.5],
  DF: [0.24, 0.5],
  CM: [0.42, 0.38],
  LW: [0.44, 0.68],
  ST: [0.62, 0.5],
};
const SHAPE_AWAY = {
  GK: [0.045, 0.5],
  DF: [0.24, 0.5],
  CM: [0.42, 0.62],
  LW: [0.44, 0.32],
  ST: [0.62, 0.5],
};

function squad(color, dark, names, shape) {
  return Object.keys(names).map((role) => ({
    role,
    name: names[role],
    spot: shape[role],
    color,
    dark,
  }));
}

export const HOME_SQUAD = squad(HOME_COLOR, HOME_DARK, {
  GK: 'QUIST',
  DF: 'SANDVIK',
  CM: 'IBE',
  LW: 'MARLOWE',
  ST: 'OKAFOR',
}, SHAPE_HOME);

export const ROUNDS = [
  {
    name: 'QUARTER-FINAL',
    short: 'QF',
    opp: {
      name: 'CINDER ATHLETIC',
      short: 'CINDER',
      color: '#ff7a45',
      dark: '#b34d1e',
      squad: squad('#ff7a45', '#b34d1e', {
        GK: 'PETROV',
        DF: 'DUARTE',
        CM: 'KOVAC',
        LW: 'SORIN',
        ST: 'BRANN',
      }, SHAPE_AWAY),
    },
    diff: { speed: 0.9, press: 0.55, finish: 0.42, gk: 0.55 },
  },
  {
    name: 'SEMI-FINAL',
    short: 'SF',
    opp: {
      name: 'VOSS UNITED',
      short: 'VOSS',
      color: '#b388ff',
      dark: '#6d4fc2',
      squad: squad('#b388ff', '#6d4fc2', {
        GK: 'LINDQVIST',
        DF: 'OSEI',
        CM: 'REYES',
        LW: 'TALO',
        ST: 'HALVORSEN',
      }, SHAPE_AWAY),
    },
    diff: { speed: 1.0, press: 0.75, finish: 0.55, gk: 0.68 },
  },
  {
    name: 'THE FINAL',
    short: 'F',
    opp: {
      name: 'PALE GATE FC',
      short: 'PALE GATE',
      color: '#ffd166',
      dark: '#b8903a',
      squad: squad('#ffd166', '#b8903a', {
        GK: 'MARSH',
        DF: 'VEIL',
        CM: 'VANE',
        LW: 'OSSA',
        ST: 'AURELIO',
      }, SHAPE_AWAY),
    },
    diff: { speed: 1.09, press: 0.92, finish: 0.68, gk: 0.8 },
  },
];

// Tuning for shots, tackles and keeper play.
export const TUNE = {
  playerSpeed: 168, // px/s base walk
  sprintMul: 1.35,
  aiSpeed: 158,
  shotSpeed: 700, // plus up to 300 with a full charge
  shotSpread: 96, // px of vertical wobble, shrinking with charge
  chargeTime: 0.7, // seconds holding Space for a full charge
  passSpeed: 520,
  tackleRange: 20,
  tackleCooldown: 0.9,
  tackleHuman: 0.42,
  tackleStun: 0.4, // carrier stun on a successful tackle
  tackleFailStun: 0.22, // tackler stun on a miss
  keeperReach: 34, // px the keeper covers along the goal line
  keeperParry: 0.45, // ball speed kept after a parry
  ballFriction: 0.62, // free-ball speed multiplier per second
  aiThinkMin: 0.22,
  aiThinkMax: 0.37,
  shootRange: 250, // px from goal where the AI considers shooting
  passPressure: 44, // px marker distance that triggers an AI pass
  celebrateSeconds: 2.6,
};

// Match-goal checklist shown in the left panel.
export const MATCH_GOALS = [
  { id: 'opener', label: 'Score the opener' },
  { id: 'lead', label: 'Lead at the break' },
  { id: 'win', label: 'Win the tie' },
];
