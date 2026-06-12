import { isSolidAt } from './city';
import { dist2 } from './collide';
import { burst, sparks } from './particles';
import { carRadius, damageCar } from './cars';
import { killPed } from './peds';
import type { Bullet, GameState } from './types';

const PED_HIT_R = 9;
const PLAYER_HIT_R = 10;

function bulletHit(s: GameState, b: Bullet): boolean {
  if (isSolidAt(s.city, b.x, b.y)) {
    sparks(s, b.x, b.y, 3);
    return true;
  }
  for (const p of s.peds) {
    if (p.state === 'dead') continue;
    if (b.fromCop && p.cop) continue; // no friendly fire between cops
    if (dist2(p.x, p.y, b.x, b.y) < PED_HIT_R * PED_HIT_R) {
      p.hp -= b.dmg * 3;
      burst(s, b.x, b.y, 4, 'blood', '#8e1414', 90, 0.4, 2.5);
      if (p.hp <= 0) killPed(s, p, !b.fromCop);
      return true;
    }
  }
  if (b.fromCop && s.player.carId === null && s.mode === 'play') {
    if (dist2(s.player.x, s.player.y, b.x, b.y) < PLAYER_HIT_R * PLAYER_HIT_R) {
      s.player.hp -= b.dmg;
      burst(s, b.x, b.y, 4, 'blood', '#8e1414', 90, 0.4, 2.5);
      s.sfx.hit();
      return true;
    }
  }
  for (const c of s.cars) {
    if (c.wrecked) continue;
    const r = carRadius(c);
    if (dist2(c.x, c.y, b.x, b.y) < r * r) {
      damageCar(s, c, b.dmg);
      sparks(s, b.x, b.y, 4);
      if (!b.fromCop && c.id !== s.player.carId) c.traffic = null;
      if (b.fromCop && c.id === s.player.carId) s.sfx.hit();
      return true;
    }
  }
  return false;
}

export function updateBullets(s: GameState, dt: number): void {
  const out: Bullet[] = [];
  for (const b of s.bullets) {
    b.life -= dt;
    if (b.life <= 0) continue;
    let dead = false;
    // substep to avoid tunneling through thin targets
    for (let i = 0; i < 2; i++) {
      b.x += b.vx * dt * 0.5;
      b.y += b.vy * dt * 0.5;
      if (bulletHit(s, b)) {
        dead = true;
        break;
      }
    }
    if (!dead) out.push(b);
  }
  s.bullets = out;
}
