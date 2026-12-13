// Every tuning number, colour and level layout in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The maze's cell size in logical pixels. The camera shows FIELD / CELL cells. */
export const CELL = 64;

/**
 * One entry per level: the maze's size in cells, how many locked doors it holds (each opens
 * with one key and is a shortcut, never the only way), and how many sparks hide in it.
 * Mazes grow and braid harder level by level; the run's timer keeps counting across them.
 */
export const LEVELS = [
  { width: 15, height: 11, doors: 0, sparks: 4 },
  { width: 21, height: 15, doors: 1, sparks: 6 },
  { width: 27, height: 19, doors: 2, sparks: 8 },
  { width: 33, height: 23, doors: 3, sparks: 10 },
];

/** The wayfinder's speed in cells per second: one cell every ~140 ms, so turns answer at once. */
export const PLAYER = { speed: 7.2 };

/** The lantern: how far it reveals, and the spare flares that briefly reveal far more. */
export const LANTERN = { radius: 3.7, flareRadius: 6.4, flareSeconds: 3.0, flares: 3 };

/** Chance a dead end gets one extra opening punched through, making loops worth exploring. */
export const BRAID_CHANCE = 0.18;

/** A locked door only earns its place if opening it cuts at least this share of the longest route. */
export const DOOR_GAP = 0.35;

/** Keys and sparks must sit this deep (share of the maze's longest route) from the start. */
export const TREASURE_DEPTH = 0.45;

/** Score: sparks banked, levels cleared, and a bonus for finishing under par. */
export const SCORE = { spark: 100, levelClear: 250, parSeconds: 300, perSecondOver: 0, timeBonus: 10 };

/** How long the level banner ("LEVEL 2 · 21×15") holds on screen. */
export const BANNER_SECONDS = 2.0;

export const PALETTE = {
  backdrop: '#070a12',
  floorDark: '#141a28',
  floorSeen: '#1d2536',
  floorVisited: '#28324a',
  wall: '#7c93c4',
  wallDim: '#3a4763',
  doorLocked: '#d9a441',
  doorOpen: '#5d6f96',
  exit: '#ffb347',
  spark: '#7df3ff',
  key: '#ffd75e',
  player: '#f4f7ff',
  hudPanel: 'rgba(9, 13, 22, 0.84)',
  hudText: '#eef1f5',
  hudMuted: '#93a0b8',
  minimapSeen: '#33405e',
  minimapVisited: '#5f7396',
  panel: 'rgba(13, 18, 30, 0.93)',
  panelEdge: '#31405e',
  accent: '#ffb347',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run's score is kept between visits (this browser only). */
export const BEST_KEY = 'lanternpath.best';
