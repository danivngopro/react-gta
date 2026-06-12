import {
  CAR_ACCEL,
  CAR_BRAKE,
  CAR_DRAG,
  CAR_GRIP,
  CAR_GRIP_HANDBRAKE,
  CAR_MAX_REVERSE,
  CAR_MAX_SPEED,
  CAR_TURN_RATE,
  EXPLOSION_RADIUS,
  TILE,
  TRAFFIC_COUNT,
  TRAFFIC_SPEED,
} from './constants';
import { isSolidAt, laneDirsAt, ROAD, tileAt } from './city';
import { dist2 } from './collide';
import { explosionFx, smokePuff, sparks } from './particles';
import { reportCrime } from './wanted';
import { killPed } from './peds';
import { pick } from './rng';
import type { Car, CarKind, GameState } from './types';

export interface CarControls {
  throttle: number; // -1..1
  steer: number; // -1..1
  handbrake: boolean;
}

const FREE: CarControls = { throttle: 0, steer: 0, handbrake: false };

const KINDS: { kind: CarKind; len: number; width: number; colors: string[] }[] = [
  { kind: 'sedan', len: 42, width: 20, colors: ['#9c2b2b', '#2b5d9c', '#7a7d85', '#3e7a4a', '#8a6fae'] },
  { kind: 'taxi', len: 42, width: 20, colors: ['#e0a81c'] },
  { kind: 'sport', len: 38, width: 18, colors: ['#d33636', '#e0e0e6', '#2bb3a3'] },
  { kind: 'van', len: 50, width: 23, colors: ['#6d6f76', '#9a8c6c', '#46606e'] },
];

export function carRadius(car: Car): number {
  return car.len * 0.36;
}

export function normAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function carSpeed(car: Car): number {
  return Math.hypot(car.vx, car.vy);
}

function makeCar(s: GameState, x: number, y: number, angle: number, police: boolean): Car {
  const def = police
    ? { kind: 'police' as CarKind, len: 44, width: 20, colors: ['#e8e9ee'] }
    : pick(s.rng, KINDS);
  return {
    id: s.nextId++,
    kind: def.kind,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    len: def.len,
    width: def.width,
    color: pick(s.rng, def.colors),
    hp: 100,
    wrecked: false,
    traffic: null,
    cop: null,
    smokeT: 0,
  };
}

function randomRoadPointNear(
  s: GameState,
  x: number,
  y: number,
  minD: number,
  maxD: number,
): { x: number; y: number; tx: number; ty: number } | null {
  for (let i = 0; i < 50; i++) {
    const a = s.rng() * Math.PI * 2;
    const d = minD + s.rng() * (maxD - minD);
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    if (tileAt(s.city, tx, ty) === ROAD && laneDirsAt(s.city, tx, ty).length > 0) {
      return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, tx, ty };
    }
  }
  return null;
}

export function spawnTrafficCar(s: GameState, minD: number, maxD: number): void {
  const p = randomRoadPointNear(s, s.player.x, s.player.y, minD, maxD);
  if (!p) return;
  for (const c of s.cars) {
    if (dist2(c.x, c.y, p.x, p.y) < 90 * 90) return;
  }
  const dir = pick(s.rng, laneDirsAt(s.city, p.tx, p.ty));
  const car = makeCar(s, p.x, p.y, Math.atan2(dir.y, dir.x), false);
  car.traffic = { dir, lastDecision: '' };
  s.cars.push(car);
}

export function spawnPoliceCar(s: GameState): void {
  const p = randomRoadPointNear(s, s.player.x, s.player.y, 500, 900);
  if (!p) return;
  const car = makeCar(s, p.x, p.y, Math.atan2(s.player.y - p.y, s.player.x - p.x), true);
  car.cop = { stuckTime: 0, reverseUntil: 0 };
  s.cars.push(car);
}

