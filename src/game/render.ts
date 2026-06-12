import { GRID, TILE, WORLD } from './constants';
import { GRASS, ROAD, SIDEWALK, type City } from './city';
import type { Car, GameState, Ped } from './types';

const MINIMAP_SIZE = 168;

function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function createGround(city: City): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = WORLD;
  c.height = WORLD;
  const ctx = c.getContext('2d')!;

  for (let ty = 0; ty < GRID; ty++) {
    for (let tx = 0; tx < GRID; tx++) {
      const t = city.tiles[ty * GRID + tx];
      const v = hash2(tx, ty) * 14 - 7;
      let base: [number, number, number];
      if (t === ROAD) base = [38 + v, 38 + v, 43 + v];
      else if (t === SIDEWALK) base = [70 + v, 70 + v, 77 + v];
      else if (t === GRASS) base = [40 + v, 70 + v, 44 + v];
      else base = [24 + v * 0.5, 24 + v * 0.5, 30 + v * 0.5];
      ctx.fillStyle = `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`;
      ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);

      if (t === SIDEWALK) {
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tx * TILE + 0.5, ty * TILE + 0.5, TILE - 1, TILE - 1);
      } else if (t === GRASS) {
        ctx.fillStyle = 'rgba(20, 46, 22, 0.5)';
        for (let i = 0; i < 5; i++) {
          const sx = tx * TILE + hash2(tx * 7 + i, ty) * TILE;
          const sy = ty * TILE + hash2(tx, ty * 11 + i) * TILE;
          ctx.fillRect(sx, sy, 3, 3);
        }
      }
    }
  }

  // lane markings
  ctx.strokeStyle = 'rgba(216, 200, 140, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 26]);
  for (const v of city.vRoads) {
    ctx.beginPath();
    ctx.moveTo((v + 1) * TILE, 0);
    ctx.lineTo((v + 1) * TILE, WORLD);
    ctx.stroke();
  }
  for (const h of city.hRoads) {
    ctx.beginPath();
    ctx.moveTo(0, (h + 1) * TILE);
    ctx.lineTo(WORLD, (h + 1) * TILE);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  return c;
}

export function createMinimap(city: City): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = MINIMAP_SIZE;
  c.height = MINIMAP_SIZE;
  const ctx = c.getContext('2d')!;
  const s = MINIMAP_SIZE / GRID;
  for (let ty = 0; ty < GRID; ty++) {
    for (let tx = 0; tx < GRID; tx++) {
      const t = city.tiles[ty * GRID + tx];
      ctx.fillStyle =
        t === ROAD ? '#8f97a3' : t === SIDEWALK ? '#3c3c44' : t === GRASS ? '#2e5031' : '#1d1d25';
      ctx.fillRect(tx * s, ty * s, s + 0.5, s + 0.5);
    }
  }
  return c;
}

