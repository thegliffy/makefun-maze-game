// Breadth-first search over a maze's open edges. distancesFrom floods the whole maze with its
// fewest-steps distance from one cell; shortestPath walks that flood back to rebuild the way.
// The generator uses them to place the exit and the furniture; the screenshot autopilot uses
// shortestPath to walk the real routes so every shot is a frame a real run would show.

import { cellIndex, edgeBlocked, SIDE_DX, SIDE_DY } from './mazeGenerator.js';

/** Int32Array of fewest steps from `from` (a cell index); -1 for cells nothing reaches. */
export function distancesFrom(maze, from) {
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue = [from];
  dist[from] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    const x = cell % maze.width;
    const y = Math.floor(cell / maze.width);
    for (let side = 0; side < 4; side += 1) {
      if (edgeBlocked(maze, x, y, side)) continue;
      const next = cellIndex(maze, x + SIDE_DX[side], y + SIDE_DY[side]);
      if (dist[next] !== -1) continue;
      dist[next] = dist[cell] + 1;
      queue.push(next);
    }
  }
  return dist;
}

/** The way from `from` to `to` as an array of cell indices (both ends included), or null. */
export function shortestPath(maze, from, to) {
  if (from === to) return [from];
  const dist = distancesFrom(maze, from);
  if (dist[to] === -1) return null;
  const path = [to];
  let cell = to;
  while (cell !== from) {
    const x = cell % maze.width;
    const y = Math.floor(cell / maze.width);
    const step = dist[cell] - 1;
    let moved = false;
    for (let side = 0; side < 4 && !moved; side += 1) {
      if (edgeBlocked(maze, x, y, side)) continue;
      const next = cellIndex(maze, x + SIDE_DX[side], y + SIDE_DY[side]);
      if (dist[next] === step) {
        path.push(next);
        cell = next;
        moved = true;
      }
    }
    if (!moved) return null;
  }
  path.reverse();
  return path;
}
