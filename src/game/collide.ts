import { TILE } from './constants';
import { isSolidTile, type City } from './city';

/** Push a circle out of solid tiles. Returns corrected position. */
export function resolveCircle(
  city: City,
  x: number,
  y: number,
  r: number,
): { x: number; y: number } {
  const minTx = Math.floor((x - r) / TILE);
  const maxTx = Math.floor((x + r) / TILE);
  const minTy = Math.floor((y - r) / TILE);
  const maxTy = Math.floor((y + r) / TILE);
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!isSolidTile(city, tx, ty)) continue;
      const cx = Math.max(tx * TILE, Math.min(x, (tx + 1) * TILE));
      const cy = Math.max(ty * TILE, Math.min(y, (ty + 1) * TILE));
      const dx = x - cx;
      const dy = y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        x = cx + (dx / d) * r;
        y = cy + (dy / d) * r;
      } else {
        // center inside tile: push out the nearest face
        const left = x - tx * TILE;
        const right = (tx + 1) * TILE - x;
        const top = y - ty * TILE;
        const bottom = (ty + 1) * TILE - y;
        const m = Math.min(left, right, top, bottom);
        if (m === left) x = tx * TILE - r;
        else if (m === right) x = (tx + 1) * TILE + r;
        else if (m === top) y = ty * TILE - r;
        else y = (ty + 1) * TILE + r;
      }
    }
  }
  return { x, y };
}

export function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
