import {
  BULLET_LIFE,
  BULLET_SPEED,
  PISTOL_COOLDOWN,
  PLAYER_RADIUS,
  SPRINT_SPEED,
  WALK_SPEED,
} from './constants';
import { dist2, resolveCircle } from './collide';
import { applyCarPhysics, carRadius, carSpeed, normAngle } from './cars';
import { alertPeds } from './peds';
import { blood, spawnParticle } from './particles';
import type { GameState } from './types';
import type { Input } from './input';

export function updatePlayer(
  s: GameState,
  input: Input,
  worldMouse: { x: number; y: number },
  dt: number,
): void {
  const pl = s.player;
  pl.fireCd -= dt;
  s.prompt = '';

  if (pl.carId !== null) {
    driveCar(s, input, dt);
  } else {
    onFoot(s, input, worldMouse, dt);
  }

  // shooting works on foot and as a drive-by
  if (input.mouseDown && pl.fireCd <= 0 && s.mode === 'play') {
    pl.fireCd = PISTOL_COOLDOWN;
    const a = pl.carId === null ? pl.angle : Math.atan2(worldMouse.y - pl.y, worldMouse.x - pl.x);
    s.bullets.push({
      x: pl.x + Math.cos(a) * 14,
      y: pl.y + Math.sin(a) * 14,
      vx: Math.cos(a) * BULLET_SPEED,
      vy: Math.sin(a) * BULLET_SPEED,
      life: BULLET_LIFE,
      fromCop: false,
      dmg: 12,
    });
    spawnParticle(s, {
      x: pl.x + Math.cos(a) * 18,
      y: pl.y + Math.sin(a) * 18,
      vx: 0,
      vy: 0,
      life: 0.06,
      maxLife: 0.06,
      size: 9,
      color: '#ffe9a3',
      kind: 'flash',
    });
    s.sfx.shoot();
    alertPeds(s, pl.x, pl.y);
  }

  if (pl.hp <= 0 && s.mode === 'play') {
    s.mode = 'dead';
    pl.hp = 0;
    if (pl.carId === null) blood(s, pl.x, pl.y, 18);
    s.sfx.engineStop();
    s.sfx.wasted();
  }
}

function driveCar(s: GameState, input: Input, dt: number): void {
  const pl = s.player;
  const car = s.cars.find((c) => c.id === pl.carId);
  if (!car || car.wrecked) {
    pl.carId = null;
    s.sfx.engineStop();
    return;
  }
  const up = input.key('w') || input.key('arrowup');
  const down = input.key('s') || input.key('arrowdown');
  const left = input.key('a') || input.key('arrowleft');
  const right = input.key('d') || input.key('arrowright');
  applyCarPhysics(
    s,
    car,
    {
      throttle: (up ? 1 : 0) + (down ? -1 : 0),
      steer: (right ? 1 : 0) + (left ? -1 : 0),
      handbrake: input.key(' '),
    },
    dt,
  );
  pl.x = car.x;
  pl.y = car.y;
  pl.angle = car.angle;
  s.sfx.engineUpdate(carSpeed(car));

  if (carSpeed(car) > 330) alertPeds(s, car.x, car.y, 200);

  if (input.justPressed('e')) {
    exitCar(s, car.angle);
  }
}

function exitCar(s: GameState, carAngle: number): void {
  const pl = s.player;
  const car = s.cars.find((c) => c.id === pl.carId);
  pl.carId = null;
  s.sfx.engineStop();
  if (!car) return;
  car.vx *= 0.2;
  car.vy *= 0.2;
  for (const side of [1, -1]) {
    const a = carAngle + (Math.PI / 2) * side;
    const x = car.x + Math.cos(a) * (car.width / 2 + 16);
    const y = car.y + Math.sin(a) * (car.width / 2 + 16);
    const fixed = resolveCircle(s.city, x, y, PLAYER_RADIUS);
    if (dist2(fixed.x, fixed.y, x, y) < 4) {
      pl.x = fixed.x;
      pl.y = fixed.y;
      return;
    }
  }
  pl.x = car.x;
  pl.y = car.y - car.width - 18;
}

function onFoot(
  s: GameState,
  input: Input,
  worldMouse: { x: number; y: number },
  dt: number,
): void {
  const pl = s.player;
  let mx = 0;
  let my = 0;
  if (input.key('w') || input.key('arrowup')) my -= 1;
  if (input.key('s') || input.key('arrowdown')) my += 1;
  if (input.key('a') || input.key('arrowleft')) mx -= 1;
  if (input.key('d') || input.key('arrowright')) mx += 1;
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    const speed = input.key('shift') ? SPRINT_SPEED : WALK_SPEED;
    pl.x += (mx / len) * speed * dt;
    pl.y += (my / len) * speed * dt;
  }
  const fixed = resolveCircle(s.city, pl.x, pl.y, PLAYER_RADIUS);
  pl.x = fixed.x;
  pl.y = fixed.y;
  pl.angle = Math.atan2(worldMouse.y - pl.y, worldMouse.x - pl.x);

  // getting clipped by cars
  for (const car of s.cars) {
    const sp = carSpeed(car);
    const r = carRadius(car) + PLAYER_RADIUS;
    if (sp > 80 && s.t - pl.lastHitT > 0.7 && dist2(car.x, car.y, pl.x, pl.y) < r * r) {
      pl.lastHitT = s.t;
      pl.hp -= Math.min(60, sp * 0.13);
      pl.x += (car.vx / sp) * 26;
      pl.y += (car.vy / sp) * 26;
      blood(s, pl.x, pl.y, 5);
      s.sfx.hit();
    }
  }

  // nearest enterable car
  let best = null as { id: number; d: number } | null;
  for (const car of s.cars) {
    if (car.wrecked) continue;
    const d = dist2(car.x, car.y, pl.x, pl.y);
    if (d < 75 * 75 && (!best || d < best.d)) best = { id: car.id, d };
  }
  if (best) {
    s.prompt = 'PRESS E TO JACK THE CAR';
    if (input.justPressed('e')) {
      const car = s.cars.find((c) => c.id === best!.id)!;
      pl.carId = car.id;
      car.traffic = null;
      car.cop = null;
      const da = normAngle(car.angle); // keep car angle, snap player
      pl.angle = da;
      s.sfx.engineStart();
    }
  }

  // pickups
  for (const pk of s.pickups) {
    if (pk.taken) continue;
    if (dist2(pk.x, pk.y, pl.x, pl.y) < 22 * 22) {
      pk.taken = true;
      if (pk.kind === 'cash') s.money += 100;
      else pl.hp = Math.min(100, pl.hp + 40);
      s.sfx.pickup();
    }
  }
}
