// Keyboard and pointer input. Held direction keys are kept newest-pressed-first so the world can
// take the turn the player meant last; one-shot presses (start, flare, pause, mute) are queued as
// bit flags and taken once per frame, so a press between two frames is never lost or doubled.

export const ACTION_CONFIRM = 1;
export const ACTION_FLARE = 2;
export const ACTION_PAUSE = 4;
export const ACTION_MUTE = 8;

const SIDE_KEYS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export function createInput(canvas) {
  const held = [];
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (event.code in SIDE_KEYS) {
      const side = SIDE_KEYS[event.code];
      const at = held.indexOf(side);
      if (at !== -1) held.splice(at, 1);
      held.push(side);
    } else if (event.code === 'Space' || event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM | ACTION_FLARE;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (!(event.code in SIDE_KEYS)) return;
    const at = held.indexOf(SIDE_KEYS[event.code]);
    if (at !== -1) held.splice(at, 1);
  });
  // A key released while the tab was hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.length = 0;
  });
  canvas.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The held direction sides, newest first. */
    heldSides() {
      return held;
    },
    /** The one-shot presses since the last call, as ACTION_* flags (held sides are not actions). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
