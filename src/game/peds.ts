import { GRID, PED_COUNT, TILE } from './constants';
import { GRASS, SIDEWALK, tileAt } from './city';
import { dist2, resolveCircle } from './collide';
import { blood } from './particles';
import { reportCrime } from './wanted';
import { carRadius, carSpeed } from './cars';
import { pick } from './rng';
import type { GameState, Ped } from './types';

const SHIRTS = ['#b04a3a', '#3a6fb0', '#b09a3a', '#6a4a8a', '#4a8a5a', '#c8c2b4', '#777d88'];
const PED_RADIUS = 7;
const CORPSE_TTL = 25;

export function spawnPed(s: GameState, cop: boolean, x: number, y: number): Ped {
  const ped: Ped = {
    id: s.nextId++,
    x,
    y,
    angle: s.rng() * Math.PI * 2,
    state: 'walk',
    speed: 55 + s.rng() * 30,
    target: null,
    hp: cop ? 40 : 25,
    cop,
    shootCd: 0,
    deadT: 0,
    shirt: cop ? '#26356b' : pick(s.rng, SHIRTS),
  };
  s.peds.push(ped);
  return ped;
}

function randomWalkableNear(s: GameState, x: number, y: number, range: number): { x: number; y: number } | null {
  for (let i = 0; i < 30; i++) {
    const tx = Math.floor(x / TILE) + Math.floor((s.rng() - 0.5) * range * 2);
    const ty = Math.floor(y / TILE) + Math.floor((s.rng() - 0.5) * range * 2);
    if (tx < 1 || ty < 1 || tx >= GRID - 1 || ty >= GRID - 1) continue;
    const t = tileAt(s.city, tx, ty);
    if (t === SIDEWALK || t === GRASS) {
      return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
    }
  }
  return null;
}

export function ensurePeds(s: GameState): void {
  let alive = 0;
  for (const p of s.peds) if (!p.cop && p.state !== 'dead') alive++;
  if (alive < PED_COUNT) {
    const spot = randomWalkableNear(s, s.player.x + (s.rng() - 0.5) * 1600, s.player.y + (s.rng() - 0.5) * 1600, 6);
    if (spot && dist2(spot.x, spot.y, s.player.x, s.player.y) > 550 * 550) {
      spawnPed(s, false, spot.x, spot.y);
    }
  }
  s.peds = s.peds.filter((p) => {
    if (p.state === 'dead' && s.t - p.deadT > CORPSE_TTL) return false;
    return dist2(p.x, p.y, s.player.x, s.player.y) < 2200 * 2200;
  });
}

export function killPed(s: GameState, ped: Ped, byPlayer: boolean): void {
  if (ped.state === 'dead') return;
  ped.state = 'dead';
  ped.deadT = s.t;
  blood(s, ped.x, ped.y);
  s.sfx.hit();
  if (byPlayer) {
    reportCrime(s.wanted, ped.cop ? 2 : 1, s.t);
    s.money += ped.cop ? 50 : 10;
  }
}

/** Make nearby civilians run from a scare point (gunshot, explosion, screeching car). */
export function alertPeds(s: GameState, x: number, y: number, radius = 320): void {
  for (const p of s.peds) {
    if (p.cop || p.state === 'dead') continue;
    if (dist2(p.x, p.y, x, y) < radius * radius) {
      p.state = 'flee';
      const a = Math.atan2(p.y - y, p.x - x);
      p.target = { x: p.x + Math.cos(a) * 400, y: p.y + Math.sin(a) * 400 };
    }
  }
}

export function updatePeds(s: GameState, dt: number): void {
  for (const p of s.peds) {
    if (p.state === 'dead' || p.cop) continue; // cops driven in police.ts

    // flee from fast cars bearing down
    for (const car of s.cars) {
      if (carSpeed(car) > 160 && dist2(car.x, car.y, p.x, p.y) < 130 * 130) {
        p.state = 'flee';
        const a = Math.atan2(p.y - car.y, p.x - car.x);
        p.target = { x: p.x + Math.cos(a) * 300, y: p.y + Math.sin(a) * 300 };
        break;
      }
    }

    if (!p.target) {
      p.target = randomWalkableNear(s, p.x, p.y, 7);
      if (!p.target) continue;
    }
    const dx = p.target.x - p.x;
    const dy = p.target.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 12) {
      p.target = null;
      if (p.state === 'flee' && s.rng() < 0.5) p.state = 'walk';
      continue;
    }
    const speed = p.state === 'flee' ? 195 : p.speed;
    p.angle = Math.atan2(dy, dx);
    p.x += (dx / d) * speed * dt;
    p.y += (dy / d) * speed * dt;
    const fixed = resolveCircle(s.city, p.x, p.y, PED_RADIUS);
    if (fixed.x !== p.x || fixed.y !== p.y) {
      p.x = fixed.x;
      p.y = fixed.y;
      if (s.rng() < 0.1) p.target = null; // pick a new path when bumping walls
    }
  }

  // run-overs
  for (const car of s.cars) {
    const sp = carSpeed(car);
    if (sp < 90) continue;
    const r = carRadius(car) + 8;
    for (const p of s.peds) {
      if (p.state !== 'dead' && dist2(p.x, p.y, car.x, car.y) < r * r) {
        killPed(s, p, car.id === s.player.carId);
        if (car.id === s.player.carId) s.money += 10; // bonus on top of kill reward
      }
    }
  }
}
