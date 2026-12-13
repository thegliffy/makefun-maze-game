// Boot and the single loop: fixed-step simulation, one draw per frame, and the screen machine
// (title → play → paused → victory). The loop mechanics follow the kit's starter example — a
// STEP accumulator and the ?shot= capture contract — while everything it drives is Lanternpath.
//
// The page is plain ES modules with no bundler and no network calls: index.html references
// ./src/main.js relatively and every import here is relative too, which is what the kit's
// self-contained single-page rule asks for.

import { BEST_KEY, STEP } from './config.js';
import { createGame, EVENT_CLEAR, EVENT_KEY, EVENT_SPARK, EVENT_UNLOCK, EVENT_WIN } from './gameState.js';
import { createRenderer } from './renderer.js';
import { createInput, ACTION_CONFIRM, ACTION_FLARE, ACTION_MUTE, ACTION_PAUSE } from './input.js';
import { createAudio } from './audio.js';
import { distancesFrom } from './mazePath.js';
import { stageShot } from './shotScenes.js';

const canvas = document.getElementById('view');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 1200;

function readBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Private mode: the run still plays, it just forgets the record.
  }
}

function announce(text) {
  if (status !== null) status.textContent = text;
}

/** Screenshot mode: fast-forward into the scene, draw exactly one frame, signal, and stop. */
function runShot(name) {
  const game = createGame(seed, { distancesFrom });
  const renderer = createRenderer(canvas);
  renderer.setFixedSize(1280, 720);
  const screen = stageShot(name, game);
  renderer.draw(game, { screen, best: readBest(), newBest: false, clock: 0.6 }, game.position);
  announce(`Screenshot scene: ${name}`);
  window.__shotReady = true;
}

/** Play mode: the real game, driven by the keyboard. */
function runGame() {
  const game = createGame(seed, { distancesFrom });
  const renderer = createRenderer(canvas);
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = 'title';
  let best = readBest();
  let newBest = false;
  game.startRun();

  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());

  let last = performance.now();
  let carry = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsedMs = Math.min(100, now - last);
    last = now;
    const clock = now / 1000;
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.toggleMute();

    if (screen === 'title' && (actions & ACTION_CONFIRM)) {
      game.startRun();
      screen = 'play';
      announce(`Level 1 of ${game.levelCount}. Find the beacon.`);
    } else if (screen === 'victory' && (actions & ACTION_CONFIRM)) {
      game.startRun();
      screen = 'title';
    } else if (screen === 'play' && (actions & ACTION_PAUSE)) {
      screen = 'paused';
    } else if (screen === 'paused' && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      screen = 'play';
    }

    if (screen === 'play') {
      const flare = actions & ACTION_FLARE;
      carry += elapsedMs;
      while (carry >= STEP * 1000) {
        carry -= STEP * 1000;
        const flaresBefore = game.state.flares;
        const events = game.step(STEP, { heldSides: input.heldSides, takeActions: () => flare });
        if (events & EVENT_SPARK) audio.spark();
        if (events & EVENT_KEY) audio.key();
        if (events & EVENT_UNLOCK) audio.unlock();
        if (game.state.flares < flaresBefore) audio.flare();
        if (events & EVENT_CLEAR) {
          const advanced = game.advanceLevel();
          if (advanced & EVENT_WIN) {
            audio.win();
            screen = 'victory';
            newBest = game.state.score > best;
            if (newBest) {
              best = game.state.score;
              writeBest(best);
            }
            announce(`Run complete. Score ${game.state.score}.`);
            break;
          }
          audio.clear();
          announce(`Level ${game.state.level} of ${game.levelCount}.`);
        }
      }
    }

    renderer.draw(game, { screen, best, newBest, clock }, game.position);
  }

  requestAnimationFrame(frame);
}

if (params.has('shot')) runShot(params.get('shot'));
else runGame();
