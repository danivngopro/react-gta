import { BULLET_SPEED } from './constants';
import { dist2, resolveCircle } from './collide';
import { playerPos, spawnPoliceCar } from './cars';
import { spawnPed } from './peds';
import type { GameState } from './types';

const COP_RADIUS = 7;

export function ensurePolice(s: GameState): void {
  const stars = s.wanted.stars;
  if (stars === 0) {
    // call off the manhunt
    s.peds = s.peds.filter((p) => !p.cop || p.state === 'dead');
    return;
  }
  let footCops = 0;
  let copCars = 0;
  for (const p of s.peds) if (p.cop && p.state !== 'dead') footCops++;
  for (const c of s.cars) if (c.cop && !c.wrecked) copCars++;

  if (footCops < stars * 2) {
    const a = s.rng() * Math.PI * 2;
    const d = 420 + s.rng() * 320;
    const x = s.player.x + Math.cos(a) * d;
    const y = s.player.y + Math.sin(a) * d;
    const fixed = resolveCircle(s.city, x, y, COP_RADIUS);
    spawnPed(s, true, fixed.x, fixed.y);
  }
  if (copCars < Math.max(0, stars - 1)) {
    spawnPoliceCar(s);
  }
}

export function updateFootCops(s: GameState, dt: number): void {
  const target = playerPos(s);
  for (const p of s.peds) {
    if (!p.cop || p.state === 'dead') continue;
    if (s.wanted.stars === 0) continue;
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.hypot(dx, dy);
    p.angle = Math.atan2(dy, dx);
    p.shootCd -= dt;

    if (d > 230) {
      const speed = 135;
      p.x += (dx / d) * speed * dt;
      p.y += (dy / d) * speed * dt;
      const fixed = resolveCircle(s.city, p.x, p.y, COP_RADIUS);
      p.x = fixed.x;
      p.y = fixed.y;
    } else if (p.shootCd <= 0 && s.mode === 'play') {
      p.shootCd = Math.max(0.55, 1.15 - s.wanted.stars * 0.1);
      const spread = (s.rng() - 0.5) * 0.22;
      const a = p.angle + spread;
      s.bullets.push({
        x: p.x + Math.cos(a) * 12,
        y: p.y + Math.sin(a) * 12,
        vx: Math.cos(a) * BULLET_SPEED,
        vy: Math.sin(a) * BULLET_SPEED,
        life: 0.5,
        fromCop: true,
        dmg: 7,
      });
      s.sfx.copShoot();
    }
  }
  // cull cops that fell far behind
  if (s.wanted.stars > 0) {
    s.peds = s.peds.filter(
      (p) => !p.cop || p.state === 'dead' || dist2(p.x, p.y, target.x, target.y) < 1400 * 1400,
    );
  }
}
