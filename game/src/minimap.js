// The map that fills as you go. A small panel in the corner: explored floor in two shades
// (walked on vs merely seen), the beacon as an amber dot the moment the lantern reaches it,
// locked doors as brass ticks once discovered, and the wayfinder as a white dot. It is drawn
// from fog.seen / fog.visited only, so it can never spoil an unexplored corridor.

import { cellIndex } from './mazeGenerator.js';
import { PALETTE } from './config.js';

const PANEL_MARGIN = 18;
const MAX_WIDTH = 264;
const MAX_HEIGHT = 176;

export function drawMinimap(context, game, fieldWidth, fieldHeight) {
  const state = game.state;
  const maze = state.maze;
  const fog = state.fog;
  const scale = Math.max(3, Math.min(8, Math.floor(Math.min(MAX_WIDTH / maze.width, MAX_HEIGHT / maze.height))));
  const mapW = maze.width * scale;
  const mapH = maze.height * scale;
  const x0 = fieldWidth - mapW - PANEL_MARGIN;
  const y0 = fieldHeight - mapH - PANEL_MARGIN;

  context.save();
  context.fillStyle = PALETTE.hudPanel;
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(x0 - 8, y0 - 8, mapW + 16, mapH + 16, 10);
  context.fill();
  context.stroke();

  for (let y = 0; y < maze.height; y += 1) {
    for (let x = 0; x < maze.width; x += 1) {
      const cell = cellIndex(maze, x, y);
      if (fog.seen[cell] === 0) continue;
      context.fillStyle = fog.visited[cell] === 1 ? PALETTE.minimapVisited : PALETTE.minimapSeen;
      context.fillRect(x0 + x * scale, y0 + y * scale, scale, scale);
    }
  }

  // Locked doors the lantern has reached: brass ticks on their edge.
  for (const door of maze.doors) {
    if (fog.seen[cellIndex(maze, door.x, door.y)] === 0) continue;
    context.fillStyle = door.locked ? PALETTE.doorLocked : PALETTE.doorOpen;
    const dx = door.side === 1 ? 1 : door.side === 3 ? -1 : 0;
    const dy = door.side === 2 ? 1 : door.side === 0 ? -1 : 0;
    const ex = door.x + (dx + 1) / 2;
    const ey = door.y + (dy + 1) / 2;
    context.fillRect(x0 + ex * scale - 2, y0 + ey * scale - 2, 4, 4);
  }

  if (fog.seen[cellIndex(maze, maze.exit.x, maze.exit.y)] === 1) {
    context.fillStyle = PALETTE.exit;
    context.beginPath();
    context.arc(x0 + (maze.exit.x + 0.5) * scale, y0 + (maze.exit.y + 0.5) * scale, Math.max(3, scale * 0.45), 0, Math.PI * 2);
    context.fill();
  }

  const p = state.player;
  const pulse = 0.6 + 0.4 * Math.sin(state.elapsed * 5);
  context.fillStyle = PALETTE.player;
  context.beginPath();
  context.arc(x0 + (p.x + 0.5) * scale, y0 + (p.y + 0.5) * scale, Math.max(2.5, scale * 0.4 * pulse + 1), 0, Math.PI * 2);
  context.fill();
  context.restore();
}
