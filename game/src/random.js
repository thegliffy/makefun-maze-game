// A small seeded random number generator (mulberry32). The same seed always gives the same
// mazes and the same screenshot scenes, which is what makes the entry's shots repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one entry of an array at random (used by the generator's shuffles). */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** Fisher-Yates shuffle in place, driven by the seeded generator. */
export function shuffle(random, items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = items[i];
    items[i] = items[j];
    items[j] = swap;
  }
  return items;
}
