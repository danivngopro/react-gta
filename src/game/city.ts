import { GRID, TILE } from './constants';
import { pick, type Rng } from './rng';

export const ROAD = 0;
export const SIDEWALK = 1;
export const BUILDING = 2;
export const GRASS = 3;

export interface Building {
  x: number; // pixels
  y: number;
  w: number;
  h: number;
  color: string;
  roof: string;
  lift: number; // pseudo-3D height factor
}

export interface Tree {
  x: number;
  y: number;
  r: number;
}

export interface City {
  tiles: Uint8Array;
  vRoads: number[]; // left column of each 2-wide vertical road
  hRoads: number[]; // top row of each 2-wide horizontal road
  buildings: Building[];
  trees: Tree[];
}

const BUILDING_PALETTE = [
  ['#5b4a41', '#6e5a4f'],
  ['#4e5560', '#5d6571'],
  ['#6b5544', '#7d6450'],
  ['#555e52', '#646e60'],
  ['#705348', '#836155'],
  ['#4a4f5e', '#585e6f'],
  ['#7a6a55', '#8d7b63'],
];

export function tileAt(city: City, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) return BUILDING;
  return city.tiles[ty * GRID + tx];
}

export function isSolidTile(city: City, tx: number, ty: number): boolean {
  return tileAt(city, tx, ty) === BUILDING;
}

export function isSolidAt(city: City, x: number, y: number): boolean {
  return isSolidTile(city, Math.floor(x / TILE), Math.floor(y / TILE));
}

/** Lane directions allowed on a road tile (right-hand traffic). */
export function laneDirsAt(city: City, tx: number, ty: number): { x: number; y: number }[] {
  const dirs: { x: number; y: number }[] = [];
  for (const v of city.vRoads) {
    if (tx === v) dirs.push({ x: 0, y: 1 });
    else if (tx === v + 1) dirs.push({ x: 0, y: -1 });
  }
  for (const h of city.hRoads) {
    if (ty === h) dirs.push({ x: -1, y: 0 });
    else if (ty === h + 1) dirs.push({ x: 1, y: 0 });
  }
  return dirs;
}

