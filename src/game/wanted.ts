import { MAX_STARS, WANTED_DECAY_SECONDS } from './constants';
import type { Wanted } from './types';

export function makeWanted(): Wanted {
  return { stars: 0, lastCrime: -Infinity };
}

export function reportCrime(w: Wanted, amount: number, t: number): void {
  w.stars = Math.min(MAX_STARS, w.stars + amount);
  w.lastCrime = t;
}

/** One star decays per WANTED_DECAY_SECONDS without a new crime. */
export function updateWanted(w: Wanted, t: number): void {
  if (w.stars > 0 && t - w.lastCrime >= WANTED_DECAY_SECONDS) {
    w.stars -= 1;
    w.lastCrime = t;
  }
}
