// The maze itself: cells with wall bits on their four edges, carved into a perfect maze by an
// iterative recursive-backtracker, then braided (a few dead ends punched open into loops). The
// generator then places the run's furniture on the carved maze: the exit beacon at the cell
// furthest from the start, locked doors on walls whose opening would cut a long corner off the
// route, keys deep in dead ends, and sparks scattered through the corridors. Every choice draws
// on the seeded random, so a seed replays a whole maze exactly.

import { pick, shuffle } from './random.js';

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

/** Per-side steps: N, E, S, W in bit order. */
export const SIDE_DX = [0, 1, 0, -1];
export const SIDE_DY = [-1, 0, 1, 0];
const SIDE_WALL = [WALL_N, WALL_E, WALL_S, WALL_W];
const OPPOSITE_SIDE = [2, 3, 0, 1];

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.width && y < maze.height;
}

export function cellIndex(maze, x, y) {
  return y * maze.width + x;
}

/** True when the edge from (x, y) in `side` has a wall or a still-locked door on it. */
export function edgeBlocked(maze, x, y, side) {
  const nx = x + SIDE_DX[side];
  const ny = y + SIDE_DY[side];
  if (!inBounds(maze, nx, ny)) return true;
  const door = maze.doorIndex.get(cellIndex(maze, x, y) * 4 + side);
  if (door !== undefined) return door.locked;
  return (maze.walls[cellIndex(maze, x, y)] & SIDE_WALL[side]) !== 0;
}

function removeWall(maze, x, y, side) {
  maze.walls[cellIndex(maze, x, y)] &= ~SIDE_WALL[side];
  maze.walls[cellIndex(maze, x + SIDE_DX[side], y + SIDE_DY[side])] &= ~SIDE_WALL[OPPOSITE_SIDE[side]];
}

function openings(maze, x, y) {
  let count = 0;
  for (let side = 0; side < 4; side += 1) {
    if ((maze.walls[cellIndex(maze, x, y)] & SIDE_WALL[side]) === 0) count += 1;
  }
  return count;
}

/**
 * Build level `layout` ({ width, height, doors, sparks }) as a fresh maze object.
 * The maze is solvable without any door: doors are shortcuts, so a locked one never walls off
 * the exit — it only makes the long way longer, which is what makes a key worth hunting.
 */
export function generateMaze(layout, random, options) {
  const { width, height } = layout;
  const maze = {
    width,
    height,
    walls: new Uint8Array(width * height).fill(WALL_N | WALL_E | WALL_S | WALL_W),
    doors: [],
    doorIndex: new Map(),
    start: { x: 0, y: 0 },
    exit: { x: width - 1, y: height - 1 },
    keys: [],
    sparks: [],
    dist: null,
  };

  carvePassages(maze, random);
  braidDeadEnds(maze, random, options.braidChance);
  const dist = options.distancesFrom(maze, cellIndex(maze, maze.start.x, maze.start.y));
  maze.dist = dist;
  const reach = dist.reduce((max, d) => (d > max ? d : max), 0);

  let farthest = 0;
  for (let i = 0; i < dist.length; i += 1) if (dist[i] > dist[farthest]) farthest = i;
  maze.exit = { x: farthest % width, y: Math.floor(farthest / width) };

  placeDoors(maze, layout.doors, random, dist, reach, options.doorGap);
  placeKeys(maze, layout.doors, random, dist, reach);
  placeSparks(maze, layout.sparks, random, dist);
  return maze;
}

/** Recursive backtracker, run with an explicit stack: every cell ends up reachable. */
function carvePassages(maze, random) {
  const visited = new Uint8Array(maze.width * maze.height);
  const stack = [cellIndex(maze, 0, 0)];
  visited[stack[0]] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const x = cell % maze.width;
    const y = Math.floor(cell / maze.width);
    const openSides = [];
    for (let side = 0; side < 4; side += 1) {
      const nx = x + SIDE_DX[side];
      const ny = y + SIDE_DY[side];
      if (inBounds(maze, nx, ny) && visited[cellIndex(maze, nx, ny)] === 0) openSides.push(side);
    }
    if (openSides.length === 0) {
      stack.pop();
      continue;
    }
    const side = pick(random, openSides);
    removeWall(maze, x, y, side);
    const next = cellIndex(maze, x + SIDE_DX[side], y + SIDE_DY[side]);
    visited[next] = 1;
    stack.push(next);
  }
}