function roadLines(rng: Rng): number[] {
  const lines: number[] = [];
  let p = 3 + Math.floor(rng() * 3);
  while (p < GRID - 6) {
    lines.push(p);
    p += 8 + Math.floor(rng() * 5);
  }
  return lines;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function splitRects(r: Rect, rng: Rng, out: Rect[]): void {
  const canSplitW = r.w >= 5;
  const canSplitH = r.h >= 5;
  if ((canSplitW || canSplitH) && rng() < 0.72) {
    if (canSplitW && (!canSplitH || r.w >= r.h)) {
      const at = 2 + Math.floor(rng() * (r.w - 4));
      splitRects({ x: r.x, y: r.y, w: at, h: r.h }, rng, out);
      splitRects({ x: r.x + at, y: r.y, w: r.w - at, h: r.h }, rng, out);
    } else {
      const at = 2 + Math.floor(rng() * (r.h - 4));
      splitRects({ x: r.x, y: r.y, w: r.w, h: at }, rng, out);
      splitRects({ x: r.x, y: r.y + at, w: r.w, h: r.h - at }, rng, out);
    }
  } else {
    out.push(r);
  }
}

export function generateCity(rng: Rng): City {
  const tiles = new Uint8Array(GRID * GRID).fill(BUILDING);
  const vRoads = roadLines(rng);
  const hRoads = roadLines(rng);
  const buildings: Building[] = [];
  const trees: Tree[] = [];

  for (const v of vRoads) {
    for (let ty = 0; ty < GRID; ty++) {
      tiles[ty * GRID + v] = ROAD;
      tiles[ty * GRID + v + 1] = ROAD;
    }
  }
  for (const h of hRoads) {
    for (let tx = 0; tx < GRID; tx++) {
      tiles[h * GRID + tx] = ROAD;
      tiles[(h + 1) * GRID + tx] = ROAD;
    }
  }

  // blocks between roads (including edge strips)
  const xSegs = segments(vRoads);
  const ySegs = segments(hRoads);
  for (const xs of xSegs) {
    for (const ys of ySegs) {
      fillBlock(tiles, rng, xs, ys, buildings, trees);
    }
  }

  // closed world: outer ring is always solid
  for (let i = 0; i < GRID; i++) {
    tiles[i] = BUILDING;
    tiles[(GRID - 1) * GRID + i] = BUILDING;
    tiles[i * GRID] = BUILDING;
    tiles[i * GRID + GRID - 1] = BUILDING;
  }

  return { tiles, vRoads, hRoads, buildings, trees };
}

function segments(lines: number[]): Rect[] {
  // 1D segments between 2-wide roads, returned as {x: start, w: len}
  const segs: { x: number; w: number }[] = [];
  let start = 0;
  for (const l of lines) {
    if (l - start > 0) segs.push({ x: start, w: l - start });
    start = l + 2;
  }
  if (GRID - start > 0) segs.push({ x: start, w: GRID - start });
  return segs.map((s) => ({ x: s.x, y: 0, w: s.w, h: 0 }));
}

function fillBlock(
  tiles: Uint8Array,
  rng: Rng,
  xs: Rect,
  ys: Rect,
  buildings: Building[],
  trees: Tree[],
): void {
  const bx = xs.x;
  const by = ys.x;
  const bw = xs.w;
  const bh = ys.w;
  const isEdge = bx === 0 || by === 0 || bx + bw === GRID || by + bh === GRID;

  // sidewalk perimeter; interiors default to walkable concrete (alleys/courtyards)
  for (let y = by; y < by + bh; y++) {
    for (let x = bx; x < bx + bw; x++) {
      tiles[y * GRID + x] = SIDEWALK;
    }
  }

  const ix = bx + 1;
  const iy = by + 1;
  const iw = bw - 2;
  const ih = bh - 2;
  if (iw < 2 || ih < 2) return;

  if (!isEdge && rng() < 0.18) {
    // park
    for (let y = iy; y < iy + ih; y++) {
      for (let x = ix; x < ix + iw; x++) {
        tiles[y * GRID + x] = GRASS;
      }
    }
    const n = 3 + Math.floor(rng() * 5);
    for (let i = 0; i < n; i++) {
      trees.push({
        x: (ix + 0.5 + rng() * (iw - 1)) * TILE,
        y: (iy + 0.5 + rng() * (ih - 1)) * TILE,
        r: 18 + rng() * 14,
      });
    }
    return;
  }

  const rects: Rect[] = [];
  splitRects({ x: ix, y: iy, w: iw, h: ih }, rng, rects);
  for (const r of rects) {
    // random inset leaves walkable alleys, keep at least 2x2 solid
    const insetX = r.w > 3 && rng() < 0.4 ? 1 : 0;
    const insetY = r.h > 3 && rng() < 0.4 ? 1 : 0;
    const fx = r.x + insetX;
    const fy = r.y + insetY;
    const fw = r.w - insetX * (rng() < 0.5 ? 2 : 1);
    const fh = r.h - insetY * (rng() < 0.5 ? 2 : 1);
    if (fw < 2 || fh < 2) continue;
    for (let y = fy; y < fy + fh; y++) {
      for (let x = fx; x < fx + fw; x++) {
        tiles[y * GRID + x] = BUILDING;
      }
    }
    const [wall, roof] = pick(rng, BUILDING_PALETTE);
    buildings.push({
      x: fx * TILE,
      y: fy * TILE,
      w: fw * TILE,
      h: fh * TILE,
      color: wall,
      roof,
      lift: 0.55 + rng() * 0.9,
    });
  }
}

/** Random tile center of the given type, for spawning. */
export function randomTileOfType(
  city: City,
  rng: Rng,
  type: number,
  tries = 200,
): { x: number; y: number } | null {
  for (let i = 0; i < tries; i++) {
    const tx = Math.floor(rng() * GRID);
    const ty = Math.floor(rng() * GRID);
    if (tileAt(city, tx, ty) === type) {
      return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
    }
  }
  return null;
}
