// All drawing lives here: the lit maze, the lantern's darkness, the HUD strip, the banners and
// the title/victory panels. The canvas keeps a fixed 1280x720 logical playfield scaled to fit
// the window (and pinned to exactly 1280x720 for screenshots), so nothing here depends on the
// player's screen size. The world draws in three layers: explored floor and furniture, walls,
// then per-cell darkness and warm light on top — which is why unlit-but-seen corridors read as a
// dim map and the lantern edge stays crisp.

import { CELL, FIELD, FONT, PALETTE } from './config.js';
import { cellIndex, SIDE_DX, SIDE_DY, WALL_E, WALL_N, WALL_S, WALL_W } from './mazeGenerator.js';
import { drawMinimap } from './minimap.js';

const VIEW_CELLS_X = FIELD.width / CELL;
const VIEW_CELLS_Y = FIELD.height / CELL;
const WALL_LIT_WIDTH = 6;
const WALL_DIM_WIDTH = 4;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, offsetX: 0, offsetY: 0, dpr: 1, clock: 0 };

  /** Match the canvas to its CSS box and fit the logical playfield inside it. */
  function resize() {
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssWidth = Math.max(320, canvas.clientWidth || window.innerWidth);
    const cssHeight = Math.max(180, canvas.clientHeight || window.innerHeight);
    canvas.width = Math.round(cssWidth * view.dpr);
    canvas.height = Math.round(cssHeight * view.dpr);
    view.scale = Math.min(cssWidth / FIELD.width, cssHeight / FIELD.height);
    view.offsetX = (cssWidth - FIELD.width * view.scale) / 2;
    view.offsetY = (cssHeight - FIELD.height * view.scale) / 2;
  }

  /** Pin the canvas to exact pixels (screenshots): one logical unit is one real pixel. */
  function setFixedSize(width, height) {
    view.dpr = 1;
    canvas.width = width;
    canvas.height = height;
    view.scale = 1;
    view.offsetX = 0;
    view.offsetY = 0;
  }

  /** Camera in cells, clamped so the maze's edge meets the screen's edge (or centres if small). */
  function camera(game, px, py) {
    const maze = game.state.maze;
    const camX = maze.width <= VIEW_CELLS_X
      ? (maze.width - VIEW_CELLS_X) / 2
      : Math.min(Math.max(px - VIEW_CELLS_X / 2, 0), maze.width - VIEW_CELLS_X);
    const camY = maze.height <= VIEW_CELLS_Y
      ? (maze.height - VIEW_CELLS_Y) / 2
      : Math.min(Math.max(py - VIEW_CELLS_Y / 2, 0), maze.height - VIEW_CELLS_Y);
    return { camX, camY };
  }

  /**
   * Draw one frame. `ui` carries { screen, best, newBest } — the screen name plus the stored
   * best score — and decides which panels sit on top of the maze.
   */
  function draw(game, ui, position) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(
      view.dpr * view.scale, 0, 0, view.dpr * view.scale,
      view.dpr * view.offsetX, view.dpr * view.offsetY,
    );
    context.save();
    context.beginPath();
    context.rect(0, 0, FIELD.width, FIELD.height);
    context.clip();

    const preview = ui.screen === 'title';
    view.clock = ui.clock ?? 0;
    drawWorld(game, position, preview);
    if (!preview) {
      drawHud(game);
      drawMinimap(context, game, FIELD.width, FIELD.height);
      drawBanner(game);
    }
    if (ui.screen === 'title') drawTitlePanel(game, ui);
    if (ui.screen === 'paused') drawPausedPanel();
    if (ui.screen === 'victory') drawVictoryPanel(game, ui);
    context.restore();
  }

  function drawWorld(game, position, preview) {
    const state = game.state;
    const maze = state.maze;
    const fog = state.fog;
    const { px, py } = position();
    const { camX, camY } = camera(game, px, py);

    context.save();
    context.translate(-camX * CELL, -camY * CELL);

    const x0 = Math.max(0, Math.floor(camX) - 1);
    const x1 = Math.min(maze.width - 1, Math.ceil(camX + VIEW_CELLS_X) + 1);
    const y0 = Math.max(0, Math.floor(camY) - 1);
    const y1 = Math.min(maze.height - 1, Math.ceil(camY + VIEW_CELLS_Y) + 1);

    // Layer 1: explored floor, two shades of walked-on versus merely seen.
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const cell = cellIndex(maze, x, y);
        if (!preview && fog.seen[cell] === 0) continue;
        const walked = preview ? false : fog.visited[cell] === 1;
        context.fillStyle = walked ? PALETTE.floorVisited : preview ? PALETTE.floorDark : PALETTE.floorSeen;
        context.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }

    drawSparks(state, fog, preview);
    drawKeys(state, fog, preview);

    // Layer 2: walls. Each cell owns its north and west edges (plus the maze's east and south
    // border); door edges are skipped here and drawn as doors. Lit walls are bright and thick,
    // remembered-but-unlit ones dim and thin, which keeps the lantern edge legible.
    for (const pass of ['dim', 'lit']) {
      context.strokeStyle = pass === 'lit' ? PALETTE.wall : PALETTE.wallDim;
      context.lineWidth = pass === 'lit' ? WALL_LIT_WIDTH : WALL_DIM_WIDTH;
      context.lineCap = 'round';
      context.beginPath();
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const cell = cellIndex(maze, x, y);
          const isLit = preview ? false : fog.light[cell] > 0.25;
          if ((pass === 'lit') !== isLit) continue;
          if (!preview && fog.seen[cell] === 0) continue;
          const walls = maze.walls[cell];
          if ((walls & WALL_N) !== 0 && !hasDoor(maze, x, y, 0)) {
            context.moveTo(x * CELL, y * CELL);
            context.lineTo((x + 1) * CELL, y * CELL);
          }
          if ((walls & WALL_W) !== 0 && !hasDoor(maze, x, y, 3)) {
            context.moveTo(x * CELL, y * CELL);
            context.lineTo(x * CELL, (y + 1) * CELL);
          }
          if (x === maze.width - 1 && (walls & WALL_E) !== 0 && !hasDoor(maze, x, y, 1)) {
            context.moveTo((x + 1) * CELL, y * CELL);
            context.lineTo((x + 1) * CELL, (y + 1) * CELL);
          }
          if (y === maze.height - 1 && (walls & WALL_S) !== 0 && !hasDoor(maze, x, y, 2)) {
            context.moveTo(x * CELL, (y + 1) * CELL);
            context.lineTo((x + 1) * CELL, (y + 1) * CELL);
          }
        }
      }
      context.stroke();
    }
    drawDoors(state, fog, preview);

    // Layer 3: darkness over seen-but-unlit cells, then a warm tint where the lantern reaches.
    if (!preview) {
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const cell = cellIndex(maze, x, y);
          if (fog.seen[cell] === 0) continue;
          const light = fog.light[cell];
          if (light < 1) {
            context.fillStyle = `rgba(7, 10, 18, ${0.52 * (1 - light)})`;
            context.fillRect(x * CELL, y * CELL, CELL, CELL);
          }
          if (light > 0) {
            context.fillStyle = `rgba(255, 176, 80, ${0.09 * light})`;
            context.fillRect(x * CELL, y * CELL, CELL, CELL);
          }
        }
      }
    }

    // The beacon is a light source: it is drawn above the darkness so a discovered exit keeps
    // glowing through the fog — the way out stays findable once you have laid eyes on it.
    drawExit(state, fog, preview);
    drawPlayer(state, px, py);
    context.restore();
  }

  function hasDoor(maze, x, y, side) {
    return maze.doorIndex.has(cellIndex(maze, x, y) * 4 + side);
  }

  function drawExit(state, fog, preview) {
    const maze = state.maze;
    const cell = cellIndex(maze, maze.exit.x, maze.exit.y);
    if (!preview && fog.seen[cell] === 0) return;
    const cx = (maze.exit.x + 0.5) * CELL;
    const cy = (maze.exit.y + 0.5) * CELL;
    const pulse = 0.7 + 0.3 * Math.sin(view.clock * 3.2);
    const glow = context.createRadialGradient(cx, cy, 2, cx, cy, CELL * 0.95);
    glow.addColorStop(0, `rgba(255, 179, 71, ${0.55 * pulse})`);
    glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
    context.fillStyle = glow;
    context.fillRect(cx - CELL, cy - CELL, CELL * 2, CELL * 2);
    context.strokeStyle = PALETTE.exit;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(cx, cy, 13 + 3 * pulse, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.exit;
    context.beginPath();
    context.arc(cx, cy, 5, 0, Math.PI * 2);
    context.fill();
    context.font = `600 13px ${FONT}`;
    context.textAlign = 'center';
    context.fillStyle = PALETTE.exit;
    context.fillText('EXIT', cx, state.maze.exit.y === 0 ? cy + 34 : cy - 24);
  }

  function drawSparks(state, fog, preview) {
    for (const spark of state.maze.sparks) {
      if (spark.taken) continue;
      const cell = cellIndex(state.maze, spark.x, spark.y);
      if (!preview && fog.seen[cell] === 0) continue;
      const lit = preview || fog.light[cell] > 0.2;
      const cx = (spark.x + 0.5) * CELL;
      const cy = (spark.y + 0.5) * CELL + Math.sin(view.clock * 4 + spark.x) * 3;
      if (lit) {
        const glow = context.createRadialGradient(cx, cy, 1, cx, cy, 20);
        glow.addColorStop(0, 'rgba(125, 243, 255, 0.5)');
        glow.addColorStop(1, 'rgba(125, 243, 255, 0)');
        context.fillStyle = glow;
        context.fillRect(cx - 20, cy - 20, 40, 40);
      }
      context.fillStyle = lit ? PALETTE.spark : 'rgba(125, 243, 255, 0.35)';
      context.beginPath();
      context.arc(cx, cy, 6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawKeys(state, fog, preview) {
    for (const key of state.maze.keys) {
      if (key.taken) continue;
      const cell = cellIndex(state.maze, key.x, key.y);
      if (!preview && fog.seen[cell] === 0) continue;
      const lit = preview || fog.light[cell] > 0.2;
      const cx = (key.x + 0.5) * CELL;
      const cy = (key.y + 0.5) * CELL;
      context.save();
      context.translate(cx, cy);
      context.rotate(-0.6);
      context.strokeStyle = lit ? PALETTE.key : 'rgba(255, 215, 94, 0.35)';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(-8, 0, 6, 0, Math.PI * 2);
      context.moveTo(-2, 0);
      context.lineTo(14, 0);
      context.moveTo(9, 0);
      context.lineTo(9, 6);
      context.moveTo(14, 0);
      context.lineTo(14, 6);
      context.stroke();
      context.restore();
    }
  }

  function drawDoors(state, fog, preview) {
    for (const door of state.maze.doors) {
      const cell = cellIndex(state.maze, door.x, door.y);
      if (!preview && fog.seen[cell] === 0) continue;
      const x = door.x * CELL;
      const y = door.y * CELL;
      const vertical = door.side === 0 || door.side === 2;
      const ex = door.side === 1 ? CELL : door.side === 3 ? 0 : CELL / 2;
      const ey = door.side === 2 ? CELL : door.side === 0 ? 0 : CELL / 2;
      const cx = x + ex;
      const cy = y + ey;
      if (door.locked) {
        context.strokeStyle = PALETTE.doorLocked;
        context.lineWidth = 8;
        context.beginPath();
        if (vertical) {
          context.moveTo(cx - CELL * 0.38, cy);
          context.lineTo(cx + CELL * 0.38, cy);
        } else {
          context.moveTo(cx, cy - CELL * 0.38);
          context.lineTo(cx, cy + CELL * 0.38);
        }
        context.stroke();
        context.fillStyle = '#241a08';
        context.beginPath();
        context.arc(cx, cy, 4, 0, Math.PI * 2);
        context.fill();
      } else {
        context.strokeStyle = PALETTE.doorOpen;
        context.lineWidth = 3;
        context.beginPath();
        if (vertical) {
          context.moveTo(cx - CELL * 0.46, cy);
          context.lineTo(cx - CELL * 0.3, cy);
          context.moveTo(cx + CELL * 0.3, cy);
          context.lineTo(cx + CELL * 0.46, cy);
        } else {
          context.moveTo(cx, cy - CELL * 0.46);
          context.lineTo(cx, cy - CELL * 0.3);
          context.moveTo(cx, cy + CELL * 0.3);
          context.lineTo(cx, cy + CELL * 0.46);
        }
        context.stroke();
      }
    }
  }

  function drawPlayer(state, px, py) {
    const cx = px * CELL;
    const cy = py * CELL;
    const glow = context.createRadialGradient(cx, cy, 4, cx, cy, CELL * 1.7);
    glow.addColorStop(0, 'rgba(255, 214, 140, 0.32)');
    glow.addColorStop(1, 'rgba(255, 214, 140, 0)');
    context.fillStyle = glow;
    context.fillRect(cx - CELL * 1.7, cy - CELL * 1.7, CELL * 3.4, CELL * 3.4);
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.arc(cx, cy, 11, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#0b1020';
    context.lineWidth = 3;
    context.stroke();
    context.fillStyle = '#ffb347';
    context.beginPath();
    context.arc(cx + SIDE_DX[state.player.facing] * 6, cy + SIDE_DY[state.player.facing] * 6, 3.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawHud(game) {
    const state = game.state;
    context.fillStyle = PALETTE.hudPanel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(18, 14, FIELD.width - 36, 48, 10);
    context.fill();
    context.stroke();

    context.textBaseline = 'middle';
    context.textAlign = 'left';
    context.font = `700 22px ${FONT}`;
    context.fillStyle = PALETTE.hudText;
    context.fillText(formatTime(state.elapsed), 38, 39);
    context.font = `600 12px ${FONT}`;
    context.fillStyle = PALETTE.hudMuted;
    context.fillText('TIME', 38, 54);

    context.textAlign = 'center';
    context.font = `700 20px ${FONT}`;
    context.fillStyle = PALETTE.hudText;
    const layout = state.maze;
    context.fillText(`LEVEL ${state.level}/${game.levelCount} · ${layout.width}×${layout.height}`, FIELD.width / 2, 39);

    let x = FIELD.width - 38;
    const groups = [];
    groups.push({ label: 'FLARES', value: null, pips: state.flares });
    groups.push({ label: 'KEYS', value: String(state.keysHeld) });
    groups.push({ label: 'SPARKS', value: `${state.sparksGot}/${state.sparksTotal}` });
    groups.push({ label: 'MOVES', value: String(state.moves) });
    for (const group of groups) {
      context.font = `700 20px ${FONT}`;
      const text = group.value ?? '';
      const pipWidth = group.pips !== undefined ? group.pips * 0 + 14 * 3 : 0;
      const width = Math.max(context.measureText(text).width, pipWidth, 40);
      x -= width;
      if (group.pips !== undefined) {
        for (let i = 0; i < 3; i += 1) {
          context.fillStyle = i < group.pips ? PALETTE.accent : '#3a4763';
          context.beginPath();
          context.arc(x + 8 + i * 14, 34, 5, 0, Math.PI * 2);
          context.fill();
        }
      } else {
        context.fillStyle = PALETTE.hudText;
        context.textAlign = 'right';
        context.fillText(text, x + width, 34);
        context.textAlign = 'left';
      }
      context.font = `600 11px ${FONT}`;
      context.fillStyle = PALETTE.hudMuted;
      context.textAlign = 'center';
      context.fillText(group.label, x + width / 2, 52);
      context.textAlign = 'left';
      x -= 34;
    }
  }

  function drawBanner(game) {
    const state = game.state;
    if (state.bannerTime <= 0) return;
    const alpha = Math.min(1, state.bannerTime / 0.45);
    context.save();
    context.globalAlpha = alpha;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `800 46px ${FONT}`;
    context.fillStyle = PALETTE.accent;
    context.fillText(`LEVEL ${state.level} · ${state.maze.width}×${state.maze.height}`, FIELD.width / 2, 190);
    context.font = `600 18px ${FONT}`;
    context.fillStyle = PALETTE.hudMuted;
    context.fillText('the lantern finds a new dark', FIELD.width / 2, 232);
    context.restore();
  }

  function drawTitlePanel(game, ui) {
    panel(200, 130, 880, 460);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `800 66px ${FONT}`;
    context.fillStyle = PALETTE.accent;
    context.fillText('LANTERNPATH', FIELD.width / 2, 225);
    context.font = `600 22px ${FONT}`;
    context.fillStyle = PALETTE.hudText;
    context.fillText('a fog-of-war maze run — find the beacon, bank the sparks', FIELD.width / 2, 285);
    context.font = `500 18px ${FONT}`;
    context.fillStyle = PALETTE.hudMuted;
    context.fillText('Move: arrows / WASD      Flare: Space      Pause: P      Mute: M', FIELD.width / 2, 345);
    context.fillText('Four mazes, timer and moves counted. Keys open locked shortcuts; dead ends cost you.', FIELD.width / 2, 378);
    context.fillText('Sparks banked score 100 each — chase them into the dark.', FIELD.width / 2, 411);
    const pulse = 0.55 + 0.45 * Math.sin(view.clock * 3);
    context.font = `700 26px ${FONT}`;
    context.fillStyle = `rgba(238, 241, 245, ${pulse})`;
    context.fillText('Press Space to start', FIELD.width / 2, 478);
    context.font = `600 16px ${FONT}`;
    context.fillStyle = PALETTE.hudMuted;
    context.fillText(ui.best > 0 ? `Best score: ${ui.best}` : 'No run recorded yet', FIELD.width / 2, 530);
  }

  function drawPausedPanel() {
    context.fillStyle = 'rgba(7, 10, 18, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(440, 300, 400, 120);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `800 40px ${FONT}`;
    context.fillStyle = PALETTE.hudText;
    context.fillText('PAUSED', FIELD.width / 2, 345);
    context.font = `600 18px ${FONT}`;
    context.fillStyle = PALETTE.hudMuted;
    context.fillText('P or Esc to resume', FIELD.width / 2, 388);
  }

  function drawVictoryPanel(game, ui) {
    const state = game.state;
    context.fillStyle = 'rgba(7, 10, 18, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(240, 150, 800, 420);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `800 52px ${FONT}`;
    context.fillStyle = PALETTE.accent;
    context.fillText('THE BEACON IS LIT', FIELD.width / 2, 230);
    context.font = `700 26px ${FONT}`;
    context.fillStyle = PALETTE.hudText;
    context.fillText(`TIME ${formatTime(state.elapsed)}     MOVES ${state.moves}     SPARKS ${state.sparksGot}/${state.sparksTotal}`, FIELD.width / 2, 310);
    context.font = `800 40px ${FONT}`;
    context.fillStyle = PALETTE.hudText;
    context.fillText(`SCORE ${state.score}`, FIELD.width / 2, 375);
    context.font = `600 18px ${FONT}`;
    context.fillStyle = PALETTE.hudMuted;
    context.fillText(ui.newBest ? '★ new best score' : ui.best > 0 ? `Best: ${ui.best}` : 'First beacon lit', FIELD.width / 2, 420);
    const pulse = 0.55 + 0.45 * Math.sin(view.clock * 3);
    context.font = `700 22px ${FONT}`;
    context.fillStyle = `rgba(238, 241, 245, ${pulse})`;
    context.fillText('Press Space for the title', FIELD.width / 2, 500);
  }

  function panel(x, y, width, height) {
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, width, height, 18);
    context.fill();
    context.stroke();
  }

  function formatTime(seconds) {
    const whole = Math.floor(seconds);
    const mm = Math.floor(whole / 60);
    const ss = String(whole % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  return { draw, resize, setFixedSize };
}
