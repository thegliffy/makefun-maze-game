// The run itself: the wayfinder moving cell to cell, the timer and the move counter, keys and
// locked doors, flares, sparks, and the climb through the levels. No drawing and no browser in
// here. step() advances one fixed step and returns what happened as bit flags so the caller can
// react (sound, banners, screens) without the world knowing about any of them.
//
// Movement is grid-smooth: the wayfinder slides from one cell centre to the next in ~140 ms and
// takes any open, most-recently-pressed direction the instant it arrives, so turns answer at
// once and a dead end can be bailed out of with a flick of the key.

import { BANNER_SECONDS, LANTERN, LEVELS, PLAYER, SCORE } from './config.js';
import { cellIndex, edgeBlocked, generateMaze, SIDE_DX, SIDE_DY } from './mazeGenerator.js';
import { createRandom } from './random.js';
import { createFog } from './fogOfWar.js';
import { ACTION_FLARE } from './input.js';

export { ACTION_FLARE };

export const EVENT_SPARK = 1;
export const EVENT_KEY = 2;
export const EVENT_UNLOCK = 4;
export const EVENT_CLEAR = 8;
export const EVENT_WIN = 16;

export function createGame(seed, generatorOptions) {
  const random = createRandom(seed);
  const options = { braidChance: generatorOptions?.braidChance ?? 0.18, doorGap: generatorOptions?.doorGap ?? 0.35, distancesFrom: generatorOptions.distancesFrom };

  const state = {
    level: 1,
    maze: null,
    fog: null,
    player: { x: 0, y: 0, fromX: 0, fromY: 0, toX: 0, toY: 0, progress: 0, moving: false, facing: 1 },
    elapsed: 0,
    moves: 0,
    keysHeld: 0,
    sparksGot: 0,
    sparksTotal: 0,
    flares: LANTERN.flares,
    flareTime: 0,
    levelsCleared: 0,
    won: false,
    score: 0,
    bannerTime: 0,
  };

  /** Begin (or restart) the whole run at level 1 with a fresh maze from the seed. */
  function startRun() {
    state.level = 1;
    state.elapsed = 0;
    state.moves = 0;
    state.keysHeld = 0;
    state.sparksGot = 0;
    state.sparksTotal = 0;
    state.flares = LANTERN.flares;
    state.flareTime = 0;
    state.levelsCleared = 0;
    state.won = false;
    state.score = 0;
    for (const layout of LEVELS) state.sparksTotal += layout.sparks;
    loadLevel();
  }

  function loadLevel() {
    state.maze = generateMaze(LEVELS[state.level - 1], random, options);
    state.fog = createFog(state.maze);
    const p = state.player;
    p.x = state.maze.start.x;
    p.y = state.maze.start.y;
    p.moving = false;
    p.progress = 0;
    p.facing = 1;
    reveal();
  }

  /**
   * After a level's beacon was reached: load the next level, or finish the run.
   * Returns EVENT_WIN when the last level was the one cleared, 0 otherwise.
   */
  function advanceLevel() {
    state.levelsCleared += 1;
    if (state.level >= LEVELS.length) {
      state.won = true;
      state.score = finalScore();
      return EVENT_WIN;
    }
    state.level += 1;
    loadLevel();
    state.bannerTime = BANNER_SECONDS;
    return 0;
  }

  function finalScore() {
    const timeBonus = Math.max(0, Math.round((SCORE.parSeconds - state.elapsed) * SCORE.timeBonus));
    return state.sparksGot * SCORE.spark + state.levelsCleared * SCORE.levelClear + timeBonus;
  }

  /** The wayfinder's position in cell units (a cell's centre is x + 0.5), mid-slide included. */
  function position() {
    const p = state.player;
    if (!p.moving) return { px: p.x + 0.5, py: p.y + 0.5 };
    const fromX = p.fromX + 0.5;
    const fromY = p.fromY + 0.5;
    const toX = p.toX + 0.5;
    const toY = p.toY + 0.5;
    return { px: fromX + (toX - fromX) * p.progress, py: fromY + (toY - fromY) * p.progress };
  }

  function reveal() {
    const { px, py } = position();
    const radius = state.flareTime > 0 ? LANTERN.flareRadius : LANTERN.radius;
    state.fog.update(px, py, radius);
  }

  /**
   * Start sliding out of the cell the wayfinder stands on, in the newest held direction whose
   * edge is open. A locked door with a key in hand opens as you walk into it (that is the key's
   * whole job), spending one key and marking the door open for good.
   */
  function tryDepart(heldSides) {
    const p = state.player;
    for (const side of heldSides) {
      const maze = state.maze;
      const door = maze.doorIndex.get(cellIndex(maze, p.x, p.y) * 4 + side);
      if (door !== undefined && door.locked) {
        if (state.keysHeld === 0) continue;
        door.locked = false;
        state.keysHeld -= 1;
        depart(side);
        return EVENT_UNLOCK;
      }
      if (!edgeBlocked(maze, p.x, p.y, side)) {
        depart(side);
        return 0;
      }
    }
    return 0;
  }

  function depart(side) {
    const p = state.player;
    p.fromX = p.x;
    p.fromY = p.y;
    p.toX = p.x + SIDE_DX[side];
    p.toY = p.y + SIDE_DY[side];
    p.progress = 0;
    p.moving = true;
    p.facing = side;
  }

  function arriveAt(x, y) {
    const p = state.player;
    p.x = x;
    p.y = y;
    p.moving = false;
    state.moves += 1;
    let events = 0;
    for (const spark of state.maze.sparks) {
      if (!spark.taken && spark.x === x && spark.y === y) {
        spark.taken = true;
        state.sparksGot += 1;
        events |= EVENT_SPARK;
      }
    }
    for (const key of state.maze.keys) {
      if (!key.taken && key.x === x && key.y === y) {
        key.taken = true;
        state.keysHeld += 1;
        events |= EVENT_KEY;
      }
    }
    if (x === state.maze.exit.x && y === state.maze.exit.y) events |= EVENT_CLEAR;
    return events;
  }

  /**
   * One fixed step. `input` is anything with heldSides() (sides newest-pressed-first) and
   * takeActions() (ACTION_* flags); main.js passes the keyboard, the screenshot autopilot a stub.
   */
  function step(dt, input) {
    let events = 0;
    state.elapsed += dt;
    if (state.flareTime > 0) state.flareTime = Math.max(0, state.flareTime - dt);
    if (state.bannerTime > 0) state.bannerTime = Math.max(0, state.bannerTime - dt);

    const actions = input.takeActions();
    if (actions & ACTION_FLARE && state.flares > 0 && state.flareTime === 0) {
      state.flares -= 1;
      state.flareTime = LANTERN.flareSeconds;
    }

    const p = state.player;
    const held = input.heldSides();
    if (p.moving) {
      p.progress += PLAYER.speed * dt;
      if (p.progress >= 1) {
        events |= arriveAt(p.toX, p.toY);
        if (!(events & EVENT_CLEAR)) events |= tryDepart(held);
      }
    } else {
      events |= tryDepart(held);
    }

    reveal();
    return events;
  }

  return { state, startRun, step, advanceLevel, position, finalScore, levelCount: LEVELS.length };
}