export function ensureTraffic(s: GameState): void {
  let alive = 0;
  for (const c of s.cars) if (c.traffic && !c.wrecked) alive++;
  if (alive < TRAFFIC_COUNT) spawnTrafficCar(s, 650, 1500);
  // despawn far-away cars (never the player's)
  s.cars = s.cars.filter((c) => {
    if (c.id === s.player.carId) return true;
    const far = dist2(c.x, c.y, s.player.x, s.player.y) > 2200 * 2200;
    return !far;
  });
}

function carHitsSolid(s: GameState, car: Car, x: number, y: number): boolean {
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  const hl = car.len / 2;
  const hw = car.width / 2;
  const pts = [
    [hl, hw],
    [hl, -hw],
    [-hl, hw],
    [-hl, -hw],
    [hl, 0],
    [-hl, 0],
  ];
  for (const [ox, oy] of pts) {
    if (isSolidAt(s.city, x + ox * cos - oy * sin, y + ox * sin + oy * cos)) return true;
  }
  return false;
}

export function damageCar(s: GameState, car: Car, dmg: number): void {
  if (car.wrecked) return;
  car.hp -= dmg;
  car.traffic = null; // driver bails / car becomes physical
  if (car.hp <= 0) explodeCar(s, car);
}

export function explodeCar(s: GameState, car: Car): void {
  if (car.wrecked) return;
  car.wrecked = true;
  car.cop = null;
  car.vx *= 0.3;
  car.vy *= 0.3;
  explosionFx(s, car.x, car.y);
  s.sfx.explosion();
  s.camera.shake = Math.min(22, s.camera.shake + 16);
  reportCrime(s.wanted, 1, s.t);

  for (const p of s.peds) {
    if (p.state !== 'dead' && dist2(p.x, p.y, car.x, car.y) < EXPLOSION_RADIUS * EXPLOSION_RADIUS) {
      killPed(s, p, true);
    }
  }
  const pd = Math.sqrt(dist2(s.player.x, s.player.y, car.x, car.y));
  if (pd < EXPLOSION_RADIUS * 1.1) {
    const dmg = 85 * (1 - pd / (EXPLOSION_RADIUS * 1.1));
    s.player.hp -= s.player.carId === car.id ? 100 : dmg;
  }
  for (const c of s.cars) {
    if (c !== car && !c.wrecked && dist2(c.x, c.y, car.x, car.y) < EXPLOSION_RADIUS * EXPLOSION_RADIUS) {
      damageCar(s, c, 60);
    }
  }
}

export function applyCarPhysics(s: GameState, car: Car, controls: CarControls, dt: number): void {
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);
  let speed = car.vx * fwdX + car.vy * fwdY;
  const maxSpeed = car.kind === 'sport' ? CAR_MAX_SPEED * 1.12 : CAR_MAX_SPEED;

  if (controls.throttle > 0) {
    const f = CAR_ACCEL * controls.throttle * Math.max(0, 1 - speed / maxSpeed);
    car.vx += fwdX * f * dt;
    car.vy += fwdY * f * dt;
  } else if (controls.throttle < 0) {
    if (speed > 15) {
      car.vx -= fwdX * CAR_BRAKE * dt;
      car.vy -= fwdY * CAR_BRAKE * dt;
    } else if (speed > -CAR_MAX_REVERSE) {
      car.vx += fwdX * CAR_ACCEL * 0.55 * controls.throttle * dt;
      car.vy += fwdY * CAR_ACCEL * 0.55 * controls.throttle * dt;
    }
  }

  // lateral grip (handbrake lowers it -> drift)
  const latX = -fwdY;
  const latY = fwdX;
  const latV = car.vx * latX + car.vy * latY;
  const grip = controls.handbrake ? CAR_GRIP_HANDBRAKE : CAR_GRIP;
  const k = Math.min(1, grip * dt);
  car.vx -= latX * latV * k;
  car.vy -= latY * latV * k;

  const drag = 1 / (1 + (CAR_DRAG + (controls.handbrake ? 1.4 : 0)) * dt);
  car.vx *= drag;
  car.vy *= drag;

  speed = car.vx * fwdX + car.vy * fwdY;
  const steerFactor = Math.max(-1, Math.min(1, speed / 150));
  car.angle += controls.steer * CAR_TURN_RATE * steerFactor * dt;

  moveCarWithCollision(s, car, dt);
}