function drawCar(ctx: CanvasRenderingContext2D, car: Car, t: number): void {
  const hl = car.len / 2;
  const hw = car.width / 2;

  ctx.save();
  ctx.translate(car.x + 4, car.y + 6);
  ctx.rotate(car.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, car.len, car.width, 5);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);

  ctx.fillStyle = car.wrecked ? '#1f1d1c' : car.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, car.len, car.width, 5);
  ctx.fill();
  ctx.stroke();

  if (!car.wrecked) {
    // cabin + windows
    ctx.fillStyle = 'rgba(16, 22, 30, 0.85)';
    ctx.beginPath();
    ctx.roundRect(-hl * 0.45, -hw + 3, car.len * 0.42, car.width - 6, 3);
    ctx.fill();
    // windshield
    ctx.fillStyle = 'rgba(120, 160, 190, 0.5)';
    ctx.fillRect(hl * 0.05, -hw + 3.5, 4, car.width - 7);
    // headlights & taillights
    ctx.fillStyle = '#ffe9a3';
    ctx.fillRect(hl - 3, -hw + 2, 3, 4);
    ctx.fillRect(hl - 3, hw - 6, 3, 4);
    ctx.fillStyle = '#c22';
    ctx.fillRect(-hl, -hw + 2, 2.5, 4);
    ctx.fillRect(-hl, hw - 6, 2.5, 4);

    if (car.kind === 'police') {
      ctx.fillStyle = '#15151c';
      ctx.fillRect(-hl * 0.1, -hw, car.len * 0.22, car.width); // dark stripe
      const phase = Math.floor(t * 7) % 2 === 0;
      ctx.fillStyle = phase ? '#3c6cff' : '#ff3c3c';
      ctx.fillRect(-3, -4.5, 6, 4);
      ctx.fillStyle = phase ? '#ff3c3c' : '#3c6cff';
      ctx.fillRect(-3, 0.5, 6, 4);
      if (car.cop) {
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = phase ? '#3c6cff' : '#ff3c3c';
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else if (car.kind === 'taxi') {
      ctx.fillStyle = '#15151c';
      ctx.fillRect(-4, -3.5, 8, 7);
      ctx.fillStyle = '#ffd23d';
      ctx.fillRect(-2.5, -2, 5, 4);
    }
  } else {
    ctx.strokeStyle = 'rgba(80,70,60,0.6)';
    ctx.beginPath();
    ctx.moveTo(-hl * 0.5, -hw * 0.5);
    ctx.lineTo(hl * 0.4, hw * 0.4);
    ctx.moveTo(-hl * 0.4, hw * 0.5);
    ctx.lineTo(hl * 0.5, -hw * 0.4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPed(ctx: CanvasRenderingContext2D, ped: Ped): void {
  if (ped.state === 'dead') {
    ctx.save();
    ctx.translate(ped.x, ped.y);
    ctx.rotate(ped.angle);
    ctx.fillStyle = ped.shirt;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#caa183';
    ctx.beginPath();
    ctx.arc(10, 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(ped.x + 2, ped.y + 3);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(ped.x, ped.y);
  ctx.rotate(ped.angle);
  // shoulders/torso
  ctx.fillStyle = ped.shirt;
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  if (ped.cop) {
    // gun arms
    ctx.strokeStyle = '#1a1a20';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(2, -3);
    ctx.lineTo(11, 0);
    ctx.lineTo(2, 3);
    ctx.stroke();
  }
  // head
  ctx.fillStyle = ped.cop ? '#26356b' : '#caa183';
  ctx.beginPath();
  ctx.arc(1.5, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  if (ped.cop) {
    ctx.fillStyle = '#ffd23d';
    ctx.fillRect(0.5, -1, 2, 2);
  }
  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, s: GameState): void {
  const pl = s.player;
  ctx.save();
  ctx.translate(pl.x + 2, pl.y + 3);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(pl.x, pl.y);
  ctx.rotate(pl.angle);
  // gun arms
  ctx.strokeStyle = '#15151a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(2, -3.5);
  ctx.lineTo(12, 0);
  ctx.lineTo(2, 3.5);
  ctx.stroke();
  // leather jacket
  ctx.fillStyle = '#23232a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 6, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e3ded2';
  ctx.beginPath();
  ctx.ellipse(1, 0, 3.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#caa183';
  ctx.beginPath();
  ctx.arc(1.5, 0, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d2c1e'; // hair
  ctx.beginPath();
  ctx.arc(0.4, 0, 3.2, Math.PI * 0.4, Math.PI * 1.6);
  ctx.fill();
  ctx.restore();
}

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  ground: HTMLCanvasElement,
  minimap: HTMLCanvasElement,
  cssW: number,
  cssH: number,
  dpr: number,
): void {
  const cam = s.camera;
  const zoom = cam.zoom;
  const shakeX = (Math.random() - 0.5) * cam.shake;
  const shakeY = (Math.random() - 0.5) * cam.shake;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0b0b0f';
  ctx.fillRect(0, 0, cssW, cssH);

  ctx.setTransform(
    dpr * zoom,
    0,
    0,
    dpr * zoom,
    dpr * (cssW / 2 - cam.x * zoom + shakeX),
    dpr * (cssH / 2 - cam.y * zoom + shakeY),
  );

  const viewL = cam.x - cssW / 2 / zoom - 40;
  const viewT = cam.y - cssH / 2 / zoom - 40;
  const viewR = cam.x + cssW / 2 / zoom + 40;
  const viewB = cam.y + cssH / 2 / zoom + 40;

  // ground (only the visible slice)
  const gx = Math.max(0, viewL);
  const gy = Math.max(0, viewT);
  const gw = Math.min(WORLD, viewR) - gx;
  const gh = Math.min(WORLD, viewB) - gy;
  if (gw > 0 && gh > 0) ctx.drawImage(ground, gx, gy, gw, gh, gx, gy, gw, gh);

  // decals
  for (const d of s.decals) {
    if (d.x < viewL || d.x > viewR || d.y < viewT || d.y > viewB) continue;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.r, d.r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // pickups
  for (const pk of s.pickups) {
    if (pk.taken || pk.x < viewL || pk.x > viewR || pk.y < viewT || pk.y > viewB) continue;
    const bob = Math.sin(s.t * 4 + pk.x) * 1.5;
    if (pk.kind === 'cash') {
      ctx.fillStyle = '#1f7a36';
      ctx.beginPath();
      ctx.roundRect(pk.x - 8, pk.y - 5 + bob, 16, 10, 2);
      ctx.fill();
      ctx.strokeStyle = '#7ddb96';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pk.x - 5.5, pk.y - 2.5 + bob, 11, 5);
    } else {
      ctx.fillStyle = '#e8e9ee';
      ctx.beginPath();
      ctx.roundRect(pk.x - 8, pk.y - 8 + bob, 16, 16, 3);
      ctx.fill();
      ctx.fillStyle = '#d33636';
      ctx.fillRect(pk.x - 6, pk.y - 2 + bob, 12, 4);
      ctx.fillRect(pk.x - 2, pk.y - 6 + bob, 4, 12);
    }
  }

  // dead first, then live peds
  for (const p of s.peds) if (p.state === 'dead') drawPed(ctx, p);

  for (const car of s.cars) {
    if (car.x < viewL - 60 || car.x > viewR + 60 || car.y < viewT - 60 || car.y > viewB + 60) continue;
    drawCar(ctx, car, s.t);
  }

  for (const p of s.peds) {
    if (p.state === 'dead' || p.x < viewL || p.x > viewR || p.y < viewT || p.y > viewB) continue;
    drawPed(ctx, p);
  }

  if (s.player.carId === null && s.mode !== 'title') drawPlayer(ctx, s);

  // bullets
  ctx.strokeStyle = '#ffe9a3';
  ctx.lineWidth = 2;
  for (const b of s.bullets) {
    ctx.globalAlpha = Math.min(1, b.life * 4);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - b.vx * 0.016, b.y - b.vy * 0.016);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // particles
  for (const p of s.particles) {
    const k = p.life / p.maxLife;
    ctx.globalAlpha = p.kind === 'flash' ? k : Math.min(1, k * 1.5);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.kind === 'fire' ? k : 1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // trees (slight parallax, drawn over cars)
  for (const tr of s.city.trees) {
    if (tr.x < viewL - 80 || tr.x > viewR + 80 || tr.y < viewT - 80 || tr.y > viewB + 80) continue;
    const ox = (tr.x - cam.x) * 0.07;
    const oy = (tr.y - cam.y) * 0.07;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.arc(tr.x + 5, tr.y + 6, tr.r * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c5230';
    ctx.beginPath();
    ctx.arc(tr.x + ox, tr.y + oy, tr.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a6a3e';
    ctx.beginPath();
    ctx.arc(tr.x + ox - tr.r * 0.2, tr.y + oy - tr.r * 0.2, tr.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // buildings with pseudo-3D parallax roofs (occlude everything beneath)
  for (const b of s.city.buildings) {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    if (cx < viewL - 400 || cx > viewR + 400 || cy < viewT - 400 || cy > viewB + 400) continue;
    const k = 0.14 * b.lift;
    const ox = (cx - cam.x) * k;
    const oy = (cy - cam.y) * k;

    const corners = [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x + b.w, b.y + b.h],
      [b.x, b.y + b.h],
    ];
    for (let i = 0; i < 4; i++) {
      const [x1, y1] = corners[i];
      const [x2, y2] = corners[(i + 1) % 4];
      ctx.fillStyle = i % 2 === 0 ? shade(b.color, -18) : shade(b.color, -34);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2 + ox, y2 + oy);
      ctx.lineTo(x1 + ox, y1 + oy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = b.roof;
    ctx.fillRect(b.x + ox, b.y + oy, b.w, b.h);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x + ox, b.y + oy, b.w, b.h);
    // roof clutter
    const n = 1 + ((b.w * b.h) / 40000) | 0;
    for (let i = 0; i < n; i++) {
      const vx = b.x + ox + (hash2(b.x + i, b.y) * 0.7 + 0.15) * b.w;
      const vy = b.y + oy + (hash2(b.x, b.y + i) * 0.7 + 0.15) * b.h;
      ctx.fillStyle = shade(b.roof, -20);
      ctx.fillRect(vx, vy, 14, 14);
      ctx.fillStyle = shade(b.roof, 12);
      ctx.fillRect(vx + 2, vy + 2, 10, 10);
    }
  }

  // minimap (screen space)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const mmX = cssW - MINIMAP_SIZE - 16;
  const mmY = 16;
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = '#0b0b0f';
  ctx.fillRect(mmX - 3, mmY - 3, MINIMAP_SIZE + 6, MINIMAP_SIZE + 6);
  ctx.drawImage(minimap, mmX, mmY);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255, 210, 61, 0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(mmX - 3, mmY - 3, MINIMAP_SIZE + 6, MINIMAP_SIZE + 6);

  const toMm = (wx: number, wy: number) => [
    mmX + (wx / WORLD) * MINIMAP_SIZE,
    mmY + (wy / WORLD) * MINIMAP_SIZE,
  ];
  for (const c of s.cars) {
    if (!c.cop || c.wrecked) continue;
    const [x, y] = toMm(c.x, c.y);
    ctx.fillStyle = '#4c7dff';
    ctx.fillRect(x - 2, y - 2, 4, 4);
  }
  for (const p of s.peds) {
    if (!p.cop || p.state === 'dead') continue;
    const [x, y] = toMm(p.x, p.y);
    ctx.fillStyle = '#4c7dff';
    ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  }
  const pp = toMm(s.player.x, s.player.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(pp[0], pp[1], 3, 0, Math.PI * 2);
  ctx.fill();
}

const shadeCache = new Map<string, string>();
function shade(hex: string, amt: number): string {
  const key = hex + amt;
  const hit = shadeCache.get(key);
  if (hit) return hit;
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  const out = `rgb(${r},${g},${b})`;
  shadeCache.set(key, out);
  return out;
}