/** Punch a few dead ends open so the maze has loops: wrong turns become shortcuts, not traps. */
function braidDeadEnds(maze, random, chance) {
  for (let y = 0; y < maze.height; y += 1) {
    for (let x = 0; x < maze.width; x += 1) {
      if (openings(maze, x, y) !== 1 || random() >= chance) continue;
      const sides = [];
      for (let side = 0; side < 4; side += 1) {
        const nx = x + SIDE_DX[side];
        const ny = y + SIDE_DY[side];
        if (inBounds(maze, nx, ny) && (maze.walls[cellIndex(maze, x, y)] & SIDE_WALL[side]) !== 0) sides.push(side);
      }
      if (sides.length > 0) removeWall(maze, x, y, pick(random, sides));
    }
  }
}

/** Locked doors sit on walls whose opening would cut a long detour off the route to the exit. */
function placeDoors(maze, count, random, dist, reach, gap) {
  const wanted = Math.max(0, Math.min(count, Math.floor(reach * 0.08)));
  let attempts = 0;
  while (maze.doors.length < wanted && attempts < 4000) {
    attempts += 1;
    const x = Math.floor(random() * maze.width);
    const y = Math.floor(random() * maze.height);
    const side = Math.floor(random() * 4);
    const cell = cellIndex(maze, x, y);
    const nx = x + SIDE_DX[side];
    const ny = y + SIDE_DY[side];
    if (!inBounds(maze, nx, ny)) continue;
    if ((maze.walls[cell] & SIDE_WALL[side]) === 0) continue;
    const neighbour = cellIndex(maze, nx, ny);
    if (Math.abs(dist[cell] - dist[neighbour]) < reach * gap) continue;
    const key = cell < neighbour ? `${cell}-${neighbour}` : `${neighbour}-${cell}`;
    if (maze.doors.some((d) => d.pairKey === key)) continue;
    const door = { x, y, side, locked: true, pairKey: key };
    maze.doors.push(door);
    maze.doorIndex.set(cell * 4 + side, door);
    maze.doorIndex.set(neighbour * 4 + OPPOSITE_SIDE[side], door);
  }
}

/** One key per locked door, each hidden deep from the start and away from the other keys. */
function placeKeys(maze, count, random, dist, reach) {
  if (count === 0) return;
  const deep = [];
  for (let y = 0; y < maze.height; y += 1) {
    for (let x = 0; x < maze.width; x += 1) {
      const cell = cellIndex(maze, x, y);
      if (dist[cell] < reach * TREASURE_DEPTH_MIN) continue;
      if (x === maze.exit.x && y === maze.exit.y) continue;
      deep.push({ x, y, deadEnd: openings(maze, x, y) === 1 });
    }
  }
  shuffle(random, deep);
  deep.sort((a, b) => (b.deadEnd ? 1 : 0) - (a.deadEnd ? 1 : 0));
  const taken = [];
  for (const spot of deep) {
    if (maze.keys.length >= count) break;
    if (taken.some((t) => Math.abs(t.x - spot.x) + Math.abs(t.y - spot.y) < 5)) continue;
    taken.push(spot);
    maze.keys.push({ x: spot.x, y: spot.y, taken: false });
  }
  while (maze.keys.length < count && deep.length > 0) {
    const spot = deep.pop();
    if (!taken.includes(spot)) maze.keys.push({ x: spot.x, y: spot.y, taken: false });
  }
}

/** Sparks hide down side routes: off the shortest path where they cost a detour to bank. */
function placeSparks(maze, count, random, dist) {
  const candidates = [];
  for (let y = 0; y < maze.height; y += 1) {
    for (let x = 0; x < maze.width; x += 1) {
      const cell = cellIndex(maze, x, y);
      if (dist[cell] < 3) continue;
      if (x === maze.start.x && y === maze.start.y) continue;
      if (x === maze.exit.x && y === maze.exit.y) continue;
      if (maze.keys.some((k) => k.x === x && k.y === y)) continue;
      candidates.push({ x, y });
    }
  }
  shuffle(random, candidates);
  candidates.sort((a, b) => (openings(maze, b.x, b.y) === 1 ? 1 : 0) - (openings(maze, a.x, a.y) === 1 ? 1 : 0));
  const taken = [];
  for (const spot of candidates) {
    if (maze.sparks.length >= count) break;
    if (taken.some((t) => Math.abs(t.x - spot.x) + Math.abs(t.y - spot.y) < 3)) continue;
    taken.push(spot);
    maze.sparks.push({ x: spot.x, y: spot.y, taken: false });
  }
}

const TREASURE_DEPTH_MIN = 0.4;