function moveCarWithCollision(s: GameState, car: Car, dt: number): void {
  const nx = car.x + car.vx * dt;
  const ny = car.y + car.vy * dt;
  if (!carHitsSolid(s, car, nx, ny)) {
    car.x = nx;
    car.y = ny;
    return;
  }
  const impact = Math.hypot(car.vx, car.vy);
  if (!carHitsSolid(s, car, nx, car.y)) {
    car.x = nx;
    car.vy *= -0.25;
  } else if (!carHitsSolid(s, car, car.x, ny)) {
    car.y = ny;
    car.vx *= -0.25;
  } else {
    car.vx *= -0.3;
    car.vy *= -0.3;
  }
  if (impact > 130) {
    damageCar(s, car, impact * 0.05);
    sparks(s, car.x + Math.cos(car.angle) * car.len * 0.4, car.y + Math.sin(car.angle) * car.len * 0.4);
    s.sfx.crash(impact / CAR_MAX_SPEED);
  }
}

function updateTrafficCar(s: GameState, car: Car, dt: number): void {
  const t = car.traffic!;
  const d = t.dir;

  // brake for obstacles ahead
  const lookX = car.x + d.x * (car.len / 2 + 50);
  const lookY = car.y + d.y * (car.len / 2 + 50);
  let blocked = false;
  for (const o of s.cars) {
    if (o !== car && !o.wrecked && dist2(o.x, o.y, lookX, lookY) < 45 * 45) {
      blocked = true;
      break;
    }
  }
  if (!blocked && s.player.carId === null && dist2(s.player.x, s.player.y, lookX, lookY) < 40 * 40) {
    blocked = true;
  }
  if (!blocked) {
    for (const p of s.peds) {
      if (p.state !== 'dead' && dist2(p.x, p.y, lookX, lookY) < 42 * 42) {
        blocked = true;
        break;
      }
    }
  }
  if (blocked) {
    car.vx = 0;
    car.vy = 0;
    return;
  }

  const speed = TRAFFIC_SPEED;
  car.vx = d.x * speed;
  car.vy = d.y * speed;
  const beforeAxis = d.x !== 0 ? car.x : car.y;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  const afterAxis = d.x !== 0 ? car.x : car.y;

  const targetAngle = Math.atan2(d.y, d.x);
  const da = normAngle(targetAngle - car.angle);
  car.angle += Math.max(-7 * dt, Math.min(7 * dt, da));

  // decide at tile centers
  const tx = Math.floor(car.x / TILE);
  const ty = Math.floor(car.y / TILE);
  const center = d.x !== 0 ? (tx + 0.5) * TILE : (ty + 0.5) * TILE;
  const sign = d.x !== 0 ? d.x : d.y;
  const crossed = (beforeAxis - center) * sign < 0 && (afterAxis - center) * sign >= 0;
  const key = `${tx},${ty}`;
  if (!crossed || t.lastDecision === key) return;
  t.lastDecision = key;

  const straightOk =
    tileAt(s.city, tx + d.x, ty + d.y) === ROAD &&
    laneDirsAt(s.city, tx + d.x, ty + d.y).some((o) => o.x === d.x && o.y === d.y);
  const options: { x: number; y: number }[] = [];
  if (straightOk) {
    options.push(d, d, d); // prefer straight
  }
  for (const o of laneDirsAt(s.city, tx, ty)) {
    if ((o.x === d.x && o.y === d.y) || (o.x === -d.x && o.y === -d.y)) continue;
    if (
      tileAt(s.city, tx + o.x, ty + o.y) === ROAD &&
      laneDirsAt(s.city, tx + o.x, ty + o.y).some((q) => q.x === o.x && q.y === o.y)
    ) {
      options.push(o);
    }
  }
  if (options.length === 0) {
    car.traffic = null; // dead end: park
    car.vx = 0;
    car.vy = 0;
    return;
  }
  const chosen = pick(s.rng, options);
  if (chosen !== d) {
    car.x = (tx + 0.5) * TILE;
    car.y = (ty + 0.5) * TILE;
    t.dir = chosen;
  }
}

