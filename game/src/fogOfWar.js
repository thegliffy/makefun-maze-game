// The lantern's sight and the map that fills as you go. Each update marks the cell the player
// stands on as visited, and every cell whose centre lies inside the light radius AND has a
// straight line to the player that crosses no wall as seen-and-lit, with a brightness that
// fades with distance. Seen never fades: the explored floor and walls stay on the map and on
// the minimap for the rest of the run, which is the "map that fills as you go" the run is built
// around. Corners stay dark because light does not bend through walls.

import { cellIndex, edgeBlocked, SIDE_DX, SIDE_DY } from './mazeGenerator.js';

/** Samples per cell along a sight ray: fine enough that no wall slips between samples. */
const SAMPLES_PER_CELL = 10;

export function createFog(maze) {
  const cells = maze.width * maze.height;
  const fog = {
    seen: new Uint8Array(cells),
    visited: new Uint8Array(cells),
    light: new Float32Array(cells),
    radius: 0,
    update,
  };

  /**
   * Reveal from the player's position (cell units, a cell's centre is x + 0.5) out to `radius`.
   * Fills fog.light with 0..1 brightness for the cells the lantern reaches this instant.
   */
  function update(px, py, radius) {
    fog.light.fill(0);
    fog.radius = radius;
    const here = cellIndex(maze, Math.floor(px), Math.floor(py));
    fog.visited[here] = 1;
    fog.seen[here] = 1;
    fog.light[here] = 1;

    const reach = Math.ceil(radius);
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    for (let y = Math.max(0, cy - reach); y <= Math.min(maze.height - 1, cy + reach); y += 1) {
      for (let x = Math.max(0, cx - reach); x <= Math.min(maze.width - 1, cx + reach); x += 1) {
        const dx = x + 0.5 - px;
        const dy = y + 0.5 - py;
        const distance = Math.hypot(dx, dy);
        if (distance > radius) continue;
        const cell = cellIndex(maze, x, y);
        if (!lineClear(px, py, x + 0.5, y + 0.5)) continue;
        fog.seen[cell] = 1;
        const brightness = 1 - 0.55 * (distance / radius);
        if (brightness > fog.light[cell]) fog.light[cell] = brightness;
      }
    }
  }

  /** Walk the segment sample by sample; false the moment it steps across a wall or locked door. */
  function lineClear(fromX, fromY, toX, toY) {
    const distance = Math.hypot(toX - fromX, toY - fromY);
    const steps = Math.max(1, Math.ceil(distance * SAMPLES_PER_CELL));
    let previous = cellIndex(maze, Math.floor(fromX), Math.floor(fromY));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const cell = cellIndex(maze, Math.floor(fromX + (toX - fromX) * t), Math.floor(fromY + (toY - fromY) * t));
      if (cell === previous) continue;
      const px = previous % maze.width;
      const py = Math.floor(previous / maze.width);
      const nx = cell % maze.width;
      const ny = Math.floor(cell / maze.width);
      const side = nx > px ? 1 : nx < px ? 3 : ny > py ? 2 : 0;
      if (edgeBlocked(maze, px, py, side)) return false;
      previous = cell;
    }
    return true;
  }

  return fog;
}
