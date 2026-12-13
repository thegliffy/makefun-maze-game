// Deterministic screenshot scenes. A scripted autopilot walks the maze's real routes using the
// same fixed-step simulation a player drives, so every screenshot is a frame an actual run would
// show — same seed, same maze, same shot, every capture. The pilot plans a nearest-neighbour
// tour of the level's sparks (when collecting) and otherwise the shortest path to the beacon,
// and it decides each turn from the cell it is about to stand on, so corners come off cleanly.

import { STEP } from './config.js';
import { cellIndex } from './mazeGenerator.js';
import { shortestPath } from './mazePath.js';
import { EVENT_CLEAR, EVENT_WIN } from './gameState.js';

/**
 * Fast-forward the simulation into the scene `name` and return the screen to draw:
 *  - title:   level 1's maze behind the title panel, untouched.
 *  - play:    mid-run on level 1, stopping a few cells short of the beacon so the shot shows
 *             explored corridors, the lit exit, and the dark still ahead.
 *  - deep:    two levels cleared (sparks banked, keys spent on doors), part-way into level 3.
 *  - victory: the whole run completed by the autopilot, panel with the real stats.
 */
export function stageShot(name, game) {
  game.startRun();
  if (name === 'title') return 'title';
  if (name === 'play') {
    pilotRun(game, { stopNear: 3, maxSeconds: 90 });
    return 'play';
  }
  if (name === 'deep') {
    pilotRun(game, { untilClears: 2, collectSparks: true, maxSeconds: 240 });
    pilotRun(game, { stopNear: 6, maxSeconds: 120 });
    return 'play';
  }
  pilotRun(game, { untilWin: true, collectSparks: true, maxSeconds: 900 });
  return 'victory';
}

function pilotRun(game, { stopNear = 0, untilClears = 0, untilWin = false, collectSparks = false, maxSeconds = 60 }) {
  const maxSteps = Math.ceil(maxSeconds * 1000 / (STEP * 1000));
  let clears = 0;
  let seenLevel = 0;
  let tour = [];
  let tourPos = 0;
  let exitSeen = 0;

  for (let step = 0; step < maxSteps; step += 1) {
    const state = game.state;
    const maze = state.maze;
    if (state.level !== seenLevel) {
      seenLevel = state.level;
      tour = collectSparks ? sparkTour(maze) : [];
      tourPos = 0;
      exitSeen = cellIndex(maze, maze.exit.x, maze.exit.y);
    }
    while (tourPos < tour.length && tour[tourPos].taken) tourPos += 1;

    const p = state.player;
    const originX = p.moving ? p.toX : p.x;
    const originY = p.moving ? p.toY : p.y;
    const headingFor = tourPos < tour.length ? tour[tourPos] : maze.exit;
    const path = shortestPath(maze, cellIndex(maze, originX, originY), cellIndex(maze, headingFor.x, headingFor.y));
    // Stand off from the beacon only where the lantern can actually see it — stopping around a
    // corner would hide the goal in the very screenshot meant to show a maze with a way out.
    const nearStop = stopNear > 0 && headingFor === maze.exit && path !== null && path.length - 1 <= stopNear
      && state.fog.seen[exitSeen];
    const side = path !== null && path.length >= 2 && !nearStop
      ? sideBetween(originX, originY, path[1] % maze.width, Math.floor(path[1] / maze.width))
      : -1;
    if (side === -1 && !p.moving) return;

    const events = game.step(STEP, {
      heldSides: () => (side === -1 ? [] : [side]),
      takeActions: () => 0,
    });
    if (events & EVENT_CLEAR) {
      clears += 1;
      const advanced = game.advanceLevel();
      if (advanced & EVENT_WIN) return;
      if (untilClears > 0 && clears >= untilClears) return;
    }
  }
}

/** A nearest-neighbour order over the level's sparks, starting from the maze's start cell. */
function sparkTour(maze) {
  const remaining = maze.sparks.filter((spark) => !spark.taken);
  const order = [];
  let x = maze.start.x;
  let y = maze.start.y;
  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const distance = Math.abs(remaining[i].x - x) + Math.abs(remaining[i].y - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }
    const next = remaining.splice(bestIndex, 1)[0];
    order.push(next);
    x = next.x;
    y = next.y;
  }
  return order;
}

function sideBetween(ax, ay, bx, by) {
  if (bx === ax + 1 && by === ay) return 1;
  if (bx === ax - 1 && by === ay) return 3;
  if (by === ay + 1 && bx === ax) return 2;
  if (by === ay - 1 && bx === ax) return 0;
  return -1;
}