function updateCopCar(s: GameState, car: Car, dt: number): void {
  const cop = car.cop!;
  if (s.wanted.stars === 0) {
    car.cop = null;
    return;
  }
  const target = playerPos(s);
  const ta = Math.atan2(target.y - car.y, target.x - car.x);
  const da = normAngle(ta - car.angle);
  let steer = Math.max(-1, Math.min(1, da * 2.2));
  let throttle = Math.abs(da) < 1.3 ? 1 : 0.3;

  const speed = carSpeed(car);
  if (speed < 30) cop.stuckTime += dt;
  else cop.stuckTime = 0;
  if (cop.stuckTime > 1.3) {
    cop.reverseUntil = s.t + 0.9;
    cop.stuckTime = 0;
  }
  if (s.t < cop.reverseUntil) {
    throttle = -1;
    steer = -steer;
  }
  // don't endlessly circle when close to a stopped player
  if (dist2(car.x, car.y, target.x, target.y) < 70 * 70 && speed > 100) throttle = 0;

  applyCarPhysics(s, car, { throttle, steer, handbrake: false }, dt);
}

export function playerPos(s: GameState): { x: number; y: number } {
  if (s.player.carId !== null) {
    const c = s.cars.find((c) => c.id === s.player.carId);
    if (c) return { x: c.x, y: c.y };
  }
  return { x: s.player.x, y: s.player.y };
}

export function updateCars(s: GameState, dt: number): void {
  for (const car of s.cars) {
    if (car.wrecked) {
      car.vx *= 0.9;
      car.vy *= 0.9;
      car.x += car.vx * dt;
      car.y += car.vy * dt;
      car.smokeT -= dt;
      if (car.smokeT <= 0) {
        smokePuff(s, car.x + (s.rng() - 0.5) * 18, car.y + (s.rng() - 0.5) * 18);
        car.smokeT = 0.12;
      }
      continue;
    }
    if (car.hp < 45) {
      car.smokeT -= dt;
      if (car.smokeT <= 0) {
        smokePuff(s, car.x, car.y);
        car.smokeT = 0.25;
      }
    }
    if (car.id === s.player.carId) continue; // driven in player.ts
    if (car.cop) updateCopCar(s, car, dt);
    else if (car.traffic) updateTrafficCar(s, car, dt);
    else applyCarPhysics(s, car, FREE, dt);
  }
  resolveCarCollisions(s);
}

function resolveCarCollisions(s: GameState): void {
  for (let i = 0; i < s.cars.length; i++) {
    for (let j = i + 1; j < s.cars.length; j++) {
      const a = s.cars[i];
      const b = s.cars[j];
      const ra = carRadius(a);
      const rb = carRadius(b);
      const d2 = dist2(a.x, a.y, b.x, b.y);
      const rr = ra + rb;
      if (d2 >= rr * rr || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = (b.x - a.x) / d;
      const ny = (b.y - a.y) / d;
      const overlap = rr - d;
      a.x -= nx * overlap * 0.5;
      a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5;
      b.y += ny * overlap * 0.5;
      const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (vn > 0) {
        a.vx -= nx * vn * 0.55;
        a.vy -= ny * vn * 0.55;
        b.vx += nx * vn * 0.55;
        b.vy += ny * vn * 0.55;
        if (vn > 60) {
          a.traffic = null;
          b.traffic = null;
        }
        if (vn > 170) {
          const dmg = vn * 0.045;
          damageCar(s, a, dmg);
          damageCar(s, b, dmg);
          sparks(s, (a.x + b.x) / 2, (a.y + b.y) / 2);
          s.sfx.crash(vn / CAR_MAX_SPEED);
          const playerInvolved = a.id === s.player.carId || b.id === s.player.carId;
          const copInvolved = a.kind === 'police' || b.kind === 'police';
          if (playerInvolved && copInvolved) reportCrime(s.wanted, 1, s.t);
        }
      }
    }
  }
}
