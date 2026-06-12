import { describe, expect, it } from 'vitest';
import { makeWanted, reportCrime, updateWanted } from './wanted';
import { MAX_STARS, WANTED_DECAY_SECONDS } from './constants';

describe('wanted level', () => {
  it('starts clean', () => {
    expect(makeWanted().stars).toBe(0);
  });

  it('accumulates and caps at MAX_STARS', () => {
    const w = makeWanted();
    reportCrime(w, 2, 0);
    expect(w.stars).toBe(2);
    reportCrime(w, 10, 1);
    expect(w.stars).toBe(MAX_STARS);
  });

  it('decays one star per decay window without crimes', () => {
    const w = makeWanted();
    reportCrime(w, 3, 0);
    updateWanted(w, WANTED_DECAY_SECONDS - 0.1);
    expect(w.stars).toBe(3);
    updateWanted(w, WANTED_DECAY_SECONDS);
    expect(w.stars).toBe(2);
    updateWanted(w, WANTED_DECAY_SECONDS * 2);
    expect(w.stars).toBe(1);
    updateWanted(w, WANTED_DECAY_SECONDS * 3);
    expect(w.stars).toBe(0);
    updateWanted(w, WANTED_DECAY_SECONDS * 4);
    expect(w.stars).toBe(0);
  });

  it('new crimes reset the decay timer', () => {
    const w = makeWanted();
    reportCrime(w, 2, 0);
    reportCrime(w, 1, WANTED_DECAY_SECONDS - 1);
    updateWanted(w, WANTED_DECAY_SECONDS + 1);
    expect(w.stars).toBe(3);
  });
});
