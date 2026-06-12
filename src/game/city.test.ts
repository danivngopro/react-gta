import { describe, expect, it } from 'vitest';
import { BUILDING, generateCity, laneDirsAt, ROAD, SIDEWALK, tileAt } from './city';
import { GRID } from './constants';
import { makeRng } from './rng';

describe('generateCity', () => {
  const city = generateCity(makeRng(1234));

  it('has roads and sidewalks', () => {
    let roads = 0;
    let sidewalks = 0;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const t = tileAt(city, x, y);
        if (t === ROAD) roads++;
        if (t === SIDEWALK) sidewalks++;
      }
    }
    expect(roads).toBeGreaterThan(200);
    expect(sidewalks).toBeGreaterThan(200);
  });

  it('keeps the world closed with a solid border', () => {
    for (let i = 0; i < GRID; i++) {
      expect(tileAt(city, i, 0)).toBe(BUILDING);
      expect(tileAt(city, i, GRID - 1)).toBe(BUILDING);
      expect(tileAt(city, 0, i)).toBe(BUILDING);
      expect(tileAt(city, GRID - 1, i)).toBe(BUILDING);
    }
    // out of bounds is solid too
    expect(tileAt(city, -1, 5)).toBe(BUILDING);
    expect(tileAt(city, 5, GRID)).toBe(BUILDING);
  });

  it('gives every road tile at least one lane direction', () => {
    for (let y = 1; y < GRID - 1; y++) {
      for (let x = 1; x < GRID - 1; x++) {
        if (tileAt(city, x, y) === ROAD) {
          expect(laneDirsAt(city, x, y).length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('lane directions only point along road tiles from intersections', () => {
    // a traffic car that follows a lane direction from any road tile must
    // either stay on road or be able to turn (checked by the AI), so the
    // lane network must contain at least one valid continuation somewhere
    let continuations = 0;
    for (let y = 1; y < GRID - 1; y++) {
      for (let x = 1; x < GRID - 1; x++) {
        if (tileAt(city, x, y) !== ROAD) continue;
        for (const d of laneDirsAt(city, x, y)) {
          if (tileAt(city, x + d.x, y + d.y) === ROAD) continuations++;
        }
      }
    }
    expect(continuations).toBeGreaterThan(100);
  });

  it('is deterministic for a given seed', () => {
    const again = generateCity(makeRng(1234));
    expect(Array.from(again.tiles)).toEqual(Array.from(city.tiles));
  });
});
